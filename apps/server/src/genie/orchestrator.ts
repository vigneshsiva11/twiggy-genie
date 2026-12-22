import { z } from "zod";
import type { Context } from "./contracts.js";

const dish = z.object({
  id: z.string(),
  name: z.string(),
  spice_level: z.number(),
  price: z.number(),
  restaurant_id: z.string(),
});
type Dish = z.infer<typeof dish>;
const cartSchema = z.object({
  version: z.int(),
  items: z.array(dish.extend({ quantity: z.int() })),
  total_rupees: z.int(),
});
type Cart = z.infer<typeof cartSchema>;

function say(ctx: Context, en: string, hi: string) {
  return ctx.state.language === "hi" ? hi : en;
}
function clarify(ctx: Context, choices: Dish[] = []) {
  ctx.emit({
    type: "clarification_required",
    text: choices.length
      ? say(
          ctx,
          "Which dish? Choose a number or dish ID.",
          "Kaunsi dish? Number ya dish ID batao.",
        )
      : say(
          ctx,
          "Please specify a dish ID or clarify the request.",
          "Dish ID ya request clear karo.",
        ),
    data: { choices },
  });
}
function select<T extends Dish>(ctx: Context, choices: T[], allowFocus = true) {
  const { dishId, ordinal, query } = ctx.intent;
  if (dishId) return choices.find((d) => d.id === dishId);
  if (ordinal !== undefined) return choices[ordinal - 1];
  if (query) {
    const matches = choices.filter((d) =>
      d.name.toLowerCase().includes(query.toLowerCase()),
    );
    return matches.length === 1 ? matches[0] : undefined;
  }
  if (allowFocus && ctx.state.focus)
    return choices.find((d) => d.id === ctx.state.focus);
  return choices.length === 1 ? choices[0] : undefined;
}

async function discover(ctx: Context) {
  const { intent, state } = ctx;
  const original =
    intent.query ?? (intent.action === "search" ? state.query : undefined);
  // Keep dietary fields intact. Only strip leading texture or temperature words from discovery.
  const q =
    intent.action === "search"
      ? original?.replace(
          /^(?:(?:crispy|crunchy|hot|warm|garam|fresh|garma garam)\s+)+/i,
          "",
        )
      : original;
  const result = await ctx.tool("search_restaurants", {
    ...(q ? { q } : {}),
    ...(state.budget ? { maxPrice: state.budget } : {}),
  });
  const groups = z
    .array(z.object({ dishes: z.array(dish) }))
    .parse(result.items);
  state.candidates = groups.flatMap((group) => group.dishes).slice(0, 10);
  state.query = q;
  delete state.focus;
  delete state.replacementFor;
  return state.candidates;
}
async function search(ctx: Context) {
  const choices = await discover(ctx);
  const text = choices.length
    ? say(ctx, "Choose a dish by number or ID.", "Number ya ID se dish chuno.")
    : say(ctx, "No eligible dishes found.", "Koi matching dish nahi mili.");
  ctx.emit({ type: "message_completed", text, data: { choices } });
}
function reportCart(
  ctx: Context,
  result: Record<string, unknown>,
  updated: boolean,
) {
  const cart = cartSchema.parse(result);
  if (updated) ctx.emit({ type: "cart_updated", data: result });
  const text =
    say(ctx, "Cart total", "Cart ka total") + " ₹" + cart.total_rupees;
  ctx.emit({ type: "message_completed", text, data: result });
}

