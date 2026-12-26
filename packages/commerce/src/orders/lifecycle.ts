import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { Failure } from "../../../contracts/src/index.js";
import { db } from "../../../database/src/client.js";
import { events, lines, orders } from "../../../database/src/schema/index.js";
import type { Actor, Checkpoint } from "../context.js";
import { owned, transitions, type Status } from "./index.js";

// Absolute offsets let a restarted server reconstruct every missed event.
const schedule: readonly [Status, number][] = [
  ["ACCEPTED", 30],
  ["PREPARING", 90],
  ["OUT_FOR_DELIVERY", 180],
  ["DELIVERED", 300],
];

export function trackOrder(actor: Actor, orderId: string) {
  return reconcile(actor, orderId, "track");
}

export function cancelOrder(
  actor: Actor,
  orderId: string,
  checkpoint?: Checkpoint,
) {
  return reconcile(actor, orderId, "cancel", checkpoint);
}

async function reconcile(
  actor: Actor,
  orderId: string,
  action: "track" | "cancel",
  checkpoint?: Checkpoint,
) {
  const scope = and(
    eq(orders.user_id, actor.user_id),
    eq(orders.id, z.uuid().parse(orderId)),
  );
  const result = await db.transaction(async (tx) => {
    // Serialize tracking and cancellation, then sample the clock after any lock wait.
    const [row] = await tx.select().from(orders).where(scope).for("update");
    const order = owned(actor, row);
    const clock = await tx.execute<{ milliseconds: string }>(
      sql`select floor(extract(epoch from clock_timestamp())*1000)::bigint as milliseconds`,
    );
    const now = Number(clock.rows[0].milliseconds);
    let status = order.status;
    const pending: (typeof events.$inferInsert)[] = [];
    function advance(next: Status, timestamp: number) {
      if (!transitions[status].includes(next)) return;
      pending.push({
        order_id: orderId,
        previous_status: status,
        new_status: next,
        occurred_at: new Date(timestamp),
      });
      status = next;
    }
    for (const [next, seconds] of schedule) {
      const due = order.created_at.getTime() + seconds * 1000;
      if (due > now) break;
      advance(next, due);
    }
    if (action === "cancel") advance("CANCELLED", now);
    if (pending.length) {
      await tx.insert(events).values(pending);
      await tx
        .update(orders)
        .set({ status, updated_at: pending[pending.length - 1].occurred_at })
        .where(scope);
    }
    if (action === "cancel" && (status as Status) === "CANCELLED")
      await checkpoint?.(tx, { kind: "order", orderId, status: "CANCELLED" });
    const history = await tx
      .select({
        previous_status: events.previous_status,
        new_status: events.new_status,
        occurred_at: events.occurred_at,
      })
      .from(events)
      .where(eq(events.order_id, orderId))
      .orderBy(events.occurred_at, sql`${events.previous_status} nulls first`);
    const items = await tx
      .select()
      .from(lines)
      .where(eq(lines.order_id, orderId))
      .orderBy(lines.dish_id);
    return {
      orderId,
      status,
      restaurantId: order.restaurant_id,
      currency: "INR",
      subtotal_rupees: order.subtotal_rupees,
      delivery_fee_rupees: order.total_rupees - order.subtotal_rupees,
      total_rupees: order.total_rupees,
      items,
      events: history,
    };
  });
  // A failed cancellation must not roll back progress already due. Repeated
  // cancellation of a cancelled order returns its unchanged timeline.
  if (action === "cancel" && result.status !== "CANCELLED") {
    throw new Failure(
      409,
      "ORDER_NOT_CANCELLABLE",
      "Cancellation is only available before preparation.",
    );
  }
  return result;
}
