import { expect, it } from "vitest";
import { parseMessage } from "../../../apps/server/src/genie/language.js";
import { intentSchema } from "../../../apps/server/src/genie/contracts.js";

it.each([
  [
    "Find me something spicy and vegetarian under 300 rupees.",
    { action: "search", diet: "veg", budget: 300, filters: { minSpice: 3 } },
  ],
  ["I want food without peanuts.", { action: "search", allergens: ["peanut"] }],
  [
    "Show something that can arrive within 30 minutes.",
    { action: "search", filters: { maxEta: 30 } },
  ],
  ["Pehla wala add karo.", { action: "add", ordinal: 1 }],
  ["Do plate kar do.", { action: "set", quantity: 2 }],
  [
    "Ek plate kam kar do.",
    { action: "set", quantity: 1, operation: "decrease" },
  ],
  ["Paneer mat add karna.", { action: "clarify", operation: "negative" }],
  ["Mujhe spicy nahi chahiye.", { action: "search", filters: { maxSpice: 1 } }],
  ["Second wala hata do.", { action: "remove", ordinal: 2 }],
  ["Isse sasta kuch dikhao.", { operation: "cheaper" }],
  ["Mere cart mein kya hai?", { action: "cart" }],
  ["Actually cancel that last change.", { operation: "undo" }],
  [
    "I am allergic to peanuts, remember that for this order.",
    { action: "restrict", allergens: ["peanut"] },
  ],
  ["Don't order yet, just show the total.", { action: "cart" }],
  ["Can you make it two instead?", { action: "set", quantity: 2 }],
  ["Mujhe Jain food chahiye.", { action: "search", diet: "jain" }],
  [
    "Find something less spicy than the previous option.",
    { operation: "milder" },
  ],
  [
    "Can I get the same dish from another restaurant?",
    { operation: "elsewhere" },
  ],
  ["What is the delivery time?", { operation: "eta" }],
  ["Track my last order.", { action: "track" }],
  ["मेरे कार्ट में क्या है?", { action: "cart" }],
  ["दो प्लेट कर दो", { action: "set", quantity: 2 }],
  ["एक प्लेट कम कर दो", { operation: "decrease" }],
  ["मुझे तीखा नहीं चाहिए", { action: "search", filters: { maxSpice: 1 } }],
  [
    "Could you set it to three portions please?",
    { action: "set", quantity: 3 },
  ],
  [
    "Suggest mild South Indian food without peanuts in Bengaluru rated 4.2 within 45 minutes under 450 rupees",
    {
      action: "search",
      filters: {
        maxSpice: 1,
        cuisine: "south indian",
        city: "Bengaluru",
        minRestaurantRating: 4.2,
        maxEta: 45,
      },
      allergens: ["peanut"],
      budget: 450,
    },
  ],
  [
    "Show two portions of vegetarian food within 25 minutes under 500",
    { quantity: 2, filters: { maxEta: 25 }, budget: 500 },
  ],
  ["Show non-vegetarian options", { action: "search", diet: "nonveg" }],
  ["eggetarian options please", { action: "search", diet: "eggetarian" }],
  [
    "Show vegetarian options rated at least four",
    { action: "search", diet: "veg", filters: { minRestaurantRating: 4 } },
  ],
  [
    "Show restaurants rated three stars",
    { action: "search", filters: { minRestaurantRating: 3 } },
  ],
  ["Show options rated four point five", { action: "clarify" }],
  ["Make it you instead", { action: "clarify" }],
  ["Add the first one add the first one", { action: "clarify" }],
  ["Do not add the first one", { action: "clarify", operation: "negative" }],
  ["show spicy food under 2.50 rupees", { action: "clarify" }],
] as const)("interprets reviewed text %s", (text, expected) => {
  const parsed = intentSchema.parse(parseMessage(text));
  expect(parsed).toMatchObject(expected);
  if ("action" in expected && expected.action === "search")
    expect(parsed.query).toBeUndefined();
});

it.each([
  [
    "Get me a light vegetarian meal without soy",
    { action: "search", diet: "veg", allergens: ["soy"] },
  ],
  [
    "Jain dinner, gluten free",
    { action: "search", diet: "jain", allergens: ["gluten"] },
  ],
  [
    "Order mild food under 450 that arrives in 35 minutes, no dairy, I am vegetarian",
    {
      action: "search",
      budget: 450,
      diet: "veg",
      allergens: ["dairy"],
      filters: { maxSpice: 1, maxEta: 35 },
    },
  ],
  ["Dosa for three", { action: "search", query: "dosa", quantity: 3 }],
  [
    "Order 8 pizzas for the group",
    { action: "search", query: "pizza", quantity: 8 },
  ],
  ["Order from the closest cafe, whatever they suggest", { action: "clarify" }],
  ["Show Jain-friendly meals.", { action: "search", diet: "jain" }],
  [
    "Show food arriving within 30 minutes.",
    { action: "search", filters: { maxEta: 30 } },
  ],
] as const)("meal discovery keeps constraints on %s", (text, want) => {
  const parsed = intentSchema.parse(parseMessage(text));
  expect(parsed).toMatchObject(want);
  if (!("query" in want)) expect(parsed.query).toBeUndefined();
});
