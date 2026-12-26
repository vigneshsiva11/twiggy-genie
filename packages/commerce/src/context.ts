import { and, eq, sql, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "../../database/src/client.js";
import {
  conversations,
  confirmations,
  users,
  profiles,
  sessions,
} from "../../database/src/schema/index.js";
import { Failure, diet, allergens, budget } from "../../contracts/src/index.js";
import {
  evaluateSessionRestrictions,
  intersect,
} from "../../policy/src/index.js";
export type Actor = { user_id: string; session_id: string };
const scope = (a: Actor) =>
  and(eq(sessions.user_id, a.user_id), eq(sessions.session_id, a.session_id));
export async function serialize(tx: Tx, a: Actor) {
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, a.user_id))
    .for("update");
}
export async function policy(
  tx: Tx,
  a: Actor,
  extra: Parameters<typeof evaluateSessionRestrictions>[1] = {},
) {
  const [p] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.user_id, a.user_id));
  const [s] = await tx.select().from(sessions).where(scope(a));
  return evaluateSessionRestrictions(p, s ?? {}, extra);
}
export async function tighten(a: Actor, input: unknown) {
  const r = z
    .strictObject({
      diet: diet.optional(),
      allergens: allergens.optional(),
      budget: budget.optional(),
      requireFeeQuote: z.boolean().optional(),
    })
    .refine((v) => Object.keys(v).length > 0)
    .parse(input);
  return db.transaction(async (tx) => {
    await serialize(tx, a);
    const [s] = await tx.select().from(sessions).where(scope(a));
    const values = {
      require_fee_quote: Boolean(s?.require_fee_quote || r.requireFeeQuote),
      additional_allergens: [
        ...new Set([
          ...(s?.additional_allergens ?? []),
          ...(r.allergens ?? []),
        ]),
      ],
      diet_restriction: intersect(
        s?.diet_restriction ?? "nonveg",
        r.diet ?? "nonveg",
      ),
      hard_budget_rupees: r.budget
        ? Math.min(r.budget, s?.hard_budget_rupees ?? Infinity)
        : (s?.hard_budget_rupees ?? null),
      updated_at: new Date(),
    };
    await tx
      .insert(sessions)
      .values({ ...a, ...values })
      .onConflictDoUpdate({
        target: [sessions.user_id, sessions.session_id],
        set: values,
      });
    return values;
  });
}

// The caller can persist a recovery receipt inside the same SQL transaction.
// This callback is server-owned and never part of an MCP or HTTP input.
export type MutationReceipt =
  | { kind: "cart"; focus?: string; cart: Record<string, unknown> }
  | { kind: "order"; orderId: string; status: "PLACED" | "CANCELLED" };
export type Checkpoint = (tx: Tx, receipt: MutationReceipt) => Promise<void>;

// Only the authenticated settings form can revise a hard cap. This operation
// is deliberately absent from both tool registries and the chat interpreter.
export async function reviseBudget(a: Actor, input: unknown) {
  const { previous, next, instruction } = z
    .strictObject({
      previous: budget.nullable(),
      next: budget.nullable(),
      instruction: z.string(),
    })
    .parse(input);
  if (
    previous === next ||
    instruction !== (next === null ? "CLEAR LIMIT" : "SET LIMIT " + next)
  )
    throw new Failure(
      422,
      "LIMIT_CONFIRMATION",
      "Type the exact limit instruction.",
    );
  return db.transaction(async (tx) => {
    await serialize(tx, a);
    const [s] = await tx.select().from(sessions).where(scope(a)).for("update");
    if ((s?.hard_budget_rupees ?? null) !== previous)
      throw new Failure(
        409,
        "LIMIT_CHANGED",
        "Refresh to see your current limit.",
      );
    const chats = await tx
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.user_id, a.user_id),
          eq(conversations.session_id, a.session_id),
        ),
      )
      .for("update");
    if (chats.some((c) => c.active_message))
      throw new Failure(
        409,
        "MESSAGE_IN_PROGRESS",
        "Finish your active message first.",
      );
    const update = {
      hard_budget_rupees: next,
      require_fee_quote: next !== null,
      updated_at: new Date(),
    };
    await tx
      .insert(sessions)
      .values({ ...a, ...update })
      .onConflictDoUpdate({
        target: [sessions.user_id, sessions.session_id],
        set: update,
      });
    for (const c of chats) {
      const state = {
        ...(c.state as Record<string, unknown>),
        budget: next ?? undefined,
        requestBudget: undefined,
        includesFees: next !== null,
        pending: undefined,
        pendingDiscovery: undefined,
        candidates: [],
        awaitingAdd: undefined,
        replacementFor: undefined,
        focus: undefined,
        filters: undefined,
        query: undefined,
        undo: undefined,
      };
      await tx
        .update(conversations)
        .set({ state })
        .where(eq(conversations.id, c.id));
    }
    await tx
      .update(confirmations)
      .set({
        expires_at: sql`greatest(${confirmations.created_at} + interval '1 microsecond',clock_timestamp())`,
      })
      .where(
        and(
          eq(confirmations.user_id, a.user_id),
          eq(confirmations.session_id, a.session_id),
          isNull(confirmations.consumed_at),
          gt(confirmations.expires_at, sql`clock_timestamp()`),
        ),
      );
    return { hard_budget_rupees: next };
  });
}
