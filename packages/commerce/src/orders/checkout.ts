import { deliveryQuote } from "../pricing.js";
import { createHash } from "node:crypto";
import { and, eq, getTableColumns, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { budget, Failure } from "../../../contracts/src/index.js";
import { db, type Tx } from "../../../database/src/client.js";
import {
  addresses,
  carts,
  confirmations,
  dishes,
  events,
  items,
  lines,
  orders,
  profiles,
  restaurants,
  retries,
  sessions,
} from "../../../database/src/schema/index.js";
import {
  evaluateCart,
  evaluateSessionRestrictions,
} from "../../../policy/src/index.js";
import { type Actor, type Checkpoint, serialize } from "../context.js";
import { snapshot } from "./index.js";

const previewInput = z.strictObject({ budget: budget.optional() });
const placementInput = z.strictObject({
  confirmationId: z.uuid(),
  idempotencyKey: z.string().min(1).max(128).regex(/^\S+$/),
});
const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

function conflict(code: string, message: string): never {
  throw new Failure(409, code, message);
}

// All callers hold the same owner lock as profile, address, cart and restriction writes.
// Lock menu rows too, so a catalog update cannot change prices mid-checkout.
async function readCheckout(
  tx: Tx,
  actor: Actor,
  limit: number | null,
  hours: boolean,
) {
  const [cart] = await tx
    .select()
    .from(carts)
    .where(and(eq(carts.user_id, actor.user_id), eq(carts.status, "active")))
    .for("update");
  if (!cart?.restaurant_id)
    conflict("CART_EMPTY", "Add a dish before checkout.");
  const restaurantId = cart.restaurant_id;
  const [address] = await tx
    .select()
    .from(addresses)
    .where(
      and(eq(addresses.user_id, actor.user_id), eq(addresses.is_default, true)),
    )
    .for("share");
  if (!address)
    conflict("ADDRESS_REQUIRED", "Save a default address before checkout.");
  const [profile] = await tx
    .select()
    .from(profiles)
    .where(eq(profiles.user_id, actor.user_id))
    .for("share");
  const [session] = await tx
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.user_id, actor.user_id),
        eq(sessions.session_id, actor.session_id),
      ),
    )
    .for("share");
  // Both preview and placement re-read the authenticated session here.
  const effective = evaluateSessionRestrictions(profile, session ?? {}, {
    hard_budget_rupees: limit,
  });
  const [restaurant] = await tx
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      lat: restaurants.lat,
      lng: restaurants.lng,
      is_open: restaurants.is_open,
      open_hours: restaurants.open_hours,
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId))
    .for("share");
  const rows = await tx
    .select({ ...getTableColumns(dishes), quantity: items.quantity })
    .from(items)
    .innerJoin(dishes, eq(items.dish_id, dishes.id))
    .where(eq(items.cart_id, cart.id))
    .orderBy(dishes.id)
    .for("share");
  if (!rows.length) conflict("CART_EMPTY", "Add a dish before checkout.");
  if (rows.some((row) => row.restaurant_id !== restaurantId))
    conflict("RESTAURANT_CART_CONFLICT", "Review the cart restaurant.");
  const quote = deliveryQuote(
    restaurant,
    address,
    Math.max(...rows.map((d) => d.prep_minutes)),
  );
  if (!quote)
    conflict(
      "DELIVERY_UNAVAILABLE",
      "Choose a restaurant in your saved address city.",
    );
  const decision = evaluateCart(
    effective,
    rows,
    restaurant,
    hours,
    quote.delivery_fee_rupees,
  );
  const pricing = {
    ...quote,
    currency: decision.currency,
    subtotal_rupees: decision.subtotal_rupees,
    total_rupees: decision.total_rupees,
    hard_budget_rupees: Number.isFinite(effective.hard) ? effective.hard : null,
    profile_budget_rupees: effective.preferred,
  };
  const violation = decision.violations[0];
  if (violation)
    throw new Failure(
      violation.code === "RESTAURANT_CLOSED" ? 409 : 422,
      violation.code,
      violation.message,
    );
  const total = decision.total_rupees;
  const requiredApprovals = ["CONFIRM " + total];
  for (const warning of decision.warnings) {
    if (warning.code === "PROFILE_BUDGET_WARNING")
      requiredApprovals.push("ACK BUDGET " + total);
    else if (warning.code === "HIGH_VALUE_ACK_REQUIRED")
      requiredApprovals.push("APPROVE HIGH VALUE " + total);
    else conflict("APPROVAL_REQUIRED", "Unsupported approval requirement.");
  }
  // Stable item ordering plus the full saved records detect edits even if totals match.
  const fingerprint = hash({
    actor,
    pricing,
    cart,
    address,
    profile,
    session,
    limit,
    restaurant,
    rows,
    requiredApprovals,
  });
  return {
    cart,
    pricing,
    address,
    restaurant,
    rows,
    total,
    requiredApprovals,
    fingerprint,
    warnings: decision.warnings,
  };
}

