import { expect, it } from "vitest";
import { parseMessage } from "../src/genie/language.js";
import { needsDiscoveryInterpretation } from "../src/genie/routing.js";
import { reconcileRead } from "../src/genie/reconcile.js";

const state = { language: "en", candidates: [] } as const;
it.each([
  "The train leaves soon. Could lunch be a wrap that reaches me in 22 minutes at most?",
  "A peanut allergy rules out some snacks. Could I see eligible cutlets?",
  "Office se nikalne se pehle khana chahiye. Sandwich ke liye delivery mila ke 365 se upar bilkul nahi jaana.",
  "Aaj sirf veg pulao chahiye, meeting shuru hone mein 28 minute hain, usse pehle aaye.",
  "Bill mein delivery aur sab charges jod ke 590 ke andar koi biryani milegi?",
])("routes incomplete discovery through reconciliation", (text) => {
  const local = parseMessage(text);
  expect(local && needsDiscoveryInterpretation(text, local)).toBe(true);
});
it("keeps simple discovery and refused edits local", () => {
  for (const text of [
    "Show dosa",
    "Don't add the first one",
    "Pehla wala add karo",
  ]) {
    const local = parseMessage(text);
    expect(local && needsDiscoveryInterpretation(text, local)).toBe(false);
  }
});
it("restores fees, cap, ETA and allergy from code-switched discovery", () => {
  const model = { action: "search", language: "hi", query: "biryani" } as const;
  expect(
    reconcileRead(
      "Biryani dikhao, moongfali se allergy hai, delivery ke saath 420 se kam aur 25 minutes ke andar",
      model,
      { ...state, candidates: [] },
    ),
  ).toMatchObject({
    action: "search",
    budget: 420,
    includesFees: true,
    filters: { maxEta: 25 },
    allergens: ["peanut"],
  });
  expect(
    reconcileRead("Biryani dikhao bina sesame", model, {
      ...state,
      candidates: [],
    }),
  ).toMatchObject({ action: "clarify" });
});

it("uses a stated event countdown only when delivery is tied to it", () => {
  const model = {
    action: "search",
    language: "hi",
    diet: "veg",
    query: "veg pulao",
    filters: { maxEta: 45 },
  } as const;
  const session = { language: "hi", candidates: [] } as const;
  expect(
    reconcileRead(
      "Veg pulao dikhao, class shuru hone mein 26 minute hain, usse pehle aaye",
      model,
      { ...session, candidates: [] },
    ),
  ).toMatchObject({
    action: "search",
    query: "pulao",
    diet: "veg",
    filters: { maxEta: 26 },
  });
  expect(
    reconcileRead(
      "Veg pulao dikhao, class shuru hone mein 26 minute hain",
      model,
      { ...session, candidates: [] },
    ),
  ).toMatchObject({ action: "clarify" });
});

