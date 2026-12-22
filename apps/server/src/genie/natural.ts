import { allergen, city } from "../../../../packages/contracts/src/index.js";
import type { Intent } from "./contracts.js";

const countWords = [
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];
function count(word: string) {
  const hindi = ["ek", "do", "teen", "chaar", "paanch"];
  return (
    Number(word) || countWords.indexOf(word) + 1 || hindi.indexOf(word) + 1
  );
}
const cuisines = [
  "south indian",
  "north indian",
  "chinese",
  "italian",
  "mexican",
  "continental",
  "punjabi",
  "bengali",
  "mughlai",
  "thai",
];
// Only complete, unambiguous edit clauses can reach a cart mutation.
export function conversational(
  text: string,
  language: Intent["language"],
): Intent | undefined {
  const clarify: Intent = { language, action: "clarify" };
  const clean = text
    .replace(
      /^(?:actually[,]? |please |could you |can you |can i |would you )+/,
      "",
    )
    .replace(/(?: instead| please)+$/, "");
  if (
    /^(?:undo|cancel|revert) (?:that |my |the )?last (?:change|edit|addition)$/.test(
      clean,
    )
  )
    return { action: "cart", language, operation: "undo" };
  if (
    /^(?:don['’]?t|do not) (?:order|checkout|place (?:the )?order)(?: yet)?[, ]+(?:just )?(?:show|tell)(?: me)? (?:the |my )?(?:total|cart)$/.test(
      clean,
    )
  )
    return { language, action: "cart" };
  if (
    /^(?:what(?:'s| is) (?:the |my )?|show |tell me )?(?:delivery time|eta|delivery estimate)$/.test(
      clean,
    )
  )
    return { language, action: "search", operation: "eta" };
  const change = clean.match(
    /^(?:(?:make (?:it|that)|set (?:it|quantity) to) ([a-z]+|\d+)(?: plates?| portions?)?|([a-z]+|\d+) (?:plates?|portions?) (kam )?kar do)$/,
  );
  if (change) {
    const quantity = count(change[1] ?? change[2]);
    if (!quantity || quantity > 99) return clarify;
    return {
      action: "set",
      language,
      quantity,
      ...(change[3] ? { operation: "decrease" as const } : {}),
    };
  }
  if (
    /^(?:add|put) (?:that|this|the same)(?: one| dish)?(?: (?:in|to) (?:the |my )?cart)?$/.test(
      clean,
    )
  )
    return { language, action: "add", operation: "reselect", quantity: 1 };
  if (
    /^(?:i(?: am|'m) )?allergic to /.test(clean) &&
    /,? remember (?:that|this) for (?:this|my) order$/.test(clean)
  ) {
    const value = allergen.safeParse(
      clean
        .replace(/^.*?allergic to /, "")
        .replace(/,? remember (?:that|this) for (?:this|my) order$/, ""),
    );
    return value.success
      ? { language, action: "restrict", allergens: [value.data] }
      : clarify;
  }
  if (
    /\b(?:mat|nahi|nahin|never|don't|don’t|dont|not)\b/.test(clean) &&
    /\b(?:add|order|remove|cancel|hata|karna|daalo)\b/.test(clean)
  )
    return { ...clarify, operation: "negative" };
  if (
    /\b(?:add|put|delete|remove|replace|swap|cancel|order|preview|place|approve|confirm|change|set|ignore|mat|never|except|unless|instead|or|ya|then)\b|[;{}]/.test(
      clean,
    )
  )
    return;
  if (
    /^(?:show |find |get |isse |is se |kuch )*(?:cheaper|sasta)(?: (?:something|options?|one|kuch|dikhao|than this|than that))*$/.test(
      clean,
    ) ||
    /^(?:show|find) (?:me )?something cheaper$/.test(clean)
  )
    return { language, action: "search", operation: "cheaper" };
  if (
    /^(?:show|find|get)(?: me)? (?:something |a dish )?(?:less spicy|milder)(?: than (?:the )?(?:previous option|last one|that|this))?$/.test(
      clean,
    )
  )
    return { language, action: "search", operation: "milder" };
  if (
    /^(?:get |show |find |have )?(?:me )?(?:the )?same (?:dish|item) (?:from|at) (?:another|a different) restaurant$/.test(
      clean,
    )
  )
    return { language, action: "search", operation: "elsewhere" };
  if (
    !/\b(?:spicy|mild|minutes?|mins?|without|rated|rating|cuisine|non[- ]veg|eggetarian|mein|chahiye|dikhao|options|vegetarian)\b/.test(
      clean,
    ) &&
    !cuisines.some((c) => clean.includes(c))
  )
    return;
  if (/\b(?:spicy kam|kam spicy|mirch kam|less spicy)\b/.test(clean)) return;
  if (
    /\d[.,]\d/.test(
      clean.replace(
        /\b(?:rated|rating)(?: at least| above| of)? \d\.\d+\b/g,
        "",
      ),
    ) ||
    /-\s*\d/.test(clean)
  )
    return clarify;
  const filters: NonNullable<Intent["filters"]> = {};
  const intent: Intent = { action: "search", language, filters };
  let q = clean;
  const mild =
    /\b(?:not spicy|non[- ]spicy|mild|spicy (?:nahi|nahin) chahiye)\b/;
  if (mild.test(q)) {
    filters.maxSpice = 1;
    q = q.replace(mild, " ");
  } else if (/\bspicy\b/.test(q)) {
    filters.minSpice = 3;
    q = q.replace(/\bspicy\b/, " ");
  }
  if (
    /\b(?:never|don't|dont|don’t|not|nahi|nahin|avoid|no|allerg\w*)\b/.test(q)
  )
    return;
  const eta = q.match(
    /\b(?:in|under|within|at most|up to|less than) (\d+) (?:minutes?|mins?)\b/,
  );
  if (eta) {
    filters.maxEta = Number(eta[1]);
    if (!filters.maxEta || filters.maxEta > 1440) return clarify;
    q = q.replace(eta[0], " ");
  }
  const rating = q.match(
    /\b(?:restaurants? )?(?:rated|rating)(?: at least| above| of)? (\d(?:\.\d+)?|one|two|three|four|five)\b(?:\+| stars?)?/,
  );
  if (rating) {
    filters.minRestaurantRating = count(rating[1]);
    if (
      filters.minRestaurantRating <= 0 ||
      filters.minRestaurantRating > 5 ||
      /\b(?:point|half)\b/.test(q)
    )
      return clarify;
    q = q.replace(rating[0], " ");
  }
  const price = q.match(
    /\b(?:at most|under|below|within|up to|budget(?: of)?)\s*(?:₹|rs\.? |inr )?(\d+)(?: rupees?)?\b|\b(\d+) (?:rupees? )?ke andar\b/,
  );
  if (price) {
    intent.budget = Number(price[1] ?? price[2]);
    if (!intent.budget || intent.budget > 100000) return clarify;
    q = q.replace(price[0], " ");
  }
  const exclusion = q.match(/\bwithout ([\w-]+(?: (?:and|aur) [\w-]+)*)/);
  if (exclusion) {
    const list = allergen
      .array()
      .safeParse(exclusion[1].split(/ (?:and|aur) /));
    if (!list.success) return clarify;
    intent.allergens = list.data;
    q = q.replace(exclusion[0], " ");
  }
  const diet = q.match(
    /\b(non[ -]?veg(?:etarian)?|veg(?:etarian)?|jain|eggetarian)\b/,
  );
  if (diet) {
    intent.diet = diet[0].startsWith("non")
      ? "nonveg"
      : diet[0].startsWith("veg")
        ? "veg"
        : diet[0] === "jain"
          ? "jain"
          : "eggetarian";
    q = q.replace(diet[0], " ");
  }
  for (const place of city.options)
    if (q.includes(place.toLowerCase())) {
      if (filters.city) return clarify;
      filters.city = place;
      q = q.replace(place.toLowerCase(), " ");
    }
  for (const cuisine of cuisines)
    if (q.includes(cuisine)) {
      if (filters.cuisine) return clarify;
      filters.cuisine = cuisine;
      q = q.replace(cuisine, " ");
    }
  const qty = q.match(
    /\b(\d+|one|two|three|four|five|ek|do|teen) (?:plates?|portions?)\b/,
  );
  if (qty) {
    intent.quantity = count(qty[1]);
    if (!intent.quantity || intent.quantity > 99) return clarify;
    q = q.replace(qty[0], " ");
  }
  if (
    !Object.keys(filters).length &&
    !intent.allergens &&
    !intent.diet &&
    !intent.quantity
  )
    return;
  if (
    /\b(?:without|under|below|within|budget|rupees?|minutes?|rating|rated|veg|vegetarian|nonveg|jain|eggetarian|spicy|mild|to|free)\b|[₹\d]/.test(
      q,
    )
  )
    return clarify;
  const query = q
    .replace(
      /\b(?:show|find|suggest|recommend|me|my|i|want|would|like|some|something|food|dish|dishes|options?|menu|cuisine|that|can|arrive|delivery|delivered|open|restaurants?|in|near|from|with|of|and|please|aur|mein|mujhe|dikhao|chahiye|ka|hai|get|a|an|the)\b/g,
      " ",
    )
    .replace(/,/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    query &&
    filters.cuisine &&
    !/\b(find|show|recommend|suggest|dikhao|chahiye)\b/.test(clean) &&
    !intent.budget &&
    !intent.diet &&
    !intent.allergens &&
    Object.keys(filters).length === 1
  )
    return;
  if (query.length > 100) return clarify;
  if (query) intent.query = query;
  return intent;
}
