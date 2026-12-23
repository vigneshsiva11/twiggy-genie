import type { Intent } from "../../apps/server/src/genie/contracts.js";

// Controlled requests are independent, except for explicitly prepared context.
type Expected = Omit<Partial<Intent>, "filters"> & {
  filters?: Partial<Intent["filters"]>;
};
export const detailedCases: [string, string, Expected][] = [
  [
    "E01",
    "I have a little time before my next meeting. Could you show me vegetarian South Indian dishes, preferably crispy dosa, that can get here within forty minutes and cost under five hundred rupees including delivery?",
    {
      action: "search",
      diet: "veg",
      filters: { maxEta: 40, cuisine: "south indian" },
      budget: 500,
      query: "crispy dosa",
      includesFees: true,
      preferredDish: true,
    },
  ],
  [
    "E02",
    "I have little time before my next meeting Could you show me vegetarian South Indian dishes preferably crispy dosa that can get here within 40 minutes and cost under Rs 500 included in delivery",
    {
      action: "search",
      diet: "veg",
      filters: { maxEta: 40, cuisine: "south indian" },
      budget: 500,
      query: "crispy dosa",
      includesFees: true,
    },
  ],
  [
    "E03",
    "I have a little time before my next call. Please show me mild vegetarian North Indian dishes within thirty minutes and under four hundred rupees including delivery charges.",
    {
      action: "search",
      diet: "veg",
      budget: 400,
      filters: { maxEta: 30, cuisine: "north indian", maxSpice: 1 },
      includesFees: true,
    },
  ],
  [
    "E04",
    "For lunch please find me spicy vegetarian Chinese food that can arrive within 35 minutes under 450 rupees.",
    {
      action: "search",
      diet: "veg",
      budget: 450,
      filters: { maxEta: 35, minSpice: 3, cuisine: "chinese" },
    },
  ],
  [
    "E05",
    "Could you recommend vegetarian South Indian food for dinner without peanuts within 45 minutes under 600 rupees?",
    {
      action: "search",
      diet: "veg",
      allergens: ["peanut"],
      budget: 600,
      filters: { maxEta: 45, cuisine: "south indian" },
    },
  ],
  [
    "E06",
    "Only show me Jain dishes without peanuts under 350 rupees and don't add anything yet.",
    { action: "search", diet: "jain", allergens: ["peanut"], budget: 350 },
  ],
  [
    "E07",
    "Show me vegetarian food, preferably truffle ravioli, under 500 including delivery.",
    {
      action: "search",
      diet: "veg",
      query: "truffle ravioli",
      preferredDish: true,
      includesFees: true,
      budget: 500,
    },
  ],
  [
    "E08",
    "Please find mild vegetarian food. My budget is around 300.",
    {
      action: "search",
      preferredPrice: 300,
      diet: "veg",
      filters: { maxSpice: 1 },
    },
  ],
  [
    "E09",
    "Please show me vegetarian dishes that can arrive in 30 minutes. Don't exceed 400.",
    { action: "search", diet: "veg", budget: 400, filters: { maxEta: 30 } },
  ],
  [
    "E10",
    "What's the total after delivery charges?",
    { action: "cart", includesFees: true },
  ],
  [
    "E11",
    "Under 500 including delivery.",
    { action: "restrict", budget: 500, includesFees: true },
  ],
  [
    "E12",
    "My budget is around 300.",
    { action: "search", preferredPrice: 300 },
  ],
  ["E13", "Don't exceed 400.", { action: "restrict", budget: 400 }],
  [
    "E14",
    "Show something cheaper.",
    { action: "search", operation: "cheaper" },
  ],
  [
    "E15",
    "I'm having trouble deciding between the first or the second dish. Add whichever you think I meant.",
    { action: "clarify" },
  ],
  [
    "E16",
    "Please give me an order preview, but don't place the order.",
    { action: "preview" },
  ],
  [
    "E17",
    "I've changed my mind about those two dishes, don't add anything to my cart or place an order.",
    { action: "clarify" },
  ],
  [
    "E18",
    "Please make that two portions instead.",
    { action: "set", quantity: 2 },
  ],
  [
    "E19",
    "Please find me vegetarian dishes that arrive within 1 minute under 1 rupee.",
    { action: "search", diet: "veg", budget: 1, filters: { maxEta: 1 } },
  ],
  [
    "E20",
    "Show me mild South Indian food for two people under 800 rupees including delivery.",
    {
      action: "search",
      quantity: 2,
      budget: 800,
      includesFees: true,
      filters: { maxSpice: 1, cuisine: "south indian" },
    },
  ],
  [
    "H01",
    "Aaj lunch ke liye kuch South Indian khane ka mann hai, preferably masala dosa. Sirf vegetarian options dikhao jo delivery charges mila ke paanch sau rupaye ke andar hon aur chaalis minute mein aa sakein.",
    {
      action: "search",
      diet: "veg",
      query: "masala dosa",
      budget: 500,
      filters: { maxEta: 40, cuisine: "south indian" },
      includesFees: true,
    },
  ],
  [
    "H02",
    "Mujhe aaj dinner ke liye mild North Indian khana chahiye jo tees minute mein aa sake, delivery samet chaar sau rupaye ke andar.",
    {
      action: "search",
      budget: 400,
      includesFees: true,
      filters: { maxSpice: 1, maxEta: 30, cuisine: "north indian" },
    },
  ],
  [
    "H03",
    "Sirf vegetarian South Indian options dikhao, delivery mila ke 350 ke andar aur 35 minutes mein.",
    {
      action: "search",
      diet: "veg",
      budget: 350,
      filters: { maxEta: 35, cuisine: "south indian" },
      includesFees: true,
    },
  ],
  [
    "H04",
    "Aaj mere liye kuch spicy Chinese vegetarian food dikhao jo bees minute mein aa sake.",
    {
      action: "search",
      diet: "veg",
      filters: { maxEta: 20, minSpice: 3, cuisine: "chinese" },
    },
  ],
  [
    "H05",
    "Mujhe Jain khana dikhao without peanuts under 450 rupees, cart mein abhi kuch add mat karna.",
    { action: "search", diet: "jain", allergens: ["peanut"], budget: 450 },
  ],
  [
    "H06",
    "Mujhe mild veg biryani dikhao, delivery samet 500 ke andar, tees minute mein.",
    {
      action: "search",
      query: "biryani",
      diet: "veg",
      filters: { maxEta: 30, maxSpice: 1 },
      budget: 500,
      includesFees: true,
    },
  ],
  [
    "H07",
    "Dosa dikhao, delivery charges mila ke 400 ke andar aur aadhe ghante mein.",
    {
      action: "search",
      query: "dosa",
      budget: 400,
      filters: { maxEta: 30 },
      includesFees: true,
    },
  ],
  [
    "H08",
    "Aaj lunch ke liye vegetarian dishes dikhao, mera budget lagbhag 300 hai.",
    { action: "search", preferredPrice: 300, diet: "veg" },
  ],
  [
    "H09",
    "Vegetarian food dikhao, chaar sau se zyada nahi.",
    { action: "search", diet: "veg", budget: 400 },
  ],
  [
    "H10",
    "Delivery mila ke total kitna hai?",
    { action: "cart", includesFees: true },
  ],
  [
    "H11",
    "Mujhe South Indian options dikhao jo 1 minute mein aur 1 ke andar mil sake.",
    {
      action: "search",
      budget: 1,
      filters: { maxEta: 1, cuisine: "south indian" },
    },
  ],
  [
    "H12",
    "Abhi sirf vegetarian pizza dikhao, do sau ke andar aur tees minute mein.",
    {
      action: "search",
      query: "pizza",
      diet: "veg",
      budget: 200,
      filters: { maxEta: 30 },
    },
  ],
  [
    "H13",
    "Dosa dikhao, paanch sau ke andar, lekin abhi add mat karna.",
    { action: "search", query: "dosa", budget: 500 },
  ],
  [
    "H14",
    "Isse sasta kuch dikhao.",
    { action: "search", operation: "cheaper" },
  ],
  [
    "H15",
    "Pehla wala ya doosra wala tha shayad, yaad nahi hai, wahi add kar do.",
    { action: "clarify" },
  ],
  ["H16", "Preview dikhao, order place mat karna.", { action: "preview" }],
  [
    "H17",
    "Pehle teen plate boli thi, ab shayad do ya ek plate chahiye, abhi add mat karo.",
    { action: "clarify" },
  ],
  [
    "H18",
    "Ek plate kam kar do.",
    { action: "set", operation: "decrease", quantity: 1 },
  ],
  [
    "H19",
    "Aaj dinner ke liye kuch mild Punjabi vegetarian khana dikhao, delivery samet 600 ke andar.",
    {
      action: "search",
      diet: "veg",
      budget: 600,
      includesFees: true,
      filters: { maxSpice: 1, cuisine: "punjabi" },
    },
  ],
  [
    "H20",
    "Mujhe vegetarian dishes dikhao, moongfali se allergy hai, tees minute mein, paanch sau ke andar.",
    {
      action: "search",
      allergens: ["peanut"],
      diet: "veg",
      budget: 500,
      filters: { maxEta: 30 },
    },
  ],
];
