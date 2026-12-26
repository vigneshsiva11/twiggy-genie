import type { Intent } from "./contracts.js";

// Read-only grammar. Consume whole tokens so a qualifier cannot disappear
// inside a dish name. Never use recognition aliases for cart commands.
const words = new Map(
  Object.entries({
    rupaye: "rupees",
    rupay: "rupees",
    रुपया: "rupees",
    rupee: "rupees",
    moongfali: "peanut",
    mungfali: "peanut",
    shakahari: "veg",
    adhiktam: "maximum",
    vikalp: "options",
    कार्टमें: "cart mein",
    ऑर्डर: "order",
    अनियन: "onion",
    गार्लिक: "garlic",
    प्याज: "onion",
    लहसुन: "garlic",
    और: "aur",
    बिल्कुल: "bilkul",
    नहीं: "nahi",
    होना: "hona",
    बिरयानी: "biryani",
    बिरियानी: "biryani",
    जो: "jo",
    जाए: "sake",
    मिल: "aa",
    चावल: "rice",
    वड़ा: "vada",
    वड़ा: "vada",
    वडा: "vada",
    parathe: "paratha",
    biriyani: "biryani",
    dosas: "dosa",
    idlis: "idli",
    wraps: "wrap",
    sandwiches: "sandwich",
    डोसा: "dosa",
    दोसा: "dosa",
    सिर्फ: "sirf",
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
  "biryani dosa vada idli paneer pulao wrap sandwich pizza pasta thali masala rice dal khichdi paratha noodles cutlet".split(
    " ",
  ),
);
export function spokenDiscovery(
  input: string,
  proposedDish?: string,
): Intent | undefined {
  // Hindi script and Roman Hinglish share a clause grammar. Preserve the
  // existing conversational path for simpler commands and bare refinements.
  input = input
    .replace(
      /\btotal (\d+) (?:rupees? )?se (?:zyada|jyada) nahi (?:hona )?chahiye\b/g,
      "budget $1",
    )
    .replace(
      /\bjaldi deliver hone wal[ae] options?\b/g,
      "jaldi delivery options",
    );
  input = input
    .replace(
      /डिलीवरी सहित (?:कुल )?(?:खर्च|बजट) (.+?) (?:से (?:अधिक|ज्यादा|ज़्यादा) (?:ना? हो|नहीं))(?=[।. ]|$)/u,
      "delivery ke saath budget $1",
    )
    .replace(/मिनट में (?:पहुंच|पहुँच) जाए/u, "मिनट के अंदर");
  const hindi = /[\u0900-\u097f]/u.test(input);
  const allergyRead =
    !/\b(?:sau|hundred|rupees?|rupaye)\b|सौ|रुपये|₹/u.test(input) &&
    /(?:allergy hai|एलर्जी है)/u.test(input) &&
    /(?:chahiye|dikhao|चाहिए|दिखाओ)/u.test(input);
  const roman =
    /\b(?:chahiye|dikhao|mujhe)\b/.test(input) &&
    /\b(?:budget|maximum|adhiktam)\b/.test(input);
  if (
    !allergyRead &&
    ((!hindi && !roman) || !/बजट|budget|₹|maximum/.test(input))
  )
    return;
  input = input
    .replace(/[.।](?=\s|$)/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(?:दोपहर|रात|सुबह|शाम) के खाने के लिए/g, " ")
    .replace(/(?:दोपहर|रात|सुबह|शाम) के लिए/g, " ")
    .replace(/(?:तीन|चार|दो|पाँच) सौ पचास(?= रुपये)/gu, (w) =>
      String(
        (["दो", "तीन", "चार", "पाँच"].indexOf(w.split(" ")[0]) + 2) * 100 + 50,
      ),
    )
    .replace(/\s+/g, " ")
    .trim();
  const spokenNumbers: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    ek: 1,
    do: 2,
    teen: 3,
    chaar: 4,
    char: 4,
    paanch: 5,
    एक: 1,
    दो: 2,
    तीन: 3,
    चार: 4,
    पांच: 5,
    पाँच: 5,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    bees: 20,
    tees: 30,
    chalis: 40,
    बीस: 20,
    तीस: 30,
    चालीस: 40,
  };
  input = input
    .replace(
      /([\p{L}\p{M}]+) (?:hundred|sau|सौ)(?= (?:rupees?|rupaye|रुपये|रुपए|है|hai)|$)/gu,
      (phrase, w: string) =>
        spokenNumbers[w] <= 5 ? String(spokenNumbers[w] * 100) : phrase,
    )
    .replace(/([\p{L}\p{M}]+)(?= (?:minutes?|मिनट) )/gu, (phrase, w: string) =>
      spokenNumbers[w] >= 20 ? String(spokenNumbers[w]) : phrase,
    );
  if (
    roman &&
    !hindi &&
    /\b(?:lagbhag|around|roughly|approximately)\b/.test(input)
  )
    return;
  if (
    roman &&
    !hindi &&
    !/\b(?:veg|vegetarian|shakahari|jain|delivery|allergy)\b/.test(input)
  )
    return;
  // दौसा can also be a place. Only repair it in a food noun slot.
  input = input.replace(
    /(वेजीटेरियन|वेजिटेरियन|शाकाहारी|मसाला|वेज) दौसा(?= चाहिए| दिखाओ)/gu,
    "$1 डोसा",
  );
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
  const cuisine = take(
    / (south indian|north indian|chinese) (?:khana |food )?/,
  );
  const preferred = take(/ (?:preferably|prefer) (?!karo )/);
  take(/ (?:aur |and )?(?:abhi )?(?:order|checkout) mat (?:karna|karo) /);
  const allergens: NonNullable<Intent["allergens"]> = [];
  for (const a of ["peanut", "dairy", "gluten", "soy"] as const) {
    // A strict exclusion is not a diagnosis. Consume either form without
    // inventing allergy language in the transcript.
    if (
      take(new RegExp(" " + a + " (?:se |ki )?allergy(?: hai)? ")) ||
      take(new RegExp(" (?:lekin )?" + a + " bilkul nahi hone chahiye "))
    ) {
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
  take(/ rakhna (?=aur )/);
  const spicy = take(/ (?:kuch )?spicy (?:khana hai )?/);
  take(/ agar (?=\w+ milti? hai toh dikhao )/);
  take(/ milti? hai toh (?=dikhao )/);
  take(/ aur (?=delivery (?:mila ke|ke saath) )/);
  const price =
    take(
      / (?:maximum |max )?(?:budget (?![0-9]+ ke andar)|under |within )₹?([1-9]\d{0,5})(?: rupees)?(?: hai)? /,
    ) ?? take(/ (?:budget )?₹?([1-9]\d{0,5})(?: rupees)? ke andar /);
  if (
    price
      ? Number(price[1]) > 100000
      : !allergyRead ||
        !allergens.length ||
        /बजट|budget|₹|maximum|rupees|रुपये/.test(input)
  )
    return unclear;
  take(/ (?:aur )?delivery (?=\d+ minutes? ke andar )/);
  take(/ (?:abhi )?kuch (?:भी )?mat (?:मंगाना|जोड़ना|डालना) /);
  take(/ (?:sirf )?options दिखाना /);
  const eta = take(
    / (?:aur )?(?:jo )?([1-9]\d{0,2}) minutes? (?:ke andar|mein)(?: aa sake)? /,
  );
  const diet = take(/ (veg|jain) /)?.[1];
  if (diet === "jain") {
    if (tokens.some((t) => ["ऑयल", "oil", "तेल"].includes(t)))
      return { ...unclear, reviewDiscovery: "ingredients" };
    take(
      / (?:usmein |ismein )?(?:onion|pyaaz|pyaz) (?:aur|and) (?:garlic|lahsun) (?:bilkul )?nahi hona chahiye /,
    );
    take(/ (?:agar )?jain (?=\S+ available hai )/);
    take(/ available hai (?:toh |to )?/);
  }
  take(/ (?:अगर पॉसिबल|agar possible) (?:तो|to) (?:दो|do) (?=jaldi delivery )/);
  take(
    / (?:aur )?(?:agar )?possible (?:ho )?(?:toh|to) (?=fast delivery prefer karo )/,
  );

  const preferFast = Boolean(
    take(/ (?:aur )?(?:jaldi|fast|faster) delivery (?:prefer karo )?/),
  );
  const fees = take(
    / (?:delivery (?:चार्जेस|चार्ज|charges?|fees?) (?:मिलने ki|मिलाकर|milakar|मिला कर)|delivery (?:ke|ki) (?:साथ|saath)|delivery (?:mila ke|milakar)|including delivery|delivery included) /,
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
  const genericFood = !!diet && take(/ (?:खाना|food|khana) /);
  const query: string[] = [];
  for (const w of rest.trim().split(/ +/)) {
    if (dishes.has(w) || (grounded && proposal.split(" ").includes(w)))
      query.push(w);
    else if (
      !/^(?:mere|breakfast|office|mein|मुझे|आज|डिनर|लंच|लिए|ke|mujhe|aaj|dinner|lunch|liye|wale|sirf|chahiye|तो|to|मेरा|mera|अगर|पॉसिबल|agar|possible|हो|वाले|options|दिखाकर|dikhao|show|suggest|please|abhi|हैं)$/.test(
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
    (!query.length && !genericFood) ||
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
    ...(query.length ? { query: query.join(" ") } : {}),
    ...(price ? { budget: Number(price[1]) } : {}),
    includesFees: Boolean(fees || uncertainFees),
    ...(missing ? { uncertainFields: ["allergen" as const] } : {}),
    noAction: true,
    preferFast,
    ...(diet === "veg" || diet === "jain" ? { diet } : {}),
    ...(allergens.length ? { allergens } : {}),
    ...(preferred ? { preferredDish: true } : {}),
    ...(eta || cuisine || spicy
      ? {
          filters: {
            ...(spicy ? { minSpice: 3 } : {}),
            ...(eta ? { maxEta: Number(eta[1]) } : {}),
            ...(cuisine ? { cuisine: cuisine[1] } : {}),
          },
        }
      : {}),
  };
}
