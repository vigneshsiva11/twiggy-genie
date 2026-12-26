// Only accept a fully consumed, explicitly read-only request. Unknown clauses
// (especially exclusions) must go through the existing safety path.
export function mealRead(text: string) {
  let s = text
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/^[“"‘']+|[”"’']+$/gu, "")
    .replace(/[,.;…!?।]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/₹\s+(?=\d)/g, "₹")
    .replace(/\bkuchh\b/g, "kuch")
    .replace(/\bchahie\b/g, "chahiye")
    .replace(/\b(?:yaar|please|achcha|accha|achha|actually|umm|uh)\b/g, " ")
    .replace(/\b(?:mai|mein)(?= (?:choose|select|decide|quantity))/g, "main")
    .replace(/\b(?:min|mins|minute)\b/g, "minutes")
    .replace(/\b(?:ya phir|or)\b/g, "ya")
    .replace(
      /\b(?:total bill|total budget) (delivery (?:charges )?ke saath )?(₹?\d+)(?: (?:rupaye|rupay|rupees?|rs))? se (?:zyada|jyada) nahi hona chahiye\b/g,
      "budget $2 $1",
    )
    .replace(/\b(?:sirf|bas) (?=options)/g, "sirf ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !/\b(?:dikhao|suggest karo|chahiye)\b/.test(s) ||
    !/\b(?:mat karna|mat daalna|sirf)\b/.test(s)
  )
    return;
  const cap = s.match(
    /\b(?:total budget|budget|total) ₹?(\d{1,6})(?: (?:rupaye|rupay|rupees?|rs))?(?: hai)?(?: (?:matlab|sorry|mera matlab|correction) ₹?(\d{1,6}))?(?: ke andar)?/,
  );
  const eta = s.match(/\b(\d{1,3}) minutes? (?:mein|ke andar)\b/);
  const food = s.match(
    /\b(paneer|paratha|dosa|idli|vada|sandwich|pulao|biryani|poha|wrap|rice)(?:-based)?(?: ya (paneer|paratha|dosa|idli|vada|sandwich|pulao|biryani|poha|wrap|rice)(?:-based)?)?\b/,
  );
  const fees = s.match(
    /\b(?:delivery (?:charges )?mila ke|delivery (?:charges )?ke saath|including delivery)\b/,
  );
  const pair = /\b(?:dono ke liye|hum dono|do logon ke liye)\b/.test(s);
  const spicy = /\bspicy (?:food|khana) pasand hai\b/.test(s);
  const cuisine = s.match(/\b(north indian|south indian|chinese)\b/);
  const alliums = /\b(?:onion aur garlic|garlic aur onion) avoid karna hai\b/;
  const jain = alliums.test(s);
  if (
    (!food && !pair && !cuisine) ||
    !cap ||
    !fees ||
    (!eta && !cap[2] && !cuisine && !jain)
  )
    return;
  const budget = Math.min(Number(cap[1]), Number(cap[2] ?? cap[1]));
  if (!budget || budget > 100000 || (eta && !Number(eta[1]))) return;
  const veg = /\b(?:veg|vegetarian)\b/.test(s);
  const exclusion = /\bpeanuts? (?:se allergy hai|bilkul nahi hone chahiye)\b/;
  const peanut = exclusion.test(s);
  const spice = s.includes("extra spicy nahi hona chahiye");
  if (pair)
    s = s.replace(
      /\b(?:dono ke liye|hum dono|do logon ke liye|mera friend|karne wale|usko|spicy (?:food|khana) pasand hai)\b/g,
      " ",
    );
  if (peanut)
    s = s
      .replace(exclusion, " ")
      .replace(/\bpeanut-containing dishes bilkul suggest mat karna\b/, " ");
  if (spice)
    s = s.replace(/(?:bahut oily ya )?extra spicy nahi hona chahiye/, " ");
  s = s
    .replace(food?.[0] ?? "", " ")
    .replace(cuisine?.[0] ?? "", " ")
    .replace(alliums, " ")
    .replace(
      /\b(?:cart mein kuch mat daalna|abhi order mat karna|baad (?:mein|main) quantity decide (?:karunga|karungi))\b/g,
      " ",
    )
    .replace(
      /\b(?:raat|shayad|dish|par|suitable|recommendations do|hain)\b/g,
      " ",
    )
    .replace(cap[0], " ")
    .replace(fees[0], " ")
    .replace(eta?.[0] ?? "", " ")
    .replace(
      /\b(?:cart mein kuch add|abhi order confirm|order place(?: bilkul)?) mat karna\b/g,
      " ",
    )
    .replace(
      /\b(?:(?:choose|select|decide) karne ke baad (?:do|ek|teen|one|two|three|[1-9]) (?:plates?|portions?) add (?:karunga|karungi)|baad (?:me|mein) (?:main )?quantity (?:ek|do|teen|one|two|three|[1-9]) karne ko (?:bolun|bolu|kahun) (?:toh|to) cart update karna|meri (?:permission|approval) ke bina)\b/g,
      " ",
    )
    .replace(
      /\b(?:veg|mujhe|meri|main|aaj|lunch|breakfast|dinner|kal|ke liye|kuch|khana|chahiye|lekin|meeting|start hone wali hai|isliye|usse pehle|delivery|ho jaani chahiye|rakhna|pehle|sirf|available|options?|dikhao|jaisa|halka|vegetarian|hoon|aur|toh|agar|possible|hai|mein se|koi|achha|suggest karo|jo|deliver ho sake(?:in)?|abhi)\b/g,
      " ",
    );

  if (s.trim()) return;
  return {
    action: "search" as const,
    language: "hi" as const,
    query: food?.[1],
    ...(pair ? { quantity: 2 } : {}),
    alternateQuery: food?.[2],
    noAction: true,
    includesFees: true,
    budget,
    ...(jain ? { diet: "jain" as const } : veg ? { diet: "veg" as const } : {}),
    ...(peanut ? { allergens: ["peanut" as const] } : {}),
    filters: {
      ...(cuisine ? { cuisine: cuisine[1] } : {}),
      ...(spicy ? { minSpice: 3 } : {}),
      ...(eta ? { maxEta: Number(eta[1]) } : {}),
      ...(spice ? { maxSpice: 3 } : {}),
    },
  };
}
