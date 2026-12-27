import { allergen, budget } from "../../../../packages/contracts/src/index.js";
import type { Intent, State } from "./contracts.js";

// Consume only constraint phrases whose meaning can be verified independently.
// Unconsumed safety language, negation or ambiguous amounts need a new turn.
export function reconcileRead(
  text: string,
  model: Intent,
  state: State,
): Intent {
  const clarify: Intent = { action: "clarify", language: state.language };
  if (
    !["search", "cart", "track"].includes(model.action) ||
    model.operation ||
    model.ordinal ||
    model.dishId ||
    state.replacementFor ||
    state.awaitingAdd
  )
    return clarify;

  let remaining = text.normalize("NFKC").toLowerCase().replaceAll("’", "'");
  const eta =
    /\b(?:within|at most|under)\s+(\d+)\s*(?:minutes?|mins?)\b|\b(\d+)\s*(?:minutes?|mins?)\s*(?:at most|ke andar|se kam|mein)\b/g;
  const cap =
    /(?:\b(?:at most|under|within|up to|do not exceed)\s*(?:₹|rs\.?|inr)?\s*(\d+)(?:\s*rupees?)?\b|(?:₹\s*)?(\d+)\s*(?:(?:rupees?|rupaye)\s+)?(?:ke andar|se kam|se (?:zyada|jyada) nahi|se upar bilkul nahi jaana)\b)/g;
  const amounts = (pattern: RegExp) => {
    const values = [...remaining.matchAll(pattern)].map((m) =>
      Number(m[1] ?? m[2]),
    );
    remaining = remaining.replace(pattern, " ");
    return values;
  };
  // A countdown alone describes an event. Require an explicit request to
  // arrive before that event before treating it as a delivery limit.
  remaining = remaining.replace(
    /\b(?:meeting|class|call) (?:shuru hone mein|starts in) (\d+) (?:minutes?|mins?) (?:hain|hai)?\s*[,;]?\s*(?:usse pehle (?:aa jaye|aaye|pahunche)|(?:please )?(?:arrive|get here) before (?:then|it starts))\b/g,
    "within $1 minutes",
  );
  const times = amounts(eta);
  const caps = amounts(cap);
  const preferences = amounts(
    /\b(?:around|roughly|about|lagbhag)\s*(?:₹|rs\.?|inr)?\s*(\d+)(?:\s*rupees?)?\b/g,
  );
  if (
    [...times, ...caps, ...preferences].some(
      (v) => !budget.safeParse(v).success,
    ) ||
    times.length > 1 ||
    preferences.length > 1 ||
    (preferences.length > 0 && caps.length > 0) ||
    caps.length > 1
  )
    return clarify;
  const fees =
    /\b(?:including (?:all )?delivery(?: charges?| fees?)?|delivery (?:samet|mila ke|ke saath|aur sab charges jod ke)|all[- ]inclusive)\b/g;
  const includesFees = remaining.search(fees) >= 0;
  remaining = remaining.replace(fees, " ");
  remaining = remaining.replace(
    /\b(?:sirf|only) (jain|vegetarian|veg)\b/g,
    "$1",
  );
  const diets = [...remaining.matchAll(/\b(jain|vegetarian|veg)\b/g)].map(
    (m) => (m[1] === "jain" ? ("jain" as const) : ("veg" as const)),
  );
  if (new Set(diets).size > 1) return clarify;
  remaining = remaining.replace(/\b(jain|vegetarian|veg)\b/g, " ");
  const exclusions: NonNullable<Intent["allergens"]> = [];
  remaining = remaining.replace(
    /\b(?:allergic to|without|avoid) (tree nuts?|[a-z]+)\b(?=\s*[.!?]?$)/g,
    (original, word: string) => {
      const parsed = allergen.safeParse(word);
      if (!parsed.success) return original;
      exclusions.push(parsed.data);
      return " ";
    },
  );
  remaining = remaining.replace(
    /\b(peanuts?|groundnuts?|moongfali|dairy|soy|gluten|shellfish|egg)\s+(?:se allergy(?: hai)?|allergy)\b/g,
    (_, word: string) => {
      const parsed = allergen.safeParse(word === "moongfali" ? "peanut" : word);
      if (parsed.success) exclusions.push(parsed.data);
      return " ";
    },
  );
  if (
    /[₹\d]|\b(?:max\w*|limit|cap|ceiling|under|below|within|exceed|budget|rupees?|rupaye|sau|hundred|minutes?|mins?|eta|andar|delivery|fees?|non|nonveg|eggetarian|vegan|allerg\w*|avoid|without|free|peanuts?|gluten|soy|dairy|eggs?|nuts?|shellfish|only|mat|nahi|nahin|never|don't|dont|not|no|skip|except|hold|instead|rather|but|unless|except|hours?|seconds?|paise|hazar|thousand|zyada|jyada|bina|sirf|jaldi|sesame|fish|wheat|milk|onion|garlic|less|more|cheaper)\b/iu.test(
      remaining,
    )
  )
    return clarify;
  if (
    (includesFees && !caps.length) ||
    (model.includesFees && !includesFees) ||
    (model.budget && !caps.length) ||
    (model.preferredPrice && !caps.length && !preferences.length) ||
    (model.diet && model.diet !== diets[0]) ||
    model.allergens?.some((a) => !exclusions.includes(a)) ||
    (model.filters?.maxEta && !times.length) ||
    model.quantity ||
    model.preferredDish
  )
    return clarify;
  if (model.action !== "search")
    return preferences.length ||
      caps.length ||
      times.length ||
      diets.length ||
      exclusions.length
      ? clarify
      : { action: model.action, language: model.language };
  if (!model.query && state.query && !model.filters?.cuisine) return clarify;
  const result = { ...model };
  delete result.preferredPrice;
  if (result.query && diets.length) {
    result.query = result.query.replace(/^(?:jain|vegetarian|veg)\s+/i, "");
  }
  if (preferences.length) result.preferredPrice = preferences[0];
  if (caps.length) result.budget = caps[0];
  if (includesFees) result.includesFees = true;
  if (diets.length) result.diet = diets[0];
  if (exclusions.length) result.allergens = [...new Set(exclusions)];
  const maxEta = Math.min(
    times[0] ?? Infinity,
    state.filters?.maxEta ?? Infinity,
  );
  if (Number.isFinite(maxEta)) result.filters = { ...result.filters, maxEta };
  return result;
}

// Rebuild from independent evidence, never spread remote fields into an action.
export function reconcileCompound(
  evidence: Intent,
  model: Intent | undefined,
  state: State,
): Intent {
  const grounded: Intent = {
    ...evidence,
    filters: {
      ...evidence.filters,
      maxEta: Math.min(
        evidence.filters!.maxEta!,
        state.filters?.maxEta ?? Infinity,
      ),
    },
  };
  // Accept only grounded fields. A missing second dish, spurious spice
  // level or future quantity must not erase the other independently known slots.
  if (
    !model ||
    model.action !== "search" ||
    model.operation ||
    model.quantity ||
    model.uncertainFields?.length ||
    model.dishId ||
    model.ordinal ||
    !model.noAction
  )
    return grounded;
  const proposed = [model.query, model.alternateQuery].map((q) =>
    q?.trim().toLowerCase(),
  );
  if (proposed[0] !== evidence.query || proposed[1] !== evidence.alternateQuery)
    return grounded;
  return {
    ...grounded,
    language: model.language,
    query: proposed[0],
    alternateQuery: proposed[1],
  };
}
