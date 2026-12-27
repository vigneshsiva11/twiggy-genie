import { correctionAnchor } from "./alternative-frame.js";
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

it("reviews only the remaining spoken dish after a dropped alternative", () => {
  const truncated =
    "मुझे कुछ स्पाइसी नॉर्थ इंडियन खान का पराठा स्पाइसी नहीं मीडियम स्पाइसी चलेगा डिलीवरी 45 मिनिट्स के अंदर चाहिए और मैक्सिमम 550 रुपए इंक्लूडिंग डिलीवरी स्पेंड कर सकता हूं प्ले ऑप्शंस बताओ फिर मैं डिसाइड करुंगा";
  const parsed = alternativeFrame(truncated)?.intent;
  expect(parsed).toMatchObject({
    action: "search",
    query: "paratha",
    noAction: true,
    includesFees: true,
    budget: 550,
    filters: { maxEta: 45 },
    preferences: { spice: "medium", cuisine: "north indian" },
  });
  expect(parsed?.alternateQuery).toBeUndefined();
  expect(
    alternativeFrame(truncated.replace("पराठा", "या पराठा"))?.intent.action,
  ).not.toBe("search");
  expect(alternativeFrame("एस आईटी इंक्लूड डिलीवरी")).toBeUndefined();
});

it("honors a rejected hot preference when Hindi speech shortens the corrected modifier", () => {
  const meal =
    "दोपहर के खाने के लिए शाकाहारी चावल या पराठा दिखाओ मुझे बहुत तीखा नहीं चाहिए मध्य तीखा चलेगा डिलीवरी सहित अधिकतम 410 रुपए और 39 मिनट के अंदर चाहिए अभी कुछ मत डालना";
  expect(alternativeFrame(meal)?.intent).toMatchObject({
    preferences: { spice: "medium" },
    budget: 410,
    filters: { maxEta: 39 },
    noAction: true,
  });
  expect(
    alternativeFrame(meal.replace("मध्य", ""))?.intent.preferences?.spice,
  ).not.toBe("hot");
  expect(
    alternativeFrame(
      meal.replace("बहुत तीखा नहीं चाहिए मध्य तीखा", "मध्य प्रदेश का खाना"),
    )?.intent.preferences?.spice,
  ).toBeUndefined();
});

it("repairs dish conjunctions only in discovery and never interprets clock notation as a price", () => {
  const meal =
    "Show vegetarian rice ar dhal for dinner within 43 minutes maximum 455 including delivery. Don't add anything";
  expect(alternativeFrame(meal)?.intent).toMatchObject({
    query: "rice",
    alternateQuery: "dal",
    budget: 455,
    noAction: true,
  });
  expect(
    alternativeFrame(meal.replace("ar dhal", "ardhal"))?.intent.action,
  ).toBe("search");
  expect(alternativeFrame(meal.replace("455", "4:55"))?.intent.action).not.toBe(
    "search",
  );
  expect(
    alternativeFrame(meal.replace("ar dhal", "artist"))?.intent.action,
  ).not.toBe("search");
});

it("only retains independently supported discovery constraints for dish repair", () => {
  const ask =
    "Show vegetarian rice for dinner mild spice in 32 minutes maximum 360 including delivery";
  expect(correctionAnchor(ask)).toMatchObject({
    query: "rice",
    budget: 360,
    noAction: true,
  });
  for (const invalid of [
    ask.replace("360", "3:60"),
    ask + " without peanuts",
    ask + " add it now",
    ask.replace("32 minutes", "a while"),
    ask + " or paneer",
    ask + " allergy",
  ])
    expect(correctionAnchor(invalid), invalid).toBeUndefined();
});
