import { expect, it } from "vitest";
import { alternativeFrame, matchesDish } from "./alternative-frame.js";
const request =
  "Show vegetarian paneer or rice for lunch within 35 minutes, maximum 410 rupees including delivery.";
it("scopes a food exclusion separately from prohibited actions", () => {
  expect(
    alternativeFrame(
      request + " Avoid peanuts and do not place anything without permission.",
    )?.intent,
  ).toMatchObject({
    action: "search",
    allergens: ["peanut"],
    budget: 410,
    noAction: true,
  });
  expect(
    alternativeFrame(
      request +
        " Avoid peanuts and avoid sesame, do not order without permission.",
    )?.intent.uncertainFields,
  ).toEqual(["allergen"]);
});
it("does not let a dietary negation authorize immediate edits", () => {
  expect(
    alternativeFrame(request + " No peanuts. Add one now, do not order.")
      ?.intent.uncertainFields,
  ).toEqual(["action"]);
});
it("keeps an explicit price ceiling when approximate language applies to time", () => {
  expect(
    alternativeFrame(
      request.replace("within", "around").replace("maximum", "at most"),
    )?.intent.budget,
  ).toBe(410);
});
it("canonicalizes translated or qualified alternatives without accepting unrelated dishes", () => {
  expect(matchesDish("rice-based dish", "rice")).toBe(true);
  expect(matchesDish("वड़ा", "vada")).toBe(true);
  expect(matchesDish("fried rice", "rice")).toBe(false);
  expect(matchesDish("rice or dosa", "rice")).toBe(false);
});