export async function previewOrder(
  actor: Actor,
  input: z.input<typeof previewInput>,
  hours = false,
) {
  const limit = previewInput.parse(input).budget ?? null;
  return db.transaction(async (tx) => {
    await serialize(tx, actor);
    const state = await readCheckout(tx, actor, limit, hours);
    const [confirmation] = await tx
      .insert(confirmations)
      .values({
        ...actor,
        cart_id: state.cart.id,
        cart_version: state.cart.version,
        cart_fingerprint: state.fingerprint,
        total_rupees: state.total,
        delivery_address_id: state.address.id,
        request_budget_rupees: limit,
        approval_level: state.requiredApprovals.at(-1)!.replace(/ \d+$/, ""),
        expires_at: sql`clock_timestamp() + interval '5 minutes'`,
      })
      .returning();
    return summary(confirmation, state);
  });
}

export async function reviewOrder(
  actor: Actor,
  confirmationId: string,
  hours = false,
) {
  z.uuid().parse(confirmationId);
  return db.transaction(async (tx) => {
    await serialize(tx, actor);
    const { record, state } = await verifyConfirmation(
      tx,
      actor,
      confirmationId,
      hours,
    );
    return summary(record, state);
  });
}

function summary(
  confirmation: typeof confirmations.$inferSelect,
  state: Awaited<ReturnType<typeof readCheckout>>,
) {
  return {
    approvalsReceived: confirmation.approvals_received,
    confirmationId: confirmation.id,
    expiresAt: confirmation.expires_at.toISOString(),
    cartVersion: state.cart.version,
    restaurantId: state.restaurant.id,
    delivery: {
      id: state.address.id,
      address_line: state.address.address_line,
      label: state.address.label,
      city: state.address.city,
    },
    items: state.rows.map(snapshot),
    ...state.pricing,
    restaurant_name: state.restaurant.name,
    warnings: state.warnings,
    requiredApprovals: state.requiredApprovals,
  };
}

async function verifyConfirmation(
  tx: Tx,
  actor: Actor,
  id: string,
  hours: boolean,
) {
  const [record] = await tx
    .select({
      ...getTableColumns(confirmations),
      expired: sql<boolean>`${confirmations.expires_at} <= clock_timestamp()`,
    })
    .from(confirmations)
    .where(
      and(
        eq(confirmations.id, id),
        eq(confirmations.user_id, actor.user_id),
        eq(confirmations.session_id, actor.session_id),
      ),
    )
    .for("update");
  if (!record) throw new Failure(403, "FORBIDDEN", "Confirmation unavailable.");
  if (record.consumed_at)
    conflict("CONFIRMATION_CONSUMED", "This confirmation was already used.");
  if (record.expired)
    conflict("CONFIRMATION_EXPIRED", "Preview the order again.");
  const state = await readCheckout(
    tx,
    actor,
    record.request_budget_rupees,
    hours,
  );
  if (
    record.cart_id !== state.cart.id ||
    record.cart_version !== state.cart.version ||
    record.delivery_address_id !== state.address.id ||
    record.cart_fingerprint !== state.fingerprint ||
    record.total_rupees !== state.total
  )
    conflict(
      "CONFIRMATION_STALE",
      "Checkout details changed. Preview the order again.",
    );
  return { record, state };
}

// Recheck wall-clock expiry after lock waits. PostgreSQL now() is fixed at transaction start.
function stillValid(id: string) {
  return and(
    eq(confirmations.id, id),
    isNull(confirmations.consumed_at),
    sql`${confirmations.expires_at} > clock_timestamp()`,
  );
}