it("links a spoken event countdown to arrival and keeps the delivery ceiling", () => {
  for (const amount of ["five hundred", "five hundered", "500"]) {
    expect(
      parseMessage(
        "I have a call in forty minutes, show me vegetarian South Indian dishes preferably crispy dosa that can arrive before my call. My maximum budget is " +
          amount +
          " rupees including delivery",
      ),
    ).toMatchObject({
      action: "search",
      diet: "veg",
      budget: 500,
      includesFees: true,
      preferredDish: true,
      query: "crispy dosa",
      filters: { maxEta: 40, cuisine: "south indian" },
    });
  }
});
it.each(["बिरयानी", "इडली", "पास्ता", "wrap"])(
  "grounds mixed-script discovery for %s",
  (dish) => {
    const intent = parseMessage(
      "आज मुझे वेजिटेरियन " +
        dish +
        " चाहिए पीनट से एलर्जी है डिलीवरी चार्जेस मिलाकर मेरा मैक्सिमम बजट ₹३५० है जल्दी डिलीवरी वाले ऑप्शन दिखाओ अभी कार्ड में कुछ ऐड मत करना",
    );
    expect(intent).toMatchObject({
      action: "search",
      language: "hi",
      budget: 350,
      includesFees: true,
      preferFast: true,
      diet: "veg",
      allergens: ["peanut"],
    });
  },
);
it("keeps separate time and price ceilings", () => {
  expect(parseMessage("जैन पुलाव दिखाओ २५ मिनट के अंदर बजट ₹450")).toMatchObject({
    action: "search",
    query: "pulao",
    diet: "jain",
    filters: { maxEta: 25 },
    budget: 450,
  });
});
it.each(["मशरूम से एलर्जी है", "ऐड करो", "बजट ₹200", "नहीं चाहिए"])(
  "blocks unresolved constraints or edits %s",
  (extra) => {
    const text = "मुझे पास्ता चाहिए budget ₹500 " + extra;
    const intent = parseMessage(text)!;
    expect(intent.action).toBe("clarify");
    expect(needsDiscoveryInterpretation(text, intent)).toBe(false);
  },
);
it.each(["sandwich", "wrap", "paneer roll"])(
  "extracts a soft %s preference alongside a firm delivered ceiling",
  (dish) => {
    const result = parseMessage(
      "I'm looking for a vegetarian lunch that can arrive within 25 minutes I'd prefer a " +
        dish +
        " or something light and I don't want to spend more than 380 including delivery just show me the options for now",
    );
    expect(result).toMatchObject({
      action: "search",
      language: "en",
      query: dish,
      preferredDish: true,
      filters: { maxEta: 25 },
      diet: "veg",
      budget: 380,
      includesFees: true,
    });
  },
);
it("does not choose between two explicit alternatives", () => {
  expect(
    parseMessage(
      "I am looking for lunch I would prefer a dosa or a sandwich under 400 including delivery",
    )?.action,
  ).toBe("clarify");
});
it.each(["sandwich", "paneer wrap", "idli"])(
  "grounds timed speech homophones for %s",
  (dish) => {
    expect(
      parseMessage(
        "I am looking for vegetarian lunch that can array within 30 minutes I would prefer your " +
          dish +
          " or something light and I don't want to spend more than 400 including delivery just show me the option for now",
      ),
    ).toMatchObject({
      query: dish,
      diet: "veg",
      budget: 400,
      includesFees: true,
      filters: { maxEta: 30 },
    });
  },
);
it.each([
  [
    "Mujhe vegetarian biryani chahiye, mujhe peanut se allergy hai, delivery ke saath mera maximum budget 400 rupaye hai, jaldi delivery wale options dikhao.",
    "biryani",
    400,
    "veg",
    true,
  ],
  [
    "Mujhe aaj lunch ke liye vegetarian biryani chahiye, mujhe peanut se allergy hai, delivery ke saath mera maximum budget 400 hai, jaldi delivery wale options dikhao aur abhi kuch add mat karna.",
    "biryani",
    400,
    "veg",
    true,
  ],
  [
    "Mujhe vegetarian biryani chahiye, delivery ke saath mera maximum budget 400 rupaye hai",
    "biryani",
    400,
    "veg",
    false,
  ],
  [
    "Aaj dinner ke liye mujhe Jain pulao chahiye, onion aur garlic bilkul nahi hona chahiye, delivery mila ke mera maximum budget 300 rupaye hai, abhi order mat karna.",
    "pulao",
    300,
    "jain",
    false,
  ],
  [
    "Mujhe vegetarian sandwich chahiye, mujhe dairy se allergy hai, delivery ke saath mera maximum budget 285 hai, jaldi delivery wale options dikhao.",
    "sandwich",
    285,
    "veg",
    true,
  ],
] as const)(
  "keeps Roman discovery constraints out of dish terms %#",
  (text, query, budget, diet, preferFast) => {
    const parsed = parseMessage(text);
    expect(parsed).toMatchObject({
      action: "search",
      query,
      diet,
      budget,
      preferFast,
      includesFees: true,
    });
    if (preferFast)
      expect(parsed?.allergens).toEqual([
        query === "sandwich" ? "dairy" : "peanut",
      ]);
  },
);
it("extracts an arrival clause around a cuisine preference", () => {
  expect(
    parseMessage(
      "Mujhe aaj South Indian khana chahiye, preferably masala dosa, jo thirty minutes ke andar aa sake, delivery ke saath maximum budget 350 rupaye hai, sirf options dikhao.",
    ),
  ).toMatchObject({
    action: "search",
    query: "masala dosa",
    preferredDish: true,
    filters: { cuisine: "south indian", maxEta: 30 },
    budget: 350,
    includesFees: true,
  });
});
it("keeps both explicit English options under one set of filters", () => {
  expect(
    parseMessage(
      "I'm looking for something vegetarian for dinner, preferably a paneer wrap or a light sandwich. I need it within thirty-five minutes, and I cannot spend more than four hundred rupees including delivery. Please show me the available choices without adding anything.",
    ),
  ).toMatchObject({
    action: "search",
    query: "paneer wrap",
    alternateQuery: "sandwich",
    diet: "veg",
    filters: { maxEta: 35 },
    budget: 400,
    includesFees: true,
  });
});
