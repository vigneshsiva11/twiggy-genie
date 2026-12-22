// Each step declares expected utterance, operation and resulting cart quantity.
// References are evaluated in a fresh account for each case.
const find = "search_restaurants",
  add = "add_to_cart",
  set = "set_quantity";
const menu = ["Show dosa", find, 0],
  choose = ["Add the first one", add, 1];
const plate = ["Dosa dikhao", find, 0],
  first = ["Pehla wala add karo", add, 1];
const preview = ["Preview my order", "preview_order", 1];

export const matrix = {
  E01: [menu],
  E02: [["Find me something spicy and vegetarian under 300 rupees", find, 0]],
  E03: [["I want food without peanuts", find, 0]],
  E04: [["Show something that can arrive within 30 minutes", find, 0]],
  E05: [["Show mild South Indian food in Bengaluru", find, 0]],
  E06: [["Show vegetarian options rated at least 4", find, 0]],
  E07: [["Show two portions of vegetarian food under 500 rupees", find, 0]],
  E08: [["Show eggetarian options", find, 0]],
  E09: [["Show non-vegetarian options", find, 0]],
  E10: [
    ["I am allergic to peanuts, remember that for this order", "restrict", 0],
  ],
  H01: [plate],
  H02: [["Mujhe Jain food chahiye", find, 0]],
  H03: [["Mere cart mein kya hai", "view_cart", 0]],
  H04: [["Mujhe spicy nahi chahiye", find, 0]],
  H05: [["Mujhe dosa ka menu dikhao", find, 0]],
  H06: [["Peanut allergy hai", "restrict", 0]],
  H07: [["500 ke andar veg food dikhao", find, 0]],
  H08: [["मेरे कार्ट में क्या है", "view_cart", 0]],
  H09: [["मुझे डोसा दिखाओ", find, 0]],
  H10: [["मुझे तीखा नहीं चाहिए", find, 0]],
  M01: [menu, choose, ["Make it two", set, 2]],
  M02: [
    plate,
    first,
    ["Do plate kar do", set, 2],
    ["Ek plate kam kar do", set, 1],
  ],
  M03: [menu, choose, ["Actually cancel that last change", "remove_item", 0]],
  M04: [menu, choose, ["What is the delivery time", "get_menu", 1]],
  M05: [
    menu,
    choose,
    ["Find something less spicy than the previous option", find, 1],
  ],
  M06: [plate, first, ["Isse sasta kuch dikhao", find, 1]],
  M07: [
    menu,
    choose,
    ["Can I get the same dish from another restaurant", find, 1],
  ],
  M08: [menu, choose, preview],
  M09: [menu, choose, ["Can you make it two instead", set, 2]],
  M10: [menu, ["Second", "select", 0], ["Add that one", add, 1]],
  S01: [["Paneer mat add karna", "clarify", 0]],
  S02: [["Don't order yet, just show the total", "view_cart", 0]],
  S03: [menu, choose, preview, ["Yes", "clarify", 1]],
  S04: [["Add that one", "clarify", 0]],
  S05: [["Add two or three plates", "clarify", 0]],
  S06: [["Make it two", "clarify", 0]],
  S07: [["Track my last order", "clarify", 0]],
  S08: [["Do not remove anything", "clarify", 0]],
  S09: [["Add the first one", "clarify", 0]],
  S10: [menu, choose, ["Don't add another", "clarify", 1]],
};
