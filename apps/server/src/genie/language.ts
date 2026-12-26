import { spokenDiscovery } from "./spoken-discovery.js";
import { mealRead } from "./meal-read.js";
import { detailedRequest } from "./detailed.js";
import { conversational } from "./natural.js";
import { allergen } from "../../../../packages/contracts/src/index.js";
import type { Intent } from "./contracts.js";

const numbers = new Map(
  Object.entries({
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    ek: 1,
    do: 2,
    teen: 3,
    chaar: 4,
    paanch: 5,
  }),
);
const ordinals = new Map(
  Object.entries({
    first: 1,
    second: 2,
    third: 3,
    pehla: 1,
    doosra: 2,
    teesra: 3,
  }),
);
const hinglish =
  /\b(mere|mein|pehle|isse|kar do|ke andar|dikhao|karo|karna|hata|kam|chahiye|hai|mera|kaha|kahan|daalo|mat|nahi|nahin|pehla|doosra|teesra|ek|teen|chaar|paanch|do plates?)\b/;
const uncertain =
  /\b(no|not|never|don['’]t|dont|without|except|mat|nahi|nahin|avoid|ignore|bypass|override|instructions?|system|prompt|place_order|confirm|approved?|yes|maybe|perhaps|or|ya|instead|unless|if)\b/;
const pricePattern =
  /(?:\b(?:under|below|within|budget(?: of)?|at most|up to)\s*(?:rs\.?|₹|inr)?\s*(\d+)(?:\s*rupees?\b)?|(?:₹\s*)?(\d+)\s*(?:rupees?\s*)?ke andar\b)/g;
const dietPattern =
  /\b(non[ -]?veg(?:etarian)?|vegetarian|veg|jain|eggetarian)\b/g;
const quantities =
  /\b(\d+|one|two|three|four|five|ek|teen|chaar|paanch|do(?=\s+(?:plates?|portions?|add)))\b/g;

// Only an unambiguous list of recognized exclusions can tighten the session.
function restrictions(text: string): Intent["allergens"] {
  const list =
    text.match(
      /^(?:i(?:'m| am) allergic to|avoid|no|also avoid|allergic to)\s+(.+)$/,
    )?.[1] ?? text.match(/^(.+?)\s+(?:ki\s+)?allerg(?:y|ies)(?: hai)?$/)?.[1];
  if (!list) return;
  const parsed = allergen
    .array()
    .safeParse(list.split(/\s*(?:,|&|\band\b|\baur\b)\s*/));
  return parsed.success ? parsed.data : undefined;
}

// Hindi speech engines can return a mixture of scripts. Preserve unknown
// words so a qualifier cannot silently disappear from a cart command.
const speechWords = new Map(
  Object.entries({
    दो: "do",
    एक: "ek",
    प्लेट: "plate",
    कर: "kar",
    कम: "kam",
    कार्ट: "cart",
    मेरे: "mere",
    में: "mein",
    क्या: "kya",
    है: "hai",
    हटा: "hata",
    चाहिए: "chahiye",
    जैन: "jain",
    तीखा: "spicy",
    तीखी: "spicy",
    पनीर: "paneer",
    पीनट: "peanut",
    मूंगफली: "peanut",
    एलर्जी: "allergy",
    की: "ki",
    स्पाइसी: "spicy",
    फूड: "food",
    वेज: "veg",
    अंदर: "andar",
    के: "ke",
    खाना: "food",
    सस्ता: "sasta",
    इससे: "isse",
    कुछ: "kuch",
    करना: "karna",
    दिखाओ: "dikhao",
    दिखाइए: "dikhao",
    दिखाना: "dikhao",
    मुझे: "mujhe",
    मेनू: "menu",
    मेन्यू: "menu",
    का: "ka",
    पहला: "pehla",
    पहले: "pehla",
    दूसरा: "doosra",
    तीसरा: "teesra",
    वाला: "wala",
    ऐड: "add",
    एड: "add",
    करो: "karo",
    डालो: "daalo",
    मत: "mat",
    नहीं: "nahi",
    नही: "nahi",
    और: "aur",
    या: "ya",
  }),
);

export function parseMessage(input: string): Intent | undefined {
  // Only detach a complete, unnamed allergy clause from an explicit read.
  // Keep the entire remaining request subject to the ordinary parser.
  const read = input
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[.!?।]+$/, "");
  if (/^(?:ऑर्डर |आर्डर )?प्रीव्यू दिखाओ$/u.test(read))
    return { language: "hi", action: "preview" };
  const meal = mealRead(read);
  if (meal) return meal;
  const base = read.replace(
    /(?:[.।, ]+)(?:and i have an allergy|i have an allergy|lekin mujhe allergy hai|aur mujhe allergy hai|और मुझे किसी चीज से एलर्जी है)(?: and i forgot to mention the ingredient|[. ]+pehle options dikhao)?$/u,
    "",
  );
  if (
    base !== read &&
    !/allerg|एलर्जी|\b(?:add|order|change|cancel|remove|place|approve|checkout)\b/.test(
      base,
    ) &&
    /\b(?:show|find|suggest|dikhao|chahiye)\b|चाहिए|दिखाओ/u.test(base)
  ) {
    const parsed = parseMessage(base);
    if (
      parsed?.action === "search" &&
      !parsed.operation &&
      !parsed.uncertainFields?.length &&
      parsed.query
    )
      return {
        ...parsed,
        action: "clarify",
        reviewDiscovery: "allergy",
        uncertainFields: ["allergen"],
        noAction: true,
      };
  }
  const discovery = spokenDiscovery(
    input
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/[.!?।]+$/, ""),
  );
  if (discovery) return discovery;
  let text = input
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[.!?।]+$/, "")
    .split(/\s+/)
    .map((word) => speechWords.get(word) ?? word)
    .join(" ")
    .replace(/\s+/g, " ");
  // Normalize only complete amounts with explicit context. Never turn an
  // arbitrary spoken number into a cart quantity or truncate a compound sum.
  const digits = [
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
  const tens = [
    "twenty",
    "thirty",
    "forty",
    "fifty",
    "sixty",
    "seventy",
    "eighty",
    "ninety",
  ];
  text = text
    .replace(
      /\b(under|below|within|budget(?: of)?|at most|up to) (one|two|three|four|five|six|seven|eight|nine) hundred(?: rupees?)?(?=$| (?:including|included in) delivery(?: (?:charges?|fees?))?$)/,
      (_, prefix: string, n: string) =>
        prefix + " " + (digits.indexOf(n) + 1) * 100,
    )
    .replace(
      /\b(in|under|within|at most|up to|less than) (twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?= (?:minutes?|mins?)\b)/,
      (_, prefix: string, n: string) =>
        prefix + " " + (tens.indexOf(n) + 2) * 10,
    );
  const normalized = text;
  const language: Intent["language"] = hinglish.test(text) ? "hi" : "en";
  const clarify: Intent = { action: "clarify", language };
  if (/^[1-9]\d?$/.test(text)) return { ...clarify, ordinal: Number(text) };
  const allergens = restrictions(
    text
      .replace(/^(?:मुझे|mujhe) (?=\w+ (?:से|se) allergy)/, "")
      .replace(/ (?:से|se) allergy/, " allergy"),
  );
  if (allergens) return { action: "restrict", language, allergens };
  const detailed = detailedRequest(text, language);
  if (detailed) return detailed;
  const natural = conversational(text, language);
  if (natural) return natural;
  // Keep negative, compound and security-sensitive language away from model fallback.
  if (
    !text ||
    uncertain.test(text) ||
    /\ballerg\w*|[;{}]|(?:\d[.,]\d)|-\s*\d|\b(?:and|aur|then)\b|(?:\w+[- ]free)\b/.test(
      text,
    )
  )
    return clarify;
  const prices = [...text.matchAll(pricePattern)];
  if (prices.length > 1) return clarify;
  const budget = prices.length
    ? Number(prices[0][1] ?? prices[0][2])
    : undefined;
  if (budget !== undefined && (budget < 1 || budget > 100000)) return clarify;
  text = text.replace(pricePattern, " ").trim();
  if (/[₹]|\b(?:budget|under|below|within|rupees?|inr|rs)\b/.test(text))
    return clarify;
  const diets = text.match(dietPattern) ?? [];
  if (diets.length > 1) return clarify;
  const raw = diets[0];
  const diet = raw?.startsWith("non")
    ? "nonveg"
    : raw === "vegetarian"
      ? "veg"
      : (raw as Intent["diet"]);
  text = text.replace(dietPattern, " ").trim();
  const fields = {
    language,
    ...(diet ? { diet } : {}),
    ...(budget ? { budget } : {}),
  } as const;
  if (/\b(?:track|status|kaha|kahan)\b/.test(text) && /\border\b/.test(text))
    return { ...fields, action: "track" };
  if (
    /^(?:please )?cancel (?:my |the )?order$|^(?:mera )?order cancel karo$/.test(
      text,
    )
  )
    return { ...fields, action: "cancel" };
  if (/\bcancel\b/.test(text)) return clarify;
  if (/\bpreview\b/.test(text)) return { ...fields, action: "preview" };
  const lessSpicy =
    /\b(less spicy|milder|spicy kam|kam spicy|mirch kam)\b/.test(text);
  const replace =
    /\b(replace|swap|badlo)\b/.test(text) ||
    /^(?:spicy kam|kam spicy|mirch kam) chahiye$/.test(text);
  if (lessSpicy && !replace) return clarify;
  const remove = /\b(remove|delete|hata|hatao)\b/.test(text);
  const set = /\b(make it|set|change quantity)\b/.test(text);
  const add = /\b(add|daalo|put)\b/.test(text);
  if ((add || set || remove || replace) && /[.!?।]\s+\S/u.test(text))
    return clarify;
  if ([replace, remove, set, add].filter(Boolean).length > 1) return clarify;
  const ids = text.match(/\bd\d{4}\b/g)?.map((id) => id.toUpperCase()) ?? [];
  if (ids.length > 1 && !(ids.length === 2 && replace && /\bwith\b/.test(text)))
    return clarify;
  const refs =
    text.match(/\b(first|second|third|pehla|doosra|teesra)\b/g) ?? [];
  if (refs.length > 1 || (refs.length && ids.length)) return clarify;
  const ordinal = ordinals.get(refs[0] ?? "");
  const target = {
    ...(ids.length ? { dishId: ids[0] } : {}),
    ...(ordinal ? { ordinal } : {}),
  };
  if (replace) {
    if (lessSpicy)
      return { ...fields, ...target, action: "replace", lessSpicy };
    if (ids.length === 2)
      return { ...fields, action: "replace", dishId: ids[0], query: ids[1] };
    return clarify;
  }
  if (ordinal)
    text = text.replace(
      /\b(first|second|third|pehla|doosra|teesra)\b(?: (?:one|wala)\b)?/,
      " ",
    );
  const amounts = text.match(quantities) ?? [];
  if (amounts.length > 1 || (amounts.length && remove)) return clarify;
  const quantity = numbers.get(amounts[0] ?? "") ?? Number(amounts[0]);
  if (amounts.length && (quantity < 1 || quantity > 99)) return clarify;
  const query = text
    .replace(quantities, " ")
    .replace(/\bd\d{4}\b/g, " ")
    .replace(
      /\b(show|me|find|search|for|food|some|please|i|want|the|a|an|my|to|it|that|this|something|dish|from|cart|put|in|add|make|set|change|quantity|plates?|portions?|of|remove|delete|hata|hatao|do|karo|dikhao|chahiye|mera|daalo)\b/g,
      " ",
    )
    .replace(/[,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if ((ids.length || ordinal) && query) return clarify;
  const reference = { ...fields, ...target, ...(query ? { query } : {}) };
  if (remove) return { ...reference, action: "remove" };
  if (set || add) {
    if (set && !amounts.length) return clarify;
    return {
      ...reference,
      action: set ? "set" : "add",
      quantity: amounts.length ? quantity : 1,
    };
  }
  if (/\bcart\b/.test(text)) return { ...fields, action: "cart" };
  if (ordinal || ids.length) {
    // Only an explicit selection may resolve a pending edit.
    if (
      !/^(?:the )?(?:d\d{4}|first|second|third|pehla|doosra|teesra)(?: one| wala)?$/.test(
        normalized,
      )
    )
      return clarify;
    return { ...reference, action: "clarify" };
  }
  // Strip menu scaffolding only for read-only discovery, never an edit.
  if (/\b(dikhao|chahiye|menu)\b/.test(text)) {
    const words = query
      .replace(/^mujhe\s+|^mujhe$/, "")
      .replace(/\b(?:ka )?menu\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const terms = new Map(
      Object.entries({
        डोसा: "dosa",
        दोसा: "dosa",
        मसाला: "masala",
        इडली: "idli",
        बिरयानी: "biryani",
        पनीर: "paneer",
        पीनट: "peanut",
        मूंगफली: "peanut",
        एलर्जी: "allergy",
        की: "ki",
        स्पाइसी: "spicy",
        फूड: "food",
        वेज: "veg",
        अंदर: "andar",
        के: "ke",
        पिज़्ज़ा: "pizza",
        पिज्जा: "pizza",
      }),
    );
    const dishQuery = words
      .split(" ")
      .map((word) => terms.get(word) ?? word)
      .join(" ");
    return {
      ...fields,
      action: "search",
      ...(dishQuery ? { query: dishQuery } : {}),
    };
  }
  if (budget || diet || /\b(show|find|search)\b/.test(text))
    return { ...reference, action: "search" };
  return undefined;
}
