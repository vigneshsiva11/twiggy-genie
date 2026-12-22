import { it, expect } from "vitest";
import {
  evaluateSessionRestrictions as effective,
  evaluateDish,
  evaluateRestaurant,
  evaluateBudget,
} from "../src/index.js";
const profile = {
  diet: "veg" as const,
  allergens: ["peanuts", "shellfish"],
  default_budget_rupees: 500,
};
const dish = { veg_type: "veg" as const, jain_friendly: false, allergens: [] };
const p = effective(profile);
it("veg rejects chicken", () =>
  expect(evaluateDish(p, { ...dish, veg_type: "nonveg" }).allowed).toBe(false));
it("jain rejects ordinary veg", () =>
  expect(
    evaluateDish(effective({ ...profile, diet: "jain" }), dish).allowed,
  ).toBe(false));
it("eggetarian accepts egg", () =>
  expect(
    evaluateDish(effective({ ...profile, diet: "eggetarian" }), {
      ...dish,
      veg_type: "egg",
    }).allowed,
  ).toBe(true));
it.each(["groundnuts", "peanut", "shellfish"])(
  "multiple allergies enforce %s",
  (a) =>
    expect(evaluateDish(p, { ...dish, allergens: [a] }).allowed).toBe(false),
);
it("tree nuts alias", () =>
  expect(effective({ ...profile, allergens: ["tree nuts"] }).allergens).toEqual(
    ["tree_nut"],
  ));
it("unknown fails closed", () =>
  expect(() => evaluateDish(p, { ...dish, allergens: ["unknown"] })).toThrow());
it("intersection and union", () =>
  expect(
    effective(
      profile,
      { diet_restriction: "jain", additional_allergens: ["dairy"] },
      { diet_restriction: "nonveg" },
    ),
  ).toMatchObject({
    diet: "jain",
    allergens: ["peanut", "shellfish", "dairy"],
  }));
it("default warns", () =>
  expect(evaluateBudget(p, 501)).toMatchObject({
    allowed: true,
    warnings: [{ code: "PROFILE_BUDGET_WARNING" }],
  }));
it("hard blocks", () =>
  expect(evaluateBudget({ ...p, hard: 100 }, 101).allowed).toBe(false));
it("independent high value threshold", () => {
  expect(evaluateBudget(p, 2000).warnings).toHaveLength(1);
  expect(evaluateBudget(p, 2001).warnings[1].code).toBe(
    "HIGH_VALUE_ACK_REQUIRED",
  );
});
it("overnight IST excludes closing time", () => {
  const r = { is_open: true, open_hours: "18:00-02:00" };
  expect(
    evaluateRestaurant(r, true, new Date("2026-01-01T20:29Z")).allowed,
  ).toBe(true);
  expect(
    evaluateRestaurant(r, true, new Date("2026-01-01T20:30Z")).allowed,
  ).toBe(false);
});

it("profile and hard limit boundaries differ by one rupee", () => {
  expect(evaluateBudget(p, 500).warnings).toEqual([]);
  expect(evaluateBudget({ ...p, hard: 500 }, 500).allowed).toBe(true);
  expect(evaluateBudget({ ...p, hard: 500 }, 501).allowed).toBe(false);
});
