import type { Intent } from "./contracts.js";

// Read-only grammar. Consume whole tokens so a qualifier cannot disappear
// inside a dish name. Never use recognition aliases for cart commands.
const words = new Map(
  Object.entries({
    बिरयानी: "biryani",
    बिरियानी: "biryani",
    डोसा: "dosa",
    इडली: "idli",
    पनीर: "paneer",
    पुलाव: "pulao",
    रैप: "wrap",
    सैंडविच: "sandwich",
    पिज्जा: "pizza",
    पास्ता: "pasta",
    थाली: "thali",
    मसाला: "masala",
    राइस: "rice",
    दाल: "dal",
    खिचड़ी: "khichdi",
    पराठा: "paratha",
    नूडल्स: "noodles",
    कटलेट: "cutlet",
    वेजिटेरियन: "veg",
    वेजीटेरियन: "veg",
    वेजिटेरिअन: "veg",
    वेज: "veg",
    शाकाहारी: "veg",
    vegetarian: "veg",
    जैन: "jain",
    पीनट: "peanut",
    मूंगफली: "peanut",
    peanuts: "peanut",
    डेयरी: "dairy",
    ग्लूटेन: "gluten",
    सोया: "soy",
    एलर्जी: "allergy",
    से: "se",
    की: "ki",
    है: "hai",
    डिलीवरी: "delivery",
    डिलिवरी: "delivery",
    बजट: "budget",
    अधिकतम: "maximum",
    विकल्प: "options",
    विकल्पों: "options",
    मैक्सिमम: "maximum",
    मिनट: "minutes",
    के: "ke",
    अंदर: "andar",
    रुपये: "rupees",
    रुपए: "rupees",
    जल्दी: "jaldi",
    ऐड: "add",
    एड: "add",
    मत: "mat",
    करना: "karna",
    करो: "karo",
    कुछ: "kuch",
    में: "mein",
    कार्ट: "cart",
    कार्ड: "card",
    अभी: "abhi",
    चाहिए: "chahiye",
    दिखाओ: "dikhao",
    दिखाइए: "dikhao",
    ऑप्शन: "options",
  }),
);
const dishes = new Set(
  "biryani dosa idli paneer pulao wrap sandwich pizza pasta thali masala rice dal khichdi paratha noodles cutlet".split(
    " ",
  ),
);
export function spokenDiscovery(
  input: string,
  proposedDish?: string,
): Intent | undefined {
  if (!/[\u0900-\u097f]/u.test(input) || !/बजट|budget|₹|maximum/.test(input))
    return;
  const tokens = input
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 2406))
    .replace(/₹\s*/g, "₹")
    .split(/[\s,।!?]+/)
    .map((w) => words.get(w.replace(/^(ऑप्श)(?:ंस|न्स)$/u, "$1न")) ?? w);
  if (
    !tokens.some((w) =>
      ["chahiye", "dikhao", "options", "दिखाकर", "show", "suggest"].includes(w),
    )
  )
    return;
  const unclear: Intent = {
    action: "clarify",
    language: "hi",
    reviewDiscovery: tokens.includes("allergy") ? "allergy" : "constraints",
  };
  let rest = " " + tokens.join(" ") + " ";
  const take = (pattern: RegExp) => {
    const m = rest.match(pattern);
    if (m) rest = rest.replace(pattern, " ");
    return m;
  };
  take(
    / (?:(?:और|aur|and) )?(?:abhi )?(?:(?:cart|card) (?:mein|मैं) |कार्टमैन )?(?:kuch )?(?:add|डालना) mat (?:karna|karo) /,
  );
  // A terminal negative edit clause never authorizes a mutation. Only
  // separate it if the request already explicitly asks to show options.
  rest = rest.replace(
    /( dikhao )(?:(?:और|aur|and) )?abhi (?:[\p{L}\p{M}]+ ){0,3}mat (?:karna|karo) $/u,
    (clause: string) =>
      /allerg|diet|veg|jain|peanut|soy|dairy|gluten|egg|delivery|budget|minutes|बिना|नहीं|मत|छोड़|परहेज/.test(
        clause,
      )
        ? clause
        : " dikhao ",
  );
  const allergens: NonNullable<Intent["allergens"]> = [];
  for (const a of ["peanut", "dairy", "gluten", "soy"] as const) {
    if (take(new RegExp(" " + a + " (?:se |ki )?allergy(?: hai)? "))) {
      allergens.push(a);
      // A repeated exclusion may be garbled. Keep the explicit allergy binding.
      take(
        new RegExp(
          " " +
            a +
            " (?:वाली|वाला|wali|wala) (?:कोई भी |koi bhi )?(?:(?:इस्मत|मत) (?:दिखने|दिखाना)|(?:डिश |dish )?mat (?:दिखाना|dikhana)) ",
        ),
      );
    }
  }
  // Keep a recognized exclusion even if the dish or limits need review.
  // A second unresolved allergy must still block all discovery.
  const missing = rest.includes(" allergy ");
  if (missing) {
    unclear.uncertainFields = ["allergen"];
    // Preserve only a single unknown ingredient slot. Never treat a
    // speech alternative or a previous exclusion as its confirmation.
    if (
      !take(/ [\p{L}\p{M}]+ (?:se |ki )?allergy(?: hai)? /u) ||
      rest.includes(" allergy ")
    )
      return unclear;
  }
  if (allergens.length) {
    unclear.allergens = allergens;
    unclear.reviewDiscovery = "constraints";
  }
  const price =
    take(
      / (?:maximum |max )?(?:budget |under |within )₹?([1-9]\d{0,5})(?: rupees)?(?: hai)? /,
    ) ?? take(/ ₹?([1-9]\d{0,5})(?: rupees)? ke andar /);
  if (!price || Number(price[1]) > 100000) return unclear;
  const eta = take(/ ([1-9]\d{0,2}) minutes ke andar /);
  const diet = take(/ (veg|jain) /)?.[1];
  take(/ (?:अगर पॉसिबल|agar possible) (?:तो|to) (?:दो|do) (?=jaldi delivery )/);
  const preferFast = Boolean(take(/ (?:jaldi|fast|faster) delivery /));
  const fees = take(
    / (?:delivery (?:चार्जेस|चार्ज|charges?|fees?) (?:मिलने ki|मिलाकर|milakar|मिला कर)|delivery (?:ke|ki) (?:साथ|saath)|including delivery|delivery included) /,
  );
  // Delivery near an explicit cap with an unclear connector is
  // conservatively inclusive. This keeps checkout blocked without fees.
  const uncertainFees =
    missing && !fees && take(/ delivery [\p{L}\p{M}]+ (?:का|ki|ke) /u);
  take(/ options दिखा (?:hai|हो) /);
  // Segment the display clause from dish and constraint slots. A
  // truncated trailing fragment cannot schedule any future edit.
  if (
    missing &&
    preferFast &&
    !/allerg|diet|veg|jain|peanut|soy|dairy|gluten|egg|delivery|budget|minutes|बिना|नहीं|परहेज/.test(
      rest.split(" abhi ").at(-1) ?? "",
    )
  )
    take(/ (?:वेल |वाले )?options dikhao abhi (?:[\p{L}\p{M}]+ ){1,3}$/u);
  // The model may identify a new code-switched food noun. Require a
  // literal span in a dish slot and independently consume every constraint.
  // Never authorize a model substitution for a recognized dish.
  const proposal = proposedDish?.trim().toLowerCase();
  const grounded =
    proposal &&
    /^[a-z]{3,24}(?: [a-z]{3,24})?$/.test(proposal) &&
    !/allerg|without|no |add|order|diet|veg|jain|meat|egg|milk|free|nut|soy|avoid|gluten|spice|spicy|limit|under|budget|price|delivery|hour|minute|mat |bina|nahi/.test(
      proposal,
    ) &&
    (rest.includes(" " + proposal + " chahiye ") ||
      rest.includes(" " + proposal + " dikhao "));
  const query: string[] = [];
  for (const w of rest.trim().split(/ +/)) {
    if (dishes.has(w) || (grounded && proposal.split(" ").includes(w)))
      query.push(w);
    else if (
      !/^(?:मुझे|आज|डिनर|लंच|लिए|ke|mujhe|aaj|dinner|lunch|liye|chahiye|तो|to|मेरा|mera|अगर|पॉसिबल|agar|possible|हो|वाले|options|दिखाकर|dikhao|show|suggest|please|abhi|हैं)$/.test(
        w,
      )
    )
      return {
        ...unclear,
        reviewDiscovery: !tokens.some((t) => dishes.has(t))
          ? "dish"
          : "constraints",
      };
  }
  if (
    !query.length ||
    query.length > 2 ||
    (query.length === 2 &&
      !(grounded && query.join(" ") === proposal) &&
      !["masala", "paneer", "dal"].includes(query[0]))
  )
    return { ...unclear, reviewDiscovery: "dish" };
  return {
    action: missing ? "clarify" : "search",
    ...(missing ? { reviewDiscovery: "allergy" as const } : {}),
    language: "hi",
    query: query.join(" "),
    budget: Number(price[1]),
    includesFees: Boolean(fees || uncertainFees),
    ...(missing ? { uncertainFields: ["allergen" as const] } : {}),
    noAction: true,
    preferFast,
    ...(diet === "veg" || diet === "jain" ? { diet } : {}),
    ...(allergens.length ? { allergens } : {}),
    ...(eta ? { filters: { maxEta: Number(eta[1]) } } : {}),
  };
}
