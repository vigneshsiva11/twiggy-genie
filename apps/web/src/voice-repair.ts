import { compoundDiscovery } from "../../../packages/contracts/src/compound-discovery";
import { mealRead } from "../../../packages/contracts/src/meal-read";

// Numbers are never aliases for food. Ask the speaker before replacing an
// unexpected number between a diet and an alternative dish.
export function missingDish(text: string) {
  // A clipped ending is only usable for a question, never direct submission.
  const normalized = reviewWording(
    text.replace(/\b(pahle|pehle) options?[.!]?$/i, "pehle options dikhao"),
  );
  const slot = /\b(veg|vegetarian) (\d{1,4}) (?:ya|or) ([a-z]+)\b/i;
  const found = slot.exec(normalized);
  if (!found) return;
  const [, diet, number, known] = found;
  const single = normalized.replace(slot, diet + " " + known);
  const read = mealRead(single);
  if (
    !read?.query ||
    read.query !== known.toLowerCase() ||
    read.alternateQuery ||
    !read.filters.maxEta ||
    !read.budget
  )
    return;
  return {
    question:
      "I heard the number " +
      number +
      " before " +
      known +
      ". Say the missing dish name, or say only " +
      known +
      ". Nothing has been added.",
    correct(answer: string) {
      const name = answer
        .toLowerCase()
        .trim()
        .replace(/[.!।]$/, "");
      if (name === "only " + read.query || name === read.query + " only")
        return single;
      if (!/^[a-z]+$/.test(name) || name === read.query) return;
      const candidate = normalized.replace(
        slot,
        diet + " " + name + " ya " + known,
      );
      const result = mealRead(candidate);
      if (
        result?.query === name &&
        result.alternateQuery === read.query &&
        candidate.length <= 600
      )
        return candidate;
    },
  };
}

// Produce a proposal only. The complete grammar must still accept it and
// the speaker must hear and approve the resulting read-only search.
export function reviewWording(text: string) {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bdelivery (charges )?ke sath\b/gi, "delivery $1ke saath")
    .replace(
      /\b(?:pahle|pehle) (?:sirf )?options? dikhao\b/gi,
      "pehle sirf options dikhao",
    )
    .replace(
      /\bhai mat karna[.!।]?$/i,
      "hai. Sirf options dikhao, cart mein kuch add mat karna.",
    );
}
export function supportedSearch(text: string) {
  if (mealRead(text) || compoundDiscovery(text)) return text;
  const proposal = reviewWording(text);
  if (proposal.length <= 600 && mealRead(proposal)) return proposal;
}

// Only complete, unambiguous discovery can skip optional readback.
// A clipped prohibition reconstructed by reviewWording always needs review.
export function directSearch(text: string) {
  if (
    !/\b(?:dikhao|suggest karo)\b/i.test(text) ||
    /\b(?:order|confirm|approval|quantity|update|remove|change|allerg\w*|peanuts?|jain|avoid|bina)\b/i.test(
      text,
    ) ||
    /\bhai mat karna[.!।]?$/i.test(text)
  )
    return;
  const proposal = supportedSearch(text);
  if (!proposal || proposal.length > 600) return;
  const read = mealRead(proposal) ?? compoundDiscovery(proposal);
  if (
    read?.noAction &&
    read.query &&
    read.includesFees &&
    read.filters.maxEta &&
    read.budget
  )
    return proposal;
}

// Recognition can split the diet into unrelated sounds. Never infer diet
// from them. Require the speaker to supply it, then review the full draft.
export function voiceRepair(text: string) {
  const dish = missingDish(text);
  if (dish) return dish;
  const unclear = /\b(?:vajah dariyan|vegitarian)(?= options? )/i;
  if (!unclear.test(text)) return;
  const proposal = text.replace(unclear, "vegetarian");
  const read = compoundDiscovery(proposal);
  if (
    !read ||
    !("diet" in read) ||
    read.diet !== "veg" ||
    !read.noAction ||
    proposal.length > 600
  )
    return;
  return {
    question:
      "I couldn't verify the diet. Say vegetarian if that is correct, or discard to start again. Nothing sent.",
    correct(answer: string) {
      if (/^(?:vegetarian|veg)[.!]?$/i.test(answer.trim())) return proposal;
    },
  };
}
