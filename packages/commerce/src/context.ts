import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "../../database/src/client.js";
import { users, profiles, sessions } from "../../database/src/schema/index.js";
import { diet, allergens, budget } from "../../contracts/src/index.js";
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
