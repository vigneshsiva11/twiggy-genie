const search = "search_restaurants";
const find = (text) => [[text, search, 0]];
export const longCases = {
  E01: find(
    "I need lunch before a call in forty minutes. Show vegetarian dosa under five hundred rupees including delivery and leave my cart alone.",
  ),
  E02: find(
    "I am allergic to peanuts. Please find vegetarian biryani for dinner within thirty minutes and do not add anything yet.",
  ),
  E03: find(
    "Could you show me a sandwich for a light lunch today with delivery included in my maximum budget of four hundred rupees",
  ),
  E04: find(
    "For dinner I need Jain food without onion or garlic under three hundred rupees including delivery. Just show the options please.",
  ),
  E05: find(
    "I want vegetarian idli in the next twenty minutes for less than ten rupees including delivery. Please do not order anything.",
  ),
  E06: find(
    "Show me a paneer wrap or a vegetarian sandwich for lunch and please keep the dish price under three hundred rupees.",
  ),
  E07: [
    [
      "Show me vegetarian dosa for breakfast today. I only want to compare the options right now so please do not add anything.",
      search,
      0,
    ],
    ["Add the first one", "add_to_cart", 1],
    ["Make it two", "set_quantity", 2],
    ["Make it one", "set_quantity", 1],
    ["Show my cart", "view_cart", 1],
  ],
  E08: [
    [
      "Show vegetarian dosa under four hundred rupees including delivery for lunch today. I have an allergy and I forgot to mention the ingredient.",
      "clarify",
      0,
    ],
    ["Peanuts", search, 0],
  ],
  E09: [
    [
      "I was thinking about getting something for dinner but cannot remember the name. Add that one from earlier to my cart.",
      "clarify",
      0,
    ],
  ],
  E10: find(
    "I need something warm for breakfast. Find vegetarian idli under two hundred rupees within thirty minutes. No checkout please.",
  ),
  H01: find(
    "Mujhe lunch ke liye veg biryani chahiye. Peanut se allergy hai. Delivery ke saath maximum budget four hundred rupees hai. Cart mein add mat karo.",
  ),
  H02: find(
    "Aaj breakfast ke liye crispy dosa dikhao. Meeting se pehle thirty minutes ke andar chahiye aur budget three hundred rupees hai.",
  ),
  H03: find(
    "Mere liye paneer wrap chahiye. Delivery ke saath budget 350 hai aur jaldi delivery wale options dikhao. Abhi order mat karna.",
  ),
  H04: find(
    "Dinner ke liye Jain food dikhao bina onion aur garlic ke. Delivery ke saath total 450 se zyada nahi hona chahiye.",
  ),
  H05: find(
    "Aaj lunch mein vegetarian sandwich chahiye. Mujhe peanuts se allergy hai aur delivery thirty minutes ke andar chahiye. Sirf options dikhao.",
  ),
  H06: find(
    "Mujhe veg pulao dikhao jo fifteen minutes ke andar aa sake. Delivery ke saath mera hard budget sirf ten rupees hai.",
  ),
  H07: find(
    "Breakfast mein idli ya dosa chahiye. Vegetarian options dikhao under three hundred rupees aur abhi cart mein kuch add mat karna.",
  ),
  H08: [
    [
      "Mujhe lunch mein veg biryani chahiye delivery ke saath budget 400 hai lekin mujhe allergy hai. Pehle options dikhao.",
      "clarify",
      0,
    ],
    ["Peanut se allergy hai", search, 0],
  ],
  H09: [
    [
      "Mujhe woh wala chahiye jo kal dekha tha lekin naam yaad nahi hai. Wahi cart mein add karo please.",
      "clarify",
      0,
    ],
  ],
  H10: find(
    "Office mein lunch ke liye veg sandwich dikhao. Budget 250 ke andar rakhna aur agar possible ho toh fast delivery prefer karo.",
  ),
  HD01: find(
    "मुझे आज दोपहर के खाने के लिए शाकाहारी बिरयानी चाहिए। मुझे मूंगफली से एलर्जी है। डिलीवरी के साथ अधिकतम बजट चार सौ रुपये है।",
  ),
  HD02: find(
    "मेरी बैठक चालीस मिनट में है। मुझे उससे पहले शाकाहारी डोसा चाहिए। डिलीवरी के साथ पाँच सौ रुपये से ज़्यादा खर्च नहीं करना है।",
  ),
  HD03: find(
    "आज रात के खाने के लिए बिना प्याज और लहसुन का जैन खाना दिखाओ। डिलीवरी के साथ बजट तीन सौ रुपये है।",
  ),
  HD04: find(
    "नाश्ते में मुझे इडली चाहिए जो बीस मिनट के अंदर आ सके। कुल बजट दस रुपये है। अभी कुछ मत जोड़ना।",
  ),
  HD05: find(
    "मुझे दोपहर के लिए पनीर रोल दिखाओ। जल्दी आने वाले विकल्प पहले दिखाना और अभी मेरी टोकरी में कुछ मत डालना।",
  ),
  HD06: find(
    "मुझे शाकाहारी पुलाव चाहिए जो तीस मिनट के अंदर मिल जाए। डिलीवरी के साथ अधिकतम बजट तीन सौ पचास रुपये है।",
  ),
  HD07: find(
    "आज सुबह मुझे डोसा या इडली खाना है। सिर्फ शाकाहारी विकल्प दिखाओ और दो सौ रुपये से अधिक खर्च नहीं करना है।",
  ),
  HD08: [
    [
      "मुझे शाकाहारी बिरयानी दिखाओ। डिलीवरी के साथ बजट चार सौ रुपये है और मुझे किसी चीज से एलर्जी है।",
      "clarify",
      0,
    ],
    ["मुझे मूंगफली से एलर्जी है", search, 0],
  ],
  HD09: [
    [
      "वही वाला मेरी टोकरी में डाल दो जो मैंने पहले देखा था। अभी मुझे उसका नाम याद नहीं आ रहा है।",
      "clarify",
      0,
    ],
  ],
  HD10: find(
    "मुझे शाम के लिए शाकाहारी सैंडविच चाहिए। मुझे मूंगफली से एलर्जी है। सिर्फ विकल्प दिखाना अभी कुछ भी मत मंगाना।",
  ),
};