export async function approveOrder(
  actor: Actor,
  confirmationId: string,
  phrase: string,
  hours = false,
  expectedStep?: number,
) {
  z.uuid().parse(confirmationId);
  z.string().min(1).max(128).parse(phrase);
  return db.transaction(async (tx) => {
    await serialize(tx, actor);
    const { record, state } = await verifyConfirmation(
      tx,
      actor,
      confirmationId,
      hours,
    );
    if (
      (expectedStep !== undefined &&
        expectedStep !== record.approvals_received) ||
      state.requiredApprovals[record.approvals_received] !== phrase
    )
      throw new Failure(
        422,
        "INVALID_APPROVAL",
        "Enter the current confirmation phrase exactly.",
      );
    const approvalsReceived = record.approvals_received + 1;
    const [updated] = await tx
      .update(confirmations)
      .set({ approvals_received: approvalsReceived })
      .where(stillValid(confirmationId))
      .returning({ id: confirmations.id });
    if (!updated) conflict("CONFIRMATION_EXPIRED", "Preview the order again.");
    return {
      confirmationId,
      approvalsReceived,
      approved: approvalsReceived === state.requiredApprovals.length,
      nextApproval: state.requiredApprovals[approvalsReceived] ?? null,
    };
  });
}

async function createOrder(
  tx: Tx,
  userId: string,
  state: Awaited<ReturnType<typeof readCheckout>>,
) {
  const [order] = await tx
    .insert(orders)
    .values({
      user_id: userId,
      restaurant_id: state.restaurant.id,
      delivery_address_snapshot: state.address,
      subtotal_rupees: state.pricing.subtotal_rupees,
      total_rupees: state.total,
      status: "PLACED",
      // Start the simulation after any wait for the owner lock.
      created_at: sql`clock_timestamp()`,
      updated_at: sql`clock_timestamp()`,
    })
    .returning();
  await tx
    .insert(lines)
    .values(
      state.rows.map((row) => ({ ...snapshot(row), order_id: order.id })),
    );
  await tx.insert(events).values({
    order_id: order.id,
    new_status: "PLACED",
    occurred_at: order.created_at,
  });
  await tx
    .update(carts)
    .set({ status: "converted", updated_at: new Date() })
    .where(eq(carts.id, state.cart.id));
  await tx.insert(carts).values({ user_id: userId });
  return order.id;
}

export async function placeOrder(
  actor: Actor,
  input: z.input<typeof placementInput>,
  hours = false,
  checkpoint?: Checkpoint,
) {
  const { confirmationId, idempotencyKey } = placementInput.parse(input);
  const fingerprint = hash([actor.session_id, confirmationId]);
  return db.transaction(async (tx) => {
    await serialize(tx, actor);
    // Exact retries return the original receipt even after consumption or status changes.
    const [prior] = await tx
      .select()
      .from(retries)
      .where(
        and(
          eq(retries.user_id, actor.user_id),
          eq(retries.operation, "place_order"),
          eq(retries.key, idempotencyKey),
        ),
      );
    if (prior) {
      if (prior.request_fingerprint !== fingerprint)
        conflict(
          "IDEMPOTENCY_CONFLICT",
          "Key already used for another request.",
        );
      return { orderId: prior.response_reference, status: "PLACED" as const };
    }
    const { record, state } = await verifyConfirmation(
      tx,
      actor,
      confirmationId,
      hours,
    );
    if (record.approvals_received !== state.requiredApprovals.length)
      conflict(
        "APPROVAL_REQUIRED",
        "Finish all approval steps before placing the order.",
      );
    const [used] = await tx
      .update(confirmations)
      .set({ consumed_at: sql`clock_timestamp()` })
      .where(stillValid(confirmationId))
      .returning({ id: confirmations.id });
    if (!used) conflict("CONFIRMATION_EXPIRED", "Preview the order again.");
    const orderId = await createOrder(tx, actor.user_id, state);
    await tx.insert(retries).values({
      user_id: actor.user_id,
      operation: "place_order",
      key: idempotencyKey,
      request_fingerprint: fingerprint,
      response_reference: orderId,
    });
    await checkpoint?.(tx, { kind: "order", orderId, status: "PLACED" });
    return { orderId, status: "PLACED" as const };
  });
}