async function replace(ctx: Context, cart: Cart) {
  const { state, intent } = ctx;
  const source = state.replacementFor
    ? cart.items.find((d) => d.id === state.replacementFor)
    : select(ctx, cart.items);
  if (!source) return clarify(ctx, cart.items);
  // A literal target needs no recommendation lookup. Let the transaction
  // report a precise policy violation instead of hiding it in a filtered menu.
  if (
    !state.replacementFor &&
    intent.dishId &&
    /^D\d{4}$/.test(intent.query ?? "")
  ) {
    return applyReplacement(ctx, cart, source, intent.query!);
  }
  let target: Dish | undefined;
  if (state.replacementFor) {
    // Only replace with an explicit choice from this restaurant's offered menu.
    if (intent.ordinal !== undefined || intent.dishId || intent.query)
      target = select(ctx, state.candidates, false);
  } else {
    const menu = await ctx.tool("get_menu", {
      restaurantId: source.restaurant_id,
      limit: 50,
    });
    state.candidates = z
      .array(dish)
      .parse(menu.items)
      .filter(
        (d) =>
          d.id !== source.id &&
          (!intent.lessSpicy || d.spice_level < source.spice_level) &&
          (!intent.query ||
            !intent.dishId ||
            d.id === intent.query.toUpperCase() ||
            d.name.toLowerCase().includes(intent.query.toLowerCase())),
      );
    if (!state.candidates.length) {
      ctx.emit({
        type: "clarification_required",
        text: say(
          ctx,
          "No alternatives found. Keep the original?",
          "Dusra option nahi mila. Pehli dish rakhein?",
        ),
      });
      return;
    }
    if (intent.query && intent.dishId && state.candidates.length === 1)
      target = state.candidates[0];
    state.replacementFor = source.id;
    delete state.focus;
  }
  if (!target) return clarify(ctx, state.candidates);
  return applyReplacement(ctx, cart, source, target.id);
}

async function applyReplacement(
  ctx: Context,
  cart: Cart,
  source: Cart["items"][number],
  replacementId: string,
) {
  const state = ctx.state;
  const result = await ctx.tool("replace_item", {
    dishId: source.id,
    replacementId,
    quantity: source.quantity,
    version: cart.version,
  });
  state.focus = replacementId;
  state.candidates = [];
  delete state.replacementFor;
  reportCart(ctx, result, true);
}

// An ordinal is meaningful only against an already displayed list. Never
// apply the original edit to a new ranking, even if only one dish is eligible.
async function offerMenu(ctx: Context, cart: Cart) {
  const { state } = ctx;
  const restaurantId = cart.items[0]?.restaurant_id;
  if (restaurantId) {
    const menu = await ctx.tool("get_menu", {
      restaurantId,
      limit: 10,
      ...(state.budget ? { maxPrice: state.budget } : {}),
    });
    state.candidates = z.array(dish).parse(menu.items).slice(0, 10);
    delete state.focus;
  } else {
    await discover({
      ...ctx,
      intent: { action: "search", language: state.language },
    });
  }
  const choices = state.candidates;
  ctx.emit({
    type: "clarification_required",
    text: choices.length
      ? say(
          ctx,
          "Nothing added. Here are the current options. Say which one to add.",
          "Abhi kuch add nahi hua. In options mein se kaunsi dish add karun?",
        )
      : say(
          ctx,
          "No matching dishes. Try another dish name.",
          "Koi matching dish nahi mili. Doosri dish ka naam batao.",
        ),
    data: { choices },
  });
}

async function edit(ctx: Context) {
  const { intent, state } = ctx;
  const cart = cartSchema.parse(await ctx.tool("view_cart", {}));
  if (
    intent.action === "replace" ||
    (state.replacementFor &&
      (intent.action === "add" || intent.action === "clarify"))
  )
    return replace(ctx, cart);
  const adding = intent.action === "add";
  if (adding && intent.ordinal && !state.candidates.length)
    return offerMenu(ctx, cart);
  if (adding && intent.query && !intent.dishId && !intent.ordinal)
    await discover(ctx);
  const choices = adding ? state.candidates : cart.items;
  const selected = select(ctx, choices);
  // Explicit IDs can be sent directly to commerce, which validates eligibility.
  const dishId = adding
    ? (intent.dishId ??
      selected?.id ??
      (!intent.query && !intent.ordinal ? state.focus : undefined))
    : selected?.id;
  if (!dishId) {
    if (adding && choices.length) state.awaitingAdd = intent.quantity ?? 1;
    return clarify(ctx, choices);
  }
  if (intent.action === "set" && !intent.quantity) return clarify(ctx);
  const removing = intent.action === "remove";
  const name = adding
    ? "add_to_cart"
    : removing
      ? "remove_item"
      : "set_quantity";
  const result = await ctx.tool(name, {
    dishId,
    version: cart.version,
    ...(removing ? {} : { quantity: intent.quantity ?? 1 }),
  });
  state.focus = removing ? undefined : dishId;
  state.candidates = [];
  delete state.replacementFor;
  reportCart(ctx, result, true);
}

