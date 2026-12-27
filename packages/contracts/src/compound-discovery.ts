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
  const projected = present
    .map((word, i) => {
      if (word === "pahle") return "pehle";
      if (word === "sath" && present[i - 1] === "ke") return "saath";
      if (word === "achcha") return "achha";
      if (
        word === "se" &&
        present[i + 1] === "just" &&
        present[i + 2] === "karo"
      )
        return "";
      if (
        word === "just" &&
        present[i - 1] === "se" &&
        present[i + 1] === "karo"
      )
        return "suggest";
      return word;
    })
    .filter(Boolean);
  const read = mealRead(projected.join(" "));
  if (!read?.query || !read.filters.maxEta || !read.budget || !read.noAction)
    return;
  return read;
}
