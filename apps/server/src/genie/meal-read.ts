import type { Intent } from "./contracts.js";

// Only accept a fully consumed, explicitly read-only request. Unknown clauses
// (especially exclusions) must go through the existing safety path.
export function mealRead(text: string): Intent | undefined {
  let s = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[,.;…!?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !/\b(?:dikhao|suggest karo|chahiye)\b/.test(s) ||
    !/\b(?:mat karna|sirf)\b/.test(s)
  )
    return;
  const cap = s.match(
    /\b(?:total budget|budget|total) ₹?(\d{1,6})(?: hai)?(?: matlab ₹?(\d{1,6}))?(?: ke andar)?/,
  );
  const eta = s.match(/\b(\d{1,3}) minutes? (?:mein|ke andar)\b/);
  const food = s.match(
    /\b(paneer|paratha|dosa|idli|vada|sandwich|pulao|biryani|poha|wrap)(?:-based)?(?: ya (paneer|paratha|dosa|idli|vada|sandwich|pulao|biryani|poha|wrap))?\b/,
  );
  const fees = s.match(
    /\b(?:delivery (?:charges )?mila ke|delivery ke saath|including delivery)\b/,
  );
  if (!food || !cap || !fees || (!eta && !cap[2])) return;
  const budget = Math.min(Number(cap[1]), Number(cap[2] ?? cap[1]));
  if (!budget || budget > 100000 || (eta && !Number(eta[1]))) return;
  const veg = /\b(?:veg|vegetarian)\b/.test(s);
  const peanut = /\bpeanuts? se allergy hai\b/.test(s);
  const spice = s.includes("extra spicy nahi hona chahiye");
  if (peanut)
    s = s
      .replace(/\bpeanuts? se allergy hai\b/, " ")
      .replace(/\bpeanut-containing dishes bilkul suggest mat karna\b/, " ");
  if (spice)
    s = s.replace(/(?:bahut oily ya )?extra spicy nahi hona chahiye/, " ");
  s = s
    .replace(food[0], " ")
    .replace(cap[0], " ")
    .replace(fees[0], " ")
    .replace(eta?.[0] ?? "", " ")
    .replace(
      /\b(?:cart mein kuch add|abhi order confirm|order place bilkul) mat karna\b/g,
      " ",
    )
    .replace(
      /\b(?:choose karne ke baad (?:do|ek) plates? add karunga|baad mein main quantity (?:ek|do) karne ko bolun toh cart update karna|meri permission ke bina)\b/g,
      " ",
    )
    .replace(
      /\b(?:veg|mujhe|meri|main|aaj|lunch|breakfast|dinner|kal|ke liye|kuch|khana|chahiye|lekin|meeting|start hone wali hai|isliye|usse pehle|delivery|ho jaani chahiye|rakhna|pehle|sirf|available|options?|dikhao|jaisa|halka|vegetarian|hoon|aur|toh|agar|possible|hai|mein se|koi|achha|suggest karo|jo|deliver ho sake|abhi)\b/g,
      " ",
    );
  if (s.trim()) return;
  return {
    action: "search",
    language: "hi",
    query: food[1],
    alternateQuery: food[2],
    noAction: true,
    includesFees: true,
    budget,
    ...(veg ? { diet: "veg" } : {}),
    ...(peanut ? { allergens: ["peanut"] } : {}),
    filters: {
      ...(eta ? { maxEta: Number(eta[1]) } : {}),
      ...(spice ? { maxSpice: 3 } : {}),
    },
  };
}
