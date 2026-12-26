import { expect, it } from "vitest";
import { deliveryFee, priceOrder } from "../src/pricing.js";
import { evaluateCart, evaluateSessionRestrictions } from "../src/index.js";
it.each([
  [0, 0],
  [9999, 0],
  [10000, 0],
  [10001, 5],
  [11000, 5],
  [11001, 10],
  [20000, 50],
  [25001, 50],
])("prices %i metres once per order", (m, fee) => {
  expect(deliveryFee(m)).toBe(fee);
  expect(
    priceOrder(
      [
        { price: 125, quantity: 2 },
        { price: 42, quantity: 1 },
      ],
      fee,
    ),
  ).toMatchObject({
    subtotal_rupees: 292,
    total_rupees: 292 + fee,
    delivery_fee_rupees: fee,
    currency: "INR",
  });
});
it.each([0, -1, 1.1, 100, Infinity, NaN])("rejects quantity %f", (quantity) => {
  expect(() => priceOrder([{ quantity, price: 100 }], 0)).toThrow();
});
it("checks all approvals against final rupees", () => {
  const p = evaluateSessionRestrictions(
    { diet: "veg", allergens: [], default_budget_rupees: 2000 },
    { hard_budget_rupees: 2000 },
  );
  const rows = [
    {
      id: "D0001",
      quantity: 1,
      price: 1995,
      veg_type: "veg" as const,
      jain_friendly: false,
      allergens: [],
    },
  ];
  expect(evaluateCart(p, rows, undefined, false, 5)).toMatchObject({
    allowed: true,
    warnings: [],
  });
  expect(evaluateCart(p, rows, undefined, false, 10)).toMatchObject({
    allowed: false,
    violations: [{ code: "HARD_BUDGET_EXCEEDED" }],
    warnings: [
      { code: "PROFILE_BUDGET_WARNING" },
      { code: "HIGH_VALUE_ACK_REQUIRED" },
    ],
  });
});
