import { priceOrder } from "./pricing.js";
import { z } from "zod";
import { allergen, diet } from "../../contracts/src/index.js";
type Diet = z.infer<typeof diet>;
type Dish = {
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  allergens: string[];
};
type Profile = {
  diet: Diet;
  allergens: string[];
  default_budget_rupees: number;
};
type Restriction = {
  additional_allergens?: string[];
  diet_restriction?: Diet | null;
  hard_budget_rupees?: number | null;
};
const options = {
  jain: ["jain"],
  veg: ["jain", "veg"],
  eggetarian: ["jain", "veg", "egg"],
  nonveg: ["jain", "veg", "egg", "nonveg"],
};
export function intersect(a: Diet, b: Diet) {
  const allowed = options[a].filter((v) => options[b].includes(v));
  return diet.options.find(
    (d) =>
      options[d].length === allowed.length &&
      options[d].every((v) => allowed.includes(v)),
  )!;
}
const violation = (code: string, message: string, field?: string) => ({
  code,
  message,
  field,
});
type Issue = ReturnType<typeof violation>;
const result = (violations: Issue[]) => ({
  allowed: !violations.length,
  violations,
});
export function evaluateSessionRestrictions(
  p: Profile,
  ...rules: Restriction[]
) {
  let effective = p.diet,
    hard = Infinity;
  const avoided = new Set(p.allergens.map((a) => allergen.parse(a)));
  for (const r of rules) {
    effective = intersect(effective, r.diet_restriction ?? "nonveg");
    hard = Math.min(hard, r.hard_budget_rupees ?? Infinity);
    for (const a of r.additional_allergens ?? [])
      avoided.add(allergen.parse(a));
  }
  return {
    ...result([]),
    diet: effective,
    allergens: [...avoided],
    hard,
    preferred: p.default_budget_rupees,
  };
}
export type Policy = ReturnType<typeof evaluateSessionRestrictions>;
export function evaluateDish(p: Policy, d: Dish) {
  const issues: Issue[] = [];
  const type = d.veg_type === "veg" && d.jain_friendly ? "jain" : d.veg_type;
  if (!options[p.diet].includes(type))
    issues.push(
      violation("DIET_VIOLATION", "Dish conflicts with diet.", "diet"),
    );
  if (
    d.allergens
      .map((a) => allergen.parse(a))
      .some((a) => p.allergens.includes(a))
  )
    issues.push(
      violation(
        "ALLERGEN_CONFLICT",
        "Dish conflicts with allergen restrictions.",
        "allergens",
      ),
    );
  return result(issues);
}
export function evaluateRestaurant(
  r: { is_open: boolean; open_hours: string },
  enforce = false,
  now = new Date(),
) {
  const [start, end] = r.open_hours.split("-");
  const time = new Date(now.getTime() + 330 * 60000)
    .toISOString()
    .slice(11, 16);
  const open =
    r.is_open &&
    (!enforce ||
      (start < end
        ? time >= start && time < end
        : time >= start || time < end));
  return result(
    open ? [] : [violation("RESTAURANT_CLOSED", "Restaurant is closed.")],
  );
}
export function evaluateBudget(p: Policy, total: number) {
  const warnings: Issue[] = [];
  if (total > p.preferred)
    warnings.push(
      violation(
        "PROFILE_BUDGET_WARNING",
        "Default budget acknowledgment required.",
      ),
    );
  if (total > 2000)
    warnings.push(
      violation(
        "HIGH_VALUE_ACK_REQUIRED",
        "Separate high-value acknowledgment required.",
      ),
    );
  return {
    ...result(
      total > p.hard
        ? [violation("HARD_BUDGET_EXCEEDED", "Cart exceeds spending limit.")]
        : [],
    ),
    warnings,
  };
}
export function evaluateCart(
  p: Policy,
  rows: (Dish & { price: number; quantity: number; id: string })[],
  restaurant?: { is_open: boolean; open_hours: string },
  hours = false,
  fee = 0,
) {
  const pricing = priceOrder(rows, fee);
  const total = pricing.total_rupees;
  const budget = evaluateBudget(p, total);
  const violations = [
    ...(restaurant ? evaluateRestaurant(restaurant, hours).violations : []),
    ...rows.flatMap((d) =>
      evaluateDish(p, d).violations.map((v) => ({ ...v, dishId: d.id })),
    ),
    ...budget.violations,
  ];
  return {
    ...result(violations),
    ...pricing,
    warnings: budget.warnings,
    requiresAcknowledgment: !!budget.warnings.length,
  };
}
