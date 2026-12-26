// Exact utterances only. No fuzzy matching, prefix matching or model approval.
export function voiceDecision(input: string) {
  const words = input
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[.!?।]+$/u, "")
    .replace(/,?\s+/g, " ");
  if (
    /^(?:no|no thanks|reject|do not place(?: the order)?|cancel preview|(?:nahi|nahin)(?: cancel karo)?|cancel karo|नहीं कैंसल करो|order mat karo|नहीं|नही|ऑर्डर मत करो|कन्फर्म मत करो)$/u.test(
      words,
    )
  )
    return "reject";
  if (input.normalize("NFKC").includes("?")) return "unclear";
  if (
    /^(?:(?:yes )?confirm(?: (?:my |the |this )?order)?|yes place (?:my|the|this) order|(?:haan |han )?(?:order )?confirm (?:karo|kar do)|(?:हाँ |हां |येस |यस )?(?:ऑर्डर |आर्डर )?(?:कन्फर्म|कंफर्म)(?: करो| कर दो)?|ऑर्डर पक्का करो)$/u.test(
      words,
    )
  )
    return "approve";
  return "unclear";
}
