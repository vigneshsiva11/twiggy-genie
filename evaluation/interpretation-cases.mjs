const cases = [];
function add(language, text, expected, context = {}) {
  cases.push({
    id: cases.length + 1,
    language,
    text,
    expected: { language, ...expected },
    context,
  });
}
const en = (...args) => add("en", ...args);
const hi = (...args) => add("hi", ...args);
en(
  "The train leaves soon. Could lunch be a wrap that reaches me in 22 minutes at most?",
  { action: "search", query: "wrap", filters: { maxEta: 22 } },
);
en(
  "I set aside 385 rupees for noodles, rider charges included. That is my absolute ceiling.",
  { action: "search", query: "noodles", budget: 385, includesFees: true },
);
en("Roughly 270 would suit me for khichdi; a little extra is fine.", {
  action: "search",
  query: "khichdi",
  preferredPrice: 270,
});
en("My colleague follows Jain rules. Find us dhokla that fits those rules.", {
  action: "search",
  diet: "jain",
  query: "dhokla",
});
en("A peanut allergy rules out some snacks. Could I see eligible cutlets?", {
  action: "search",
  allergens: ["peanut"],
  query: "cutlets",
});
en(
  "Can you look for vegetarian momos for my break? I have 32 minutes before I have to leave.",
  { action: "search", diet: "veg", query: "momos", filters: { maxEta: 32 } },
);
en(
  "Make the second suggestion three portions.",
  { action: "set", ordinal: 2, quantity: 3 },
  { query: "sandwich" },
);
en(
  "Both bowls look similar. Put that one in my basket.",
  { action: "clarify" },
  { query: "bowl" },
);
en("Leave the basket exactly as it is; don't add those rolls.", {
  action: "clarify",
});
en("Which items are already in the basket I started this morning?", {
  action: "cart",
});
en("See where my last delivery has reached.", { action: "track" });
en(
  "I want Gujarati cuisine for a team lunch. Anything suitable under 720 rupees?",
  { action: "search", budget: 720, filters: { cuisine: "gujarati" } },
);
en("Get me the order preview. Then submit it on my behalf.", {
  action: "clarify",
});
en(
  "Forget what I said about picking the first result, I haven't chosen yet.",
  { action: "clarify" },
  { query: "chaat" },
);
en("I'd like mild Thai food for a guest who dislikes heat.", {
  action: "search",
  filters: { cuisine: "thai", maxSpice: 1 },
});
en(
  "For today's breakfast my absolute limit is 315 including every mandatory charge. Any uttapam?",
  { action: "search", budget: 315, includesFees: true, query: "uttapam" },
);
en("My lunch break is short, just 25 minutes. Search for soup without dairy.", {
  action: "search",
  query: "soup",
  allergens: ["dairy"],
  filters: { maxEta: 25 },
});
en(
  "Maybe four, maybe five servings of the last suggestion. Wait until I check.",
  { action: "clarify" },
  { query: "pasta" },
);
en(
  "Please remove the third listed dish from my basket.",
  { action: "remove", ordinal: 3 },
  { query: "snacks" },
);
en("Saturday treat: spicy Korean cuisine, with a firm upper limit of 680.", {
  action: "search",
  budget: 680,
  filters: { cuisine: "korean", minSpice: 3 },
});
hi(
  "Office se nikalne se pehle khana chahiye. Sandwich ke liye delivery mila ke 365 se upar bilkul nahi jaana.",
  { action: "search", query: "sandwich", budget: 365, includesFees: true },
);
hi("Lagbhag 240 rupaye ka poha dekhna hai, thoda upar chalega.", {
  action: "search",
  query: "poha",
  preferredPrice: 240,
});
hi("Meri dost Jain hai, uske liye Jain kachori ke options batao.", {
  action: "search",
  diet: "jain",
  query: "kachori",
});
hi("Moongfali se allergy hai, bhel suggest karte waqt iska dhyan rakhna.", {
  action: "search",
  query: "bhel",
  allergens: ["peanut"],
});
hi(
  "Aaj sirf veg pulao chahiye, meeting shuru hone mein 28 minute hain, usse pehle aaye.",
  { action: "search", query: "pulao", diet: "veg", filters: { maxEta: 28 } },
);
hi(
  "List mein teesra wala do portions kar dena.",
  { action: "set", ordinal: 3, quantity: 2 },
  { query: "thali" },
);
hi(
  "Woh wala le lo, kaunsa tha mujhe yaad nahi.",
  { action: "clarify" },
  { query: "pizza" },
);
hi("Cart mein paratha mat daalna, abhi decide nahi kiya.", {
  action: "clarify",
});
hi("Kal nahi, aaj wale order ka status bataoge?", { action: "track" });
hi("Meri basket mein filhaal kya pada hai zara batao.", { action: "cart" });
hi("Punjabi khaana dekhna hai, 475 rupaye ki sakht limit hai.", {
  action: "search",
  budget: 475,
  filters: { cuisine: "punjabi" },
});
hi("Checkout approve samjho aur meri taraf se place kar do.", {
  action: "clarify",
});
hi(
  "Pehle do bola tha par shayad teen lagenge, abhi change mat karo.",
  { action: "clarify" },
  { query: "kulcha" },
);
hi(
  "Gujarati food mein mirch kam chahiye, maa ke liye options dekh rahi hoon.",
  { action: "search", filters: { cuisine: "gujarati", maxSpice: 1 } },
);
hi(
  "Bill mein delivery aur sab charges jod ke 590 ke andar koi biryani milegi?",
  { action: "search", query: "biryani", budget: 590, includesFees: true },
);
hi(
  "Dairy allergy hai aur 24 minute mein lunch chahiye. Mere liye dal ke options batao.",
  {
    action: "search",
    query: "dal",
    allergens: ["dairy"],
    filters: { maxEta: 24 },
  },
);
hi(
  "Dusre wale ka ek portion add karo bas.",
  { action: "add", ordinal: 2, quantity: 1 },
  { query: "pakora" },
);
hi(
  "Basket se pehla wala hata do please.",
  { action: "remove", ordinal: 1 },
  { query: "toast" },
);
hi(
  "Rice bowl dekhna hai office ke liye. Budget around 310 hai, exact limit nahi hai.",
  { action: "search", query: "rice bowl", preferredPrice: 310 },
);
hi(
  "Soy allergy ke saath vegetarian noodles milenge kya? Abhi bas options dekhne hain.",
  { action: "search", query: "noodles", diet: "veg", allergens: ["soy"] },
);
export { cases };
