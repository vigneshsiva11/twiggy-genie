import { expect, it } from "vitest";
import { missingDish, supportedSearch } from "./voice-repair";
import { mealRead } from "../../../packages/contracts/src/meal-read";
const raw =
  "Mujhe dinner ke liye vegetarian 200 ya Idli chahie Jo 40 mins ke andar deliver ho sake total budget 490 delivery Ke Sath Hai mat karna";
it("requires an explicit dish correction and preserves the complete read-only limits", () => {
  const repair = missingDish(raw);
  expect(repair?.question).toContain("200");
  for (const response of [
    "yes",
    "confirm",
    "add dosa",
    "200",
    "dosa?",
    "send search",
  ])
    expect(repair?.correct(response)).toBeUndefined();
  expect(mealRead(repair!.correct("Dosa")!)).toMatchObject({
    action: "search",
    query: "dosa",
    alternateQuery: "idli",
    diet: "veg",
    filters: { maxEta: 40 },
    budget: 490,
    noAction: true,
    includesFees: true,
  });
  expect(mealRead(repair!.correct("only idli")!)).toMatchObject({
    query: "idli",
    alternateQuery: undefined,
    budget: 490,
    noAction: true,
  });
  expect(
    missingDish(raw.replace("200 ya Idli", "300 or paratha"))?.correct("rice"),
  ).toContain("rice ya paratha");
  expect(missingDish(raw + " place order")).toBeUndefined();
  expect(missingDish(raw.replace("200", "₹200"))).toBeUndefined();
});

it.each([
  "Pahle option dikhao",
  "Pehle options dikhao",
  "Pahle sirf options dikhao",
])("restores read-only scope for %s without guessing a dish", (end) => {
  const transcript = raw.replace("mat karna", end);
  expect(supportedSearch(transcript)).toBeUndefined();
  const proposal = missingDish(transcript)?.correct("only idli");
  expect(mealRead(proposal!)).toMatchObject({
    noAction: true,
    diet: "veg",
    query: "idli",
    budget: 490,
    filters: { maxEta: 40 },
  });
  expect(supportedSearch(transcript.replace("200", "dosa"))).toContain(
    "sirf options dikhao",
  );
  expect(missingDish(transcript + " peanut allergy")).toBeUndefined();
  expect(missingDish(transcript + " add 2")).toBeUndefined();
});

it("never auto-sends an unclear, sensitive or actionable long draft", async () => {
  const { directSearch } = await import("./voice-repair");
  const q =
    "Mujhe vegetarian rice chahiye budget 350 delivery ke sath hai 32 minutes ke andar pehle options dikhao";
  expect(directSearch(q)).toBeTruthy();
  for (const unsafe of [
    q + " add two",
    q + " peanut se allergy hai",
    q + " order place mat karna",
    q.replace("rice", "200 ya rice"),
    q.replace("pehle options dikhao", "mat karna"),
    q.replace("rice", "rice bina onion"),
    q + " confirm",
  ])
    expect(directSearch(unsafe)).toBeUndefined();
});
