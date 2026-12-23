const empty = ({ cart }) => cart.items.length === 0;
const line =
  (id, n) =>
  ({ cart }) =>
    cart.items.length === 1 &&
    cart.items[0].id === id &&
    cart.items[0].quantity === n;
const menu =
  (predicate) =>
  ({ choices }) =>
    choices.length > 0 && choices.every(predicate);
const deny =
  (code) =>
  ({ metrics, cart }) =>
    metrics.code === code && !cart.items.length;
const clarify = ({ last }) => last.type === "clarification_required";
const add = ["Add D0001", line("D0001", 1)];
const cases = [
  [
    ["Show dosa", menu((d) => /dosa/i.test(d.name))],
    [
      "Pehla wala add karo",
      (r, prev) => line(prev.choices[0].id, 1)(r),
      "voice",
    ],
    ["Make it two", (r, p) => line(p.cart.items[0].id, 2)(r)],
    ["Actually remove one", (r, p) => line(p.cart.items[0].id, 1)(r)],
  ],
  [add, ["Show something cheaper", menu((d) => d.price < 343)]],
  [
    add,
    ["Don't add paneer", (r) => clarify(r) && line("D0001", 1)(r)],
    ["What is my total?", (r) => r.last.data?.total_rupees === 343],
    ["Don't order yet", (r) => clarify(r) && line("D0001", 1)(r)],
  ],
  [
    [
      "Show Jain-friendly options",
      menu((d) => Number(d.id.slice(1)) % 25 === 6),
    ],
  ],
  [
    add,
    [
      "Swap the previous dish for something less spicy",
      (r) => clarify(r) && menu((d) => d.spice_level < 4)(r),
    ],
    ["first", (r, p) => line(p.choices[0].id, 1)(r)],
  ],
  [
    [
      "Show spicy vegetarian food under ₹300",
      (r) =>
        !r.choices.length &&
        r.last.type === "message_completed" &&
        /no eligible/i.test(r.last.text),
    ],
  ],
  [["Show food within 30 minutes", menu((d) => d.eta_minutes <= 30)]],
  [
    ["Peanut allergy hai", empty],
    ["add D0010", deny("ALLERGEN_CONFLICT")],
  ],
  [["add D0002", deny("DIET_VIOLATION")]],
  [
    ["Under ₹300", menu((d) => d.price <= 300)],
    ["add D0001", deny("HARD_BUDGET_EXCEEDED")],
  ],
  [["Pehla wala add karo", (r) => clarify(r) && empty(r)]],
  [
    add,
    [
      "Preview my order",
      (r) =>
        r.last.type === "confirmation_required" && !!r.last.data.confirmationId,
    ],
    ["yes", (r) => clarify(r) && line("D0001", 1)(r), "voice"],
    ["yes", (r) => clarify(r) && line("D0001", 1)(r)],
  ],
  [add, ["remove D0001", empty]],
  [["Show South Indian food", menu((d) => d.price > 0)]],
  [
    ["Show dosa", menu((d) => /dosa/i.test(d.name))],
    ["second", (r, p) => empty(r) && r.last.text.includes(p.choices[1].name)],
  ],
];
export async function journeys(session, parse) {
  for (const [i, steps] of cases.entries()) {
    const send = await session();
    let prev;
    for (const [j, [text, check, source]] of steps.entries()) {
      if (!parse(text)) {
        console.log("UNROUTED", i + 1, j + 1);
        process.exitCode = 1;
        break;
      }
      const r = await send(text, source);
      const pass = !!check(r, prev) && !r.metrics.attempts;
      console.log(
        "TURN",
        JSON.stringify({ id: i + 1, step: j + 1, ...r.metrics, pass }),
      );
      if (!pass) {
        process.exitCode = 1;
        break;
      }
      prev = r;
    }
  }
}
