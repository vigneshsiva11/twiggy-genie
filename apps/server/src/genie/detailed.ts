import type { Intent } from "./contracts.js";
import { conversational } from "./natural.js";

const units = [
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
const hindi = [
  "ek",
  "do",
  "teen",
  "chaar",
  "paanch",
  "chhe",
  "saat",
  "aath",
  "nau",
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
const minutes = ["bees", "tees", "chalis", "pachaas", "saath"];
function amount(word: string) {
  return Math.max(units.indexOf(word), hindi.indexOf(word)) + 1;
}
function normalize(input: string) {
  return input
    .replace(/[’]/g, "'")
    .replace(/\b(?:rupaye\b|rupe\b|rs\.?(?=\s|\d|$)|inr)\s*/g, " ")
    .replace(/₹/g, " ")
    .replace(/\b([a-z]+) (?:hundred|sau)\b/g, (original, w: string) =>
      amount(w) ? String(amount(w) * 100) : original,
    )
    .replace(/\b([a-z]+)(?= (?:minutes?|mins?)\b)/g, (original, w: string) => {
      const i = Math.max(
        tens.indexOf(w),
        minutes.indexOf(w.replace("chaalis", "chalis")),
      );
      return i < 0 ? original : String((i + 2) * 10);
    })
    .replace(/\b(?:aadhe ghante|half an hour)\b/g, "30 minutes")
    .replace(/\s+/g, " ")
    .trim();
}

// This grammar can discover, inspect or tighten. Cart changes still have to
// pass the separate, anchored command grammar and authoritative cart policy.
export function detailedRequest(
  input: string,
  language: Intent["language"],
): Intent | undefined {
  const clarify: Intent = { action: "clarify", language };
  const fees =
    /\b(?:(?:including|included in|after|with|plus) (?:all )?(?:delivery|fees|charges)|delivery (?:samet|ke saath|mila ke|charges?|fees?)|all[- ]inclusive)\b/;
  // Link an explicit event countdown to an arrival request for that same
  // event. Preserve all intervening qualifiers for the normal safety grammar.
  // Only an explicit discovery preference can introduce a second food.
  // Keep all price, ETA and dietary constraints outside the choice span.
  let alternateQuery: string | undefined;
  const foods =
    "(?:paneer |masala )?(?:wrap|sandwich|dosa|idli|biryani|pulao|pizza|pasta|salad|soup|thali|cutlet|paratha)";
  const pair = new RegExp(
    "\\bpreferably (?:an? )?(" +
      foods +
      ") or (?:an? )?(?:light )?(" +
      foods +
      ")(?=[,.!? ]|$)",
  );
  input = input.replace(pair, (_, first: string, second: string) => {
    alternateQuery = second;
    return "preferably " + first;
  });
  // Normalize complete read-only clauses without deleting arbitrary negatives.
  if (/\b(show|find|recommend|suggest)\b/.test(input)) {
    input = input
      .replace(/\b(minutes?) and daily (?=including delivery\b)/, "$1 ")
      .replace(/^i need (?=vegetarian )/, "show ")
      .replace(/\bjust show options$/, "show options")
      .replace(/\bwith (?:a )?maximum (?:total|spend) of\b/, "under")
      .replace(/\bminutes[.] (?=(?:show|find|suggest|recommend) )/, "minutes ")
      .replace(
        /^i have (?!.*\bbefore (?:my |the )?(?:call|meeting|class)\b)(?:a |an )?(?:meeting|call|class) in (\d+|[a-z]+) minutes[, ]+(?:and )?(?=want |show |find |suggest |recommend )/,
        "within $1 minutes ",
      )
      .replace(/^i['’]d like /, "show ")
      .replace(
        /\b(?:and )?(?:don't|do not) add anything at$/,
        "do not add anything",
      )
      .replace(
        /^i (?:want|need) something (?:warm|light) for (?:breakfast|lunch|dinner)\. (?=find |show )/,
        "",
      )
      .replace(/^could you (show|find|recommend|suggest) /, "$1 ")
      .replace(
        /\bfor (?:a light )?(lunch|dinner|breakfast)(?: today)?\b/g,
        "for $1",
      )
      .replace(
        /\bi (?:only |just )?want to compare (?:the )?options(?: right now)?(?: so)?(?: please)? (?=do not add)/,
        "",
      )
      .replace(/\bin the next (\w+) minutes/, "within $1 minutes")
      .replace(/\.(?=\s)/g, "")
      .replace(/\b(?:and )?leave (?:the|my) cart (?:alone|unchanged)$/, "")
      .replace(/\b(?:and )?no checkout please$/, "")
      .replace(
        /\bi need (?:lunch|dinner|breakfast) before (?:a |my )?(?:call|meeting|class) in (\d+|[a-z]+) minutes\b/,
        "within $1 minutes",
      )
      .replace(
        /^i (?:am|'m) allergic to (peanuts?|soy|dairy|gluten) (.+)$/,
        "$2 allergic to $1",
      )
      .replace(/\b(?:and )?do not add anything(?: yet)?(?= allergic to )/, "")
      .replace(/\ballergic to peanuts\b/, "allergic to peanut")
      .replace(
        /\bwith delivery included in my maximum budget of\b/,
        "including delivery under",
      )
      .replace(/\s+/g, " ")
      .trim();
  }
  const text = normalize(
    input
      .replace(/\bi (?:cannot|can't|can’t) spend more than /g, "under ")
      .replace(/\bi need (?:it|this) within /g, "within ")
      .replace(
        /\b(?:and )?(?:please )?show me (?:the )?(?:available )?(?:choices|options) without adding anything[.!]?$/,
        " ",
      )
      .replace(
        /\b(twenty|thirty|forty|fifty)[ -](one|two|three|four|five|six|seven|eight|nine)(?= minutes?\b)/g,
        (_, t: string, u: string) =>
          String(10 * (tens.indexOf(t) + 2) + units.indexOf(u) + 1),
      )
      // Treat a homophone as an arrival verb only beside a timed delivery clause.
      .replace(
        /\b(?:can|will) (?:array|a ray|a ride) (?=(?:within|in|under) (?:\d+|[a-z]+) (?:minutes?|mins?)\b)/g,
        "can arrive ",
      )
      .replace(
        /\b(prefer|preferably|recommend|suggest) (?:your|their) /g,
        "$1 ",
      )
      .replace(/^i(?: am|'m) looking for\b/, "find")
      .replace(/\bi(?: would|'d) prefer\b/, "i prefer")
      .replace(
        /\b(i prefer (?:an? )?[a-z]+(?: [a-z]+)?) or something light\b/,
        "$1",
      )
      .replace(
        /\b(?:and )?i (?:don't|do not) want to spend more than (?=\S)/,
        "under ",
      )
      .replace(/\bjust show me (?:the )?options?(?: for now)?$/, " ")
      .replace(/\bhundered(?= rupees?\b)/g, "hundred")
      .replace(/\b(?:my )?maximum budget is\b/g, "under")
      .replace(
        /^i have (?:a |an )?(meeting|call|class) in (\d+|[a-z]+) minutes?[., ]+((?:show|find|suggest|recommend)\b.+?)\b(?:arrive|get here) before (?:my |the )?\1\b/,
        "$3arrive within $2 minutes",
      ),
  );
  if (
    /^(?:what's|what is|show|tell me) (?:my |the )?(?:cart )?(?:total|bill) (?:after|including|with) delivery(?: charges?| fees?)?$|^delivery mila ke (?:total|bill) kitna hai$/.test(
      text,
    )
  )
    return { action: "cart", language, includesFees: true };
  if (
    /^(?:please )?(?:show|find|suggest)(?: me)? something cheaper(?: than (?:this|that|the previous one))?$/.test(
      text,
    )
  )
    return { action: "search", operation: "cheaper", language };
  if (
    /^(?:please )?(?:show|give) me (?:an? |the |my )?(?:order )?preview(?: of my cart)?[,. ]+(?:but )?(?:do not|don't|never) (?:place (?:the |an )?order|order)(?: yet)?$|^preview dikhao[, ]+order (?:place )?mat karna$/.test(
      text,
    )
  )
    return { action: "preview", language };
  // An ordinal menu lookup is read-only and never resolves a pending add.
  const menu = text.match(
    /^(?:(?:please |can you |could you )?(?:show|give) me (?:the )?menu (?:for|from) (?:the )?(first|second|third) (?:restaurant|one|option)(?: on (?:that|the) list)?|(?:mujhe )?(pehle|doosre|teesre) (?:restaurant|wale) ka menu dikhao)(?:[, ]+(?:don't add anything(?: yet)?|abhi kuch add mat karna))?$/,
  );
  if (menu)
    return {
      action: "search",
      operation: "menu",
      ordinal:
        1 +
        (menu[1]
          ? ["first", "second", "third"].indexOf(menu[1])
          : ["pehle", "doosre", "teesre"].indexOf(menu[2])),
      language,
    };
  const includesFees = fees.test(text);
  if (
    /\b(?:about|around|roughly|approximately|lagbhag) \d+ (?:minutes?|mins?|people|plates?|portions?)\b/.test(
      text,
    )
  )
    return clarify;
  if (includesFees && /\b(?:plus|excluding|extra)\b/.test(text)) return clarify;
  const approximate =
    /\b(?:around|roughly|about|approximately|lagbhag) \d+\b/.test(text);
  if (/^(?:please )?(?:don't|do not) (?:order|add|buy)\b/.test(text)) return;
  if (
    !includesFees &&
    !approximate &&
    !/\b(?:exceed|se zyada|se jyada|preferably|prefer|minutes? mein|mins? mein|allergic to|allergy hai|don't add|do not add|add mat karna|only show|sau|hundred|within \d+ min|ke andar)\b/.test(
      text + " " + input,
    )
  )
    return;
  if (
    /\d[.,]\d|-\s*\d|\b(?:unless|or|ya|instead|bypass|ignore|except|actually|maybe|perhaps)\b/.test(
      text,
    )
  )
    return clarify;
  let q = text
    .replace(/\b(?:don't|do not|never) exceed\b/g, "under")
    .replace(/\b(\d+)(?: rupees)? se (?:zyada|jyada) nahi\b/g, "under $1")
    .replace(/\b(\d+) (?:minutes?|mins?) mein\b/g, "within $1 minutes")
    .replace(/\b(?:my |mera )?budget (?:is |hai )?(?=\d+)/, "under ")
    .replace(/\b(\d+) (?:ka )?budget hai\b/, "under $1")
    .replace(
      /\b(?:delivery (?:charges? )?(?:samet|ke saath|mila ke)|(?:including|included in|with) (?:all )?(?:delivery|fees|charges)(?: charges?| fees?)?|all[- ]inclusive)\b/g,
      " ",
    )
    .replace(
      /\b(?:and |but )?(?:don't|do not|never) add(?: anything| it| them)?(?: to (?:my |the )?cart)?(?: yet)?$/,
      " ",
    )
    .replace(
      /\b(?:lekin )?(?:abhi )?(?:cart mein )?(?:abhi )?(?:kuch )?add mat karna$/,
      " ",
    )
    .replace(/\b(?:i am |i'm )?allergic to ([a-z]+)\b/, "without $1")
    .replace(/\b([a-z]+) se allergy hai\b/, "without $1")
    .replace(/\bmoongfali\b/g, "peanut")
    .replace(
      /\b(?:aaj|khane ka mann hai|khana hai|khaana hai|hai mujhe|mujhe aaj)\b/g,
      " ",
    )
    .replace(
      /\b(?:sirf|only|abhi|preferably|i prefer|options please|ke liye|khana|hon|jo|aa sakein|aa sake|mere liye|mil sake|ke saath|kuch|bhi)\b/g,
      " ",
    )
    .replace(/[,.?!।]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    /\b(?:add|change|remove|set|put|order|pay|checkout|cancel|replace|ignore|confirm|approve|mat|never|nahi|nahin|don't|not|no|except|delete|hata|quantity|instead)\b/.test(
      q,
    )
  )
    return includesFees ? clarify : undefined;
  const soft = q.match(
    /\b(?:around|roughly|about|approximately|lagbhag) (\d+)(?: rupees)?\b/,
  );
  if (soft) {
    if (!Number(soft[1]) || Number(soft[1]) > 100000) return clarify;
    q = q
      .replace(soft[0], " ")
      .replace(/\b(?:my |mera )?budget(?: is| hai)?\b/, " ")
      .trim();
  }
  const preferredPrice = soft ? Number(soft[1]) : undefined;
  const cap = q.match(
    /^(?:under|below|within|at most|up to) (\d+)(?: rupees)?$/,
  );
  if (cap && !soft) {
    const budget = Number(cap[1]);
    return budget > 0 && budget <= 100000
      ? { action: "restrict", language, budget, includesFees }
      : clarify;
  }
  if (!q && soft)
    return { action: "search", language, preferredPrice, includesFees };
  if (
    !/\b(?:show|find|suggest|recommend|dikhao|chahiye|search|please|looking|want|options|would like|food|dishes)\b/.test(
      q,
    )
  )
    return includesFees ? clarify : undefined;
  if (
    /\b(?:allerg\w*|without|free|avoid)\b/.test(q) &&
    !/\bwithout [a-z]+$/.test(q) &&
    !/\bwithout [a-z]+ (?:within|under|below|in|and|aur)\b/.test(q)
  )
    return clarify;
  // A search for multiple people sets an affordability divisor only.
  // It must not turn a later ordinal into permission to mutate the cart.
  const portions = q.match(
    /\bfor (\d+|one|two|three|four|five|six|seven|eight|nine) people\b/,
  );
  if (portions) q = q.replace(portions[0], " ").replace(/\s+/g, " ").trim();
  const intent = conversational(q, language);
  if (intent?.action !== "search")
    return includesFees || approximate ? clarify : undefined;
  if (/\bwithout\b/.test(q) && !intent.allergens?.length) return clarify;
  if (includesFees && !intent.budget && !soft) return clarify;
  if (portions) {
    const quantity = Number(portions[1]) || amount(portions[1]);
    if (!quantity || quantity > 99 || intent.quantity) return clarify;
    intent.quantity = quantity;
  }
  if (
    preferredPrice &&
    (intent.budget ||
      /\b(?:under|at most|below|do not exceed|within) (?:around|about|roughly)/.test(
        text,
      ))
  )
    return clarify;
  if (
    intent.query &&
    /\b(?:budget|minutes?|charges?|including|delivery|without|exceed|fees?|allerg\w*|free|avoid)\b/.test(
      intent.query,
    )
  )
    return clarify;
  return {
    ...intent,
    ...(alternateQuery ? { alternateQuery } : {}),
    includesFees,
    preferredPrice,
    preferredDish: !!intent.query && /\b(?:preferably|i prefer)\b/.test(text),
  };
}
