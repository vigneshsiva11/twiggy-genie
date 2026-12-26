import { Failure } from "../../contracts/src/index.js";

// Simulation tariff. Distance is rounded to the nearest metre once.
export function deliveryFee(metres: number) {
  if (!Number.isSafeInteger(metres) || metres < 0)
    throw new Failure(422, "INVALID_DISTANCE", "Check delivery coordinates.");
  return Math.min(50, Math.ceil(Math.max(0, metres - 10000) / 1000) * 5);
}
export function priceOrder(
  rows: readonly { price: number; quantity: number }[],
  fee: number,
) {
  if (!Number.isSafeInteger(fee) || fee < 0)
    throw new Failure(422, "INVALID_PRICE", "Invalid delivery fee.");
  let subtotal = 0;
  for (const row of rows) {
    if (
      !Number.isSafeInteger(row.quantity) ||
      row.quantity < 1 ||
      row.quantity > 99
    )
      throw new Failure(422, "INVALID_QUANTITY", "Choose 1 to 99 portions.");
    if (!Number.isSafeInteger(row.price) || row.price <= 0)
      throw new Failure(422, "INVALID_PRICE", "Refresh menu prices.");
    subtotal += row.quantity * row.price;
  }
  const total = subtotal + fee;
  if (!Number.isSafeInteger(total) || total > 2147483647)
    throw new Failure(422, "INVALID_PRICE", "Order amount is too large.");
  return {
    currency: "INR" as const,
    subtotal_rupees: subtotal,
    delivery_fee_rupees: fee,
    total_rupees: total,
  };
}
