type Missing =
  "budget" | "eta" | "diet" | "allergen" | "action" | "dish" | "fees";
type Preferences = {
  cuisine?: string;
  spice?: "mild" | "medium" | "hot";
  etaFrom?: number;
};
type FrameIntent = {
  action: "clarify" | "search";
  language: "en" | "hi";
  noAction: true;
  uncertainFields?: Missing[];
  query?: string;
  alternateQuery?: string;
  diet?: "jain" | "veg";
  allergens?: (typeof ingredients)[number][];
  budget?: number;
  preferredPrice?: number;
  includesFees?: boolean;
  filters?: { maxEta: number };
  preferences?: Preferences;
  preferFast?: boolean;
};
// A restricted, read-only semantic frame. Slots are discovered independently
// and attached to their own units. Unrecognized filler has no authority.
const aliases = new Map<string, string>();
for (const row of [
  "add ऐड एड",
  "place प्लेस",
  "permission परमिशन",
  "mila मिला मिलाकर",
  "saath साथ",
  "paneer पनीर",
  "paratha पराठा परांठा पराठे",
  "rice चावल राइस",
  "pulao पुलाव",
  "idli इडली",
  "vada वड़ा वडा",
  "dosa डोसा",
  "biryani बिरयानी",
  "sandwich सैंडविच",
  "wrap रैप",
  "pizza पिज्जा",
  "noodles नूडल्स",
  "poha पोहा",
  "curry करी",
  "dal dhal daal दाल",
  "roti रोटी",
  "burger बर्गर",
  "pasta पास्ता",
  "samosa समोसा",
  "khichdi खिचड़ी",
  "salad सलाद",
  "veg vegetarian शाकाहारी वेज वेजिटेरियन वेजीटेरियन",
  "jain जैन",
  "or या ya ऑर ऑर",
  "show देखना find compare suggest recommend dikhao batao dekhna दिखाओ बताओ सजेस्ट दिखाइए",
  "option options choices विकल्प",
  "minutes minute mins min minut मिनट मिनिट्स मिनट्स मिनिट",
  "delivery डिलीवरी डिलिवरी",
  "budget बजट",
  "maximum max अधिकतम मैक्सिमम",
  "around about roughly lagbhag लगभग",
  "rupees rupaye rupee रुपये रुपए",
  "peanut peanuts groundnut groundnuts मूंगफली पीनट पीनट्स पीनटस",
  "allergy allergic एलर्जी",
  "avoid excluding exclude बिना without अवॉइड अवॉयड",
  "spicy teekha तीखा स्पाइसी",
  "medium madhyam मध्यम मीडियम मिडियम",
  "mild हल्का",
  "fast faster jaldi जल्दी फास्ट",
  "cart कार्ट",
  "order ऑर्डर",
  "later baad बाद",
  "not mat नहीं मत nahi never don't dont नहीं नही",
  "actually correction sorry बल्कि एक्चुअली एक्चुली",
  "north उत्तर नॉर्थ नार्थ",
  "south दक्षिण साउथ",
  "indian भारतीय इंडियन",
  "from se से",
  "in andar अंदर",
  "with including सहित इंक्लूडिंग इंक्लुडिंग इन्क्लूडिंग इंक्लूसिव",
  "to तक",
]) {
  const [key, ...variants] = row.split(" ");
  for (const word of variants) aliases.set(word, key);
}
const dishes = new Set(
  "paneer paratha rice pulao idli vada dosa biryani sandwich wrap pizza noodles poha dal roti burger pasta samosa khichdi salad".split(
    " ",
  ),
);
const ingredients = [
  "peanut",
  "soy",
  "gluten",
  "dairy",
  "egg",
  "shellfish",
] as const;
export function normalizeSlots(input: string) {
  return (
    input
      .normalize("NFKC")
      .toLowerCase()
      .replaceAll("’", "'")
      .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
      .match(/[\p{L}\p{M}']+|\d+|₹/gu) ?? []
  ).map((w) => aliases.get(w) ?? w);
}
// The provider may repeat the spoken script or a descriptive suffix.
// Only match an already independently extracted catalog term.
export function catalogTerm(value: unknown) {
  return typeof value === "string" &&
    (dishes.has(value) || value === "paneer curry")
    ? value
    : undefined;
}
export function matchesDish(candidate: string, expected: string) {
  const tokens = normalizeSlots(candidate);
  return (
    tokens.filter((v) => !["based", "dish", "option"].includes(v)).join(" ") ===
    expected
  );
}
export function alternativeFrame(text: string) {
  return readFrame(text, false);
}

// Only for a failed discovery. Recognized dishes can anchor a
// correction prompt, but cannot authorize a search by itself.
export function correctionAnchor(text: string) {
  const read = readFrame(text, true)?.intent;
  if (
    read?.action === "search" &&
    read.query &&
    !alternativeFrame(text) &&
    read.budget &&
    read.includesFees &&
    read.filters?.maxEta &&
    read.diet &&
    !read.allergens?.length
  )
    return read;
}

function readFrame(text: string, forRepair: boolean) {
  const w = normalizeSlots(text).map((word) => {
    // De-duplicate letters only for soft ranking words. Never alter prices,
    // dish names, allergens, negations or commands.
    const hint = word.replace(/([a-z])\1+/g, "$1");
    return ["mild", "medium", "spicy"].includes(hint) ? hint : word;
  });
  if (w.length < 12 || !w.includes("show") || !w.includes("delivery")) return;
  // Repair a misheard conjunction only between independently known foods
  // in this read-only frame. Never split arbitrary words or numbers.
  for (let i = 1; i < w.length; i++) {
    if (!dishes.has(w[i - 1])) continue;
    if (["ar", "are"].includes(w[i]) && dishes.has(w[i + 1])) w[i] = "or";
    else if (/^(?:ar|or)(?:dhal|daal|dal)$/.test(w[i]))
      w.splice(i, 1, "or", "dal");
  }
  const terms: string[] = [];
  let start = -1;
  for (const [i, word] of w.entries()) {
    if (!dishes.has(word)) continue;
    if (!terms.length) start = i;
    terms.push(word + (w[i + 1] === "curry" ? " curry" : ""));
  }
  // A recognizer can drop one alternative. Only offer the dish actually
  // heard for review. An orphaned conjunction or digit is not a dish.
  const single =
    terms.length === 1 &&
    !w.includes("or") &&
    /[ऀ-ॿ]/u.test(text) &&
    w.includes("minutes") &&
    w.includes("with") &&
    w.includes("rupees") &&
    !w.some((v) =>
      ["add", "place", "order", "cart", "remove", "confirm", "update"].includes(
        v,
      ),
    );
  if (
    !(
      forRepair &&
      (terms.length === 1 ||
        (terms.length === 2 &&
          dishes.has(w[start + 2]) &&
          w[start + 1] === "at"))
    ) &&
    !single &&
    (terms.length !== 2 ||
      !w.slice(start + 1, w.lastIndexOf(terms[1].split(" ")[0])).includes("or"))
  )
    return;
  const language =
    /[\u0900-\u097f]|\b(mujhe|hai|hain|dikhao|chahiye|ke|batao|ya)\b/iu.test(
      text,
    )
      ? "hi"
      : "en";
  const has = (...values: string[]) => values.some((x) => w.includes(x));
  const uncertain = (field: Missing): FrameIntent => ({
    action: "clarify",
    language,
    uncertainFields: [field],
    noAction: true,
  });
  const edits = new Set([
    "add",
    "remove",
    "replace",
    "update",
    "change",
    "place",
    "checkout",
    "confirm",
    "डालना",
    "हटाओ",
  ]);
  const asksEdit = w.some((v) => edits.has(v));
  const prohibited = has("not", "no", "bina", "permission", "बिना");
  const future = has("later", "agar", "if", "jab", "बाद", "करूंगा", "चुनूंगा");
  const correction = has("actually", "instead", "ab", "अब", "lekin", "but");
  const audit = { prohibited, future, correction, asksEdit };
  function frame(intent: FrameIntent) {
    return { intent, audit };
  }
  // A negative or future edit is never a tool request. A mixed present
  // command with no such boundary is unresolved and cannot reach commerce.
  const immediate = w.some((v, i) => {
    if (!edits.has(v)) return false;
    const before = w.slice(Math.max(0, i - 8), i);
    const after = w.slice(i + 1, i + 5);
    const conditional =
      before.some((t) =>
        ["later", "if", "agar", "jab", "might", "permission"].includes(t),
      ) || after.includes("later");
    const denied =
      ["not", "no"].includes(before.at(-1) ?? "") ||
      (before.at(-1) === "or" &&
        edits.has(before.at(-2) ?? "") &&
        before.at(-3) === "not") ||
      after[0] === "not" ||
      (after[0] === "or" && after.includes("not"));
    return !conditional && !denied;
  });
  if (immediate) return frame(uncertain("action"));
  const exclusions = ingredients.filter((a) => has(a));
  // Scope each exclusion separately. "Without permission" can coexist
  // with "avoid peanuts" but cannot excuse an unidentified ingredient.
  const permissionAt = (i: number) =>
    ["permission", "approval", "अनुमति"].includes(w[i + 1]) ||
    (["ke", "के"].includes(w[i - 1]) &&
      ["permission", "approval", "अनुमति"].includes(w[i - 2]));
  if (
    (has("allergy", "allergies", "free", "intolerant") && !exclusions.length) ||
    has(
      "nuts",
      "nut",
      "sesame",
      "almond",
      "almonds",
      "cashew",
      "cashews",
      "lactose",
      "eggs",
      "milk",
      "onion",
      "garlic",
      "fish",
      "अंडा",
      "प्याज",
      "लहसुन",
    )
  )
    return frame(uncertain("allergen"));
  if (has("vegan", "nonveg", "non", "vegitarian", "dariyan", "मांसाहारी"))
    return frame(uncertain("diet"));
  if (
    w.some(
      (v, i) =>
        dishes.has(v) &&
        ["not", "avoid", "except", "no", "skip", "bina"].includes(w[i - 1]),
    )
  )
    return frame(uncertain("dish"));
  if (
    has("except", "skip") ||
    w.some(
      (v, i) =>
        ["avoid", "bina"].includes(v) &&
        !permissionAt(i) &&
        !exclusions.some((a) => w.slice(Math.max(0, i - 2), i + 3).includes(a)),
    )
  )
    return frame(uncertain("allergen"));
  if (
    has("more", "less") &&
    w.some(
      (x, i) =>
        x === "than" &&
        w[i - 1] === "more" &&
        w[i - 2] !== "not" &&
        w[i - 2] !== "no",
    )
  )
    return frame(uncertain("budget"));
  const fees = w.some(
    (v, i) =>
      v === "delivery" &&
      w
        .slice(Math.max(0, i - 3), i + 4)
        .some((k) =>
          [
            "with",
            "saath",
            "sath",
            "mila",
            "included",
            "inclusive",
            "samet",
          ].includes(k),
        ),
  );
  if (!fees) return frame(uncertain("fees"));
  const values = w
    .map((v, i) => ({ n: Number(v), i }))
    .filter((x) => Number.isInteger(x.n));
  const eta = values.filter(({ i }) => w[i + 1] === "minutes");
  if (eta.length !== 1 || eta[0].n < 1 || eta[0].n > 240)
    return frame(uncertain("eta"));
  const maxEta = eta[0].n;
  const range = values.find(
    ({ i }) => i === eta[0].i - 2 && ["from", "to"].includes(w[i + 1]),
  );
  if (range && (!range.n || range.n > maxEta)) return frame(uncertain("eta"));
  const prices = values.filter((x) => x !== eta[0] && x !== range);
  if (
    !has(
      "rupees",
      "₹",
      "budget",
      "maximum",
      "under",
      "around",
      "spend",
      "bill",
      "total",
    ) ||
    !prices.length ||
    prices.length > 2 ||
    prices.some((x) => x.n <= 0 || x.n > 100000) ||
    (prices.length === 2 &&
      !w
        .slice(prices[0].i + 1, prices[1].i)
        .some((v) => ["actually", "not", "matlab"].includes(v)))
  )
    return frame(uncertain("budget"));
  const cap = Math.min(...prices.map((x) => x.n));
  const approximate =
    prices.length === 1 &&
    w.slice(Math.max(0, prices[0].i - 2), prices[0].i).includes("around") &&
    !has(
      "maximum",
      "limit",
      "ceiling",
      "under",
      "budget",
      "exceed",
      "more",
      "most",
      "zyada",
    );
  const cuisine = w.findIndex(
    (v, i) => ["north", "south"].includes(v) && w[i + 1] === "indian",
  );
  const preference: Preferences = {};
  if (cuisine >= 0) preference.cuisine = w[cuisine] + " indian";
  if (has("chinese")) preference.cuisine = "chinese";
  // Interpret the modifier with its spice word. A rejected intensity
  // cannot turn into a positive hot preference when the noun repeats.
  let rejectedHot = false;
  for (const [i, v] of w.entries()) {
    const before = w[i - 1],
      after = w[i + 1];
    if (v === "medium" || v === "mild") {
      if (
        (before !== "not" || ["spicy", "mild", "medium"].includes(w[i - 2])) &&
        after !== "not" &&
        !(after === "spicy" && w[i + 2] === "not")
      )
        preference.spice = v;
    }
    if (v !== "spicy" || ["medium", "mild"].includes(before)) continue;
    if (
      before === "not" ||
      after === "not" ||
      (["too", "very", "बहुत", "zyada"].includes(before) && w[i - 2] === "not")
    ) {
      rejectedHot = true;
      if (preference.spice === "hot") delete preference.spice;
    } else if (before === "मध्य") {
      // ASR can shorten मध्यम. मध्य otherwise has unrelated meanings.
      preference.spice = "medium";
    } else if (!rejectedHot || ["actually", "instead"].includes(before))
      preference.spice = "hot";
  }
  if (range) preference.etaFrom = range.n;
  const maxPrice = prices.at(-1)!.i;
  if (!has("around") && w[maxPrice + 1] === "portions")
    return frame(uncertain("budget"));
  return frame({
    action: "search",
    language,
    noAction: true,
    query: terms[0],
    ...(terms[1] ? { alternateQuery: terms[1] } : {}),
    ...(has("jain") ? { diet: "jain" } : has("veg") ? { diet: "veg" } : {}),
    ...(exclusions.length ? { allergens: exclusions } : {}),
    ...(approximate ? { preferredPrice: cap } : { budget: cap }),
    includesFees: true,
    filters: { maxEta },
    preferences: preference,
    preferFast: has("fast"),
  });
}

export function reviewedAlternative(text: string) {
  return alternativeFrame(text)?.intent.action === "search" ? text : undefined;
}
