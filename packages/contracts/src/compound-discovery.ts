import { mealRead } from "./meal-read.js";

// Project speech acts separately: a future request to edit quantity isn't
// evidence for today's quantity. Never drop unknown words in that scope:
// they could change the diet, limit, allergen or action.
const hypotheticalWords = new Set(
  "agar jab baad bad later mein main mai me men phir kabhi quantity ek do teen one two three karne karna ko ki bolun bolu kahun kahu boloon to toh tab cart kat update change kar dena karna please aur".split(
    " ",
  ),
);
function futureEdit(words: string[]) {
  const has = (...choices: string[]) => words.some((w) => choices.includes(w));
  const subject = words.indexOf("quantity");
  const verb = words.findIndex((w) =>
    ["bolun", "bolu", "kahun", "kahu", "boloon"].includes(w),
  );
  const edit = words.findIndex((w) => ["update", "change"].includes(w));
  return (
    words.every((w) => hypotheticalWords.has(w) || /^[1-9]$/.test(w)) &&
    has("baad", "bad", "later", "jab", "kabhi") &&
    subject > 0 &&
    verb > subject &&
    edit > verb &&
    words.slice(verb + 1, edit).some((w) => ["to", "toh", "tab"].includes(w)) &&
    words.slice(verb + 1, edit).some((w) => ["cart", "kat"].includes(w))
  );
}

export function compoundDiscovery(text: string) {
  const words = text
    .normalize("NFKC")
    .toLowerCase()
    .split(/[\s,;.!?।]+/u)
    .filter(Boolean);
  const scopes: string[][] = [[]];
  for (const word of words) {
    if (["agar", "jab", "lekin"].includes(word)) scopes.push([]);
    scopes[scopes.length - 1].push(word);
  }
  const present: string[] = [];
  let deferred = false;
  for (const scope of scopes) {
    if (["agar", "jab"].includes(scope[0]) && scope.includes("quantity")) {
      if (deferred || !futureEdit(scope)) return;
      deferred = true;
    } else present.push(...scope);
  }
  // Recognizer aliases are only interpreted inside an explicit discovery.
  // Keep the complete remaining request for independent field extraction
  // and full residue validation, including any newly mentioned exclusion.
  if (
    !present.includes("dikhao") ||
    (!present.includes("option") && !present.includes("options"))
  )
    return;
  const projected = projectDiscovery(present);
  const read = mealRead(projected.join(" "));
  if (!read?.query || !read.filters.maxEta || !read.budget || !read.noAction)
    return;
  return read;
}

// Tolerate transcription noise only in two non-authorizing roles.
// A recommendation verb is redundant when the user also asks to see options.
// An object inside a prohibition can never supply an affirmative action.
// No approximate matching of food, allergens, diet, quantities or money.
function projectDiscovery(words: string[]) {
  const result: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const prior = result.at(-1);
    if (
      (prior === "option" || prior === "options") &&
      words[i + 1] === "karo" &&
      word.length === 7 &&
      [...word].filter((c, j) => c !== "suggest"[j]).length <= 1
    ) {
      i++;
      continue;
    }
    if (word === "se" && words[i + 1] === "just" && words[i + 2] === "karo") {
      result.push("suggest", "karo");
      i += 2;
      continue;
    }
    if (
      ["meri", "mere"].includes(word) &&
      ["permission", "approval"].includes(words[i + 1]) &&
      words[i + 2] === "ke" &&
      words[i + 3] === "bina"
    ) {
      const tail = words.slice(i + 4);
      // The permission clause must end in an explicit prohibition. Fold
      // word boundaries only inside its object, never in the request itself.
      if (tail.at(-2) === "mat" && tail.at(-1) === "karna") {
        const object = tail
          .slice(0, tail.at(-3) === "bilkul" ? -3 : -2)
          .join("");
        if (
          ["orderplace", "waterplace", "orderconfirm", "checkout"].includes(
            object,
          )
        ) {
          result.push("order", "place", "mat", "karna");
          break;
        }
      }
    }
    if (word === "pahle") result.push("pehle");
    else if (word === "sath" && prior === "ke") result.push("saath");
    else if (word === "achcha") result.push("achha");
    else result.push(word);
  }
  return result;
}