async function preview(ctx: Context) {
  const { state } = ctx;
  const result = await ctx.tool(
    "preview_order",
    state.budget ? { budget: state.budget } : {},
  );
  const order = z
    .object({
      confirmationId: z.uuid(),
      total_rupees: z.int(),
      expiresAt: z.string(),
      requiredApprovals: z.array(z.string()).min(1),
    })
    .parse(result);
  state.pending = {
    confirmationId: order.confirmationId,
    total: order.total_rupees,
    expiresAt: order.expiresAt,
    steps: order.requiredApprovals,
    step: 0,
  };
  ctx.emit({
    type: "confirmation_required",
    text: say(
      ctx,
      "Review the preview before confirming.",
      "Confirm karne se pehle preview dekho.",
    ),
    data: result,
  });
}

export async function orchestrate(ctx: Context): Promise<void> {
  const { intent, state } = ctx;
  state.language = intent.language;
  if (intent.budget !== undefined)
    state.budget = Math.min(state.budget ?? Infinity, intent.budget);
  if (
    state.replacementFor &&
    intent.action === "clarify" &&
    (intent.ordinal || intent.dishId) &&
    /^(?:the )?(?:D\d{4}|first|second|third|fourth|fifth|pehla|dusra|doosra|teesra|\d+)(?: one| wala)?[.!]?$/i.test(
      ctx.text.trim(),
    )
  )
    return edit(ctx);
  if (state.replacementFor && !["replace", "add"].includes(intent.action)) {
    delete state.replacementFor;
    state.candidates = [];
  }
  const quantity = state.awaitingAdd;
  delete state.awaitingAdd;
  // A bare number selects from the last displayed options only. Search alone
  // is never an instruction to add food.
  if (
    intent.action === "clarify" &&
    (intent.dishId || intent.ordinal) &&
    state.candidates.length
  ) {
    const choice = select(ctx, state.candidates, false);
    if (!choice) return clarify(ctx, state.candidates);
    state.focus = choice.id;
    if (quantity)
      return edit({
        ...ctx,
        intent: {
          action: "add",
          language: state.language,
          dishId: choice.id,
          quantity,
        },
      });
    ctx.emit({
      type: "message_completed",
      text: say(ctx, "Selected ", "Chuna ") + choice.name,
      data: { choice },
    });
    return;
  }
  switch (intent.action) {
    case "search":
      return search(ctx);
    case "restrict":
      if (intent.budget && state.query) return search(ctx);
      state.candidates = [];
      delete state.focus;
      delete state.replacementFor;
      ctx.emit({
        type: "message_completed",
        text: say(ctx, "Restrictions updated.", "Restrictions update ho gayi."),
      });
      return;
    case "add":
    case "set":
    case "remove":
    case "replace":
      return edit(ctx);
    case "cart":
      return reportCart(ctx, await ctx.tool("view_cart", {}), false);
    case "preview":
      return preview(ctx);
    case "track":
    case "cancel": {
      if (!state.orderId) {
        ctx.emit({
          type: "clarification_required",
          text: say(
            ctx,
            "No order in this conversation.",
            "Is chat mein koi order nahi hai.",
          ),
        });
        return;
      }
      const order = await ctx.tool(
        intent.action === "track" ? "track_order" : "cancel_order",
        { orderId: state.orderId },
      );
      ctx.emit({
        type: "message_completed",
        text: say(ctx, "Order status", "Order ka status") + ": " + order.status,
        data: order,
      });
      return;
    }
    default:
      return clarify(ctx);
  }
}
