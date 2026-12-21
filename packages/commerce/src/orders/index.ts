import type {
  orders,
  lines,
  confirmations,
  status,
} from "../../../database/src/schema/index.js";
import type { Actor } from "../context.js";
import { Failure } from "../../../contracts/src/index.js";
export type Status = (typeof status.enumValues)[number];
export const transitions: Record<Status, readonly Status[]> = {
  PLACED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};
type Order = typeof orders.$inferSelect;
type Line = Omit<typeof lines.$inferInsert, "id" | "order_id">;
export const snapshot = (d: {
  id: string;
  name: string;
  price: number;
  quantity: number;
}): Line => ({
  dish_id: d.id,
  dish_name_snapshot: d.name,
  quantity: d.quantity,
  unit_price_snapshot: d.price,
  line_total_rupees: d.price * d.quantity,
});
export function owned(actor: Actor, order: Order | undefined) {
  if (!order || order.user_id !== actor.user_id)
    throw new Failure(403, "FORBIDDEN", "Order unavailable.");
  return order;
}
export interface OrderRepository {
  find(userId: string, orderId: string): Promise<Order | undefined>;
  insert(order: typeof orders.$inferInsert, items: Line[]): Promise<Order>;
}
export interface ConfirmationRepository {
  issue(record: typeof confirmations.$inferInsert): Promise<string>;
  lockUnused(
    userId: string,
    confirmationId: string,
    now: Date,
  ): Promise<typeof confirmations.$inferSelect | undefined>;
  consume(userId: string, confirmationId: string, now: Date): Promise<boolean>;
}
export interface OrderTransaction {
  run<T>(
    work: (repos: {
      orders: OrderRepository;
      confirmations: ConfirmationRepository;
    }) => Promise<T>,
  ): Promise<T>;
}
export interface ConfirmedPlacement {
  place(
    actor: Actor,
    request: { confirmationId: string; idempotencyKey: string },
  ): Promise<Order>;
}
