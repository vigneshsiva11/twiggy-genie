import { city } from "../../../../packages/contracts/src/index.js";
import { z } from "zod";
import type { Context } from "./contracts.js";

const dish = z.object({
  id: z.string(),
  name: z.string(),
  spice_level: z.number(),
  price: z.number(),
  eta_minutes: z.number().optional(),
  delivery_fee_rupees: z.int().nullable().optional(),
  quoted_quantity: z.int().optional(),
  delivered_total_rupees: z.int().nullable().optional(),
  restaurant_id: z.string(),
});
type Dish = z.infer<typeof dish>;
const cartSchema = z.object({
  id: z.string(),
  version: z.int(),
  items: z.array(dish.extend({ quantity: z.int() })),
  total_rupees: z.int(),
  subtotal_rupees: z.int(),
  delivery_fee_rupees: z.int().nullable(),
  quote_status: z.string(),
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
          "Which dish or change did you mean?",
          "Kaunsi dish ya badlav chahiye?",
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
  const core =
    intent.action === "search"
      ? original?.replace(
          /^(?:(?:crispy|crunchy|hot|warm|garam|fresh|garma garam)\s+)+/i,
          "",
        )
      : original;
  const q = core?.replace(
    /\b(dosa|idli|vada|wrap|paratha|biryani|sandwich(?:e)?)s$/i,
    (_, word: string) =>
      word.toLowerCase() === "sandwiche" ? "sandwich" : word,
  );
  const filters = {
    ...(intent.action === "search" && !intent.query ? state.filters : {}),
    ...intent.filters,
  };
  const limit = Math.min(
    state.budget ?? Infinity,
    filters.maxPrice ?? Infinity,
  );
  const price = Math.floor(limit / (intent.quantity ?? 1));
  if (price < 1) {
    state.candidates = [];
    delete state.focus;
    return [];
  }
  const result = await ctx.tool("search_restaurants", {
    ...filters,
    ...(intent.quantity && intent.quantity > 1
      ? { portions: intent.quantity }
      : {}),
    deliveryOnly: Boolean(
      filters.city ||
      filters.maxEta ||
      intent.includesFees ||
      intent.preferFast ||
      state.includesFees,
    ),
    ...(Number.isFinite(price) ? { maxPrice: price } : {}),
    ...(q ? { q } : {}),
  });
  ctx.addressRequired = result.quote_status === "address_required";
  state.filters = filters;
  const groups = z
    .array(
      z.object({
        name: z.string().optional(),
        city: city.optional(),
        cuisine: z.string().optional(),
        dishes: z.array(dish),
      }),
    )
    .parse(result.items);
  const matches = groups.flatMap((group) =>
    group.dishes.map((item) => ({
      ...item,
      restaurant_name: group.name,
      cuisine: group.cuisine,
      city: group.city,
    })),
  );
  // A venue may carry the dish name in its brand. Show direct matches
  // before assigning ordinals, retaining venue discovery for venue queries.
  const direct = q
    ? matches.filter((item) =>
        item.name.toLowerCase().includes(q.toLowerCase()),
      )
    : [];
  // For a specific delivery dish, a restaurant brand alone is not a match.
  const dishDelivery =
    q &&
    (intent.includesFees ||
      intent.preferFast ||
      intent.alternateQuery ||
      (filters.maxEta &&
        /^(?:dosa|idli|biryani|pulao|sandwich|wrap|paratha|vada|noodles)$/i.test(
          q,
        )));
  const pool = direct.length || dishDelivery ? direct : matches;
  const local = pool.filter((d) => d.delivered_total_rupees != null);
  const relevant = local.length ? local : pool;
  if (intent.preferredPrice) {
    const target = intent.preferredPrice;
    relevant.sort(
      (a, b) =>
        Math.abs((a.delivered_total_rupees ?? a.price) - target) -
        Math.abs((b.delivered_total_rupees ?? b.price) - target),
    );
  }
  if (intent.preferFast)
    relevant.sort(
      (a, b) => (a.eta_minutes ?? Infinity) - (b.eta_minutes ?? Infinity),
    );
  rank(relevant, intent);
  state.candidates = relevant.slice(0, 10);
  state.query = q;
  delete state.focus;
  delete state.replacementFor;
  return state.candidates;
}
function rank(
  items: (Dish & { cuisine?: string })[],
  intent: Context["intent"],
) {
  const pref = intent.preferences;
  if (!pref) return;
  const score = (d: Dish & { cuisine?: string }) => {
    const cuisine =
      pref.cuisine && d.cuisine?.toLowerCase() !== pref.cuisine ? 10 : 0;
    const spice = pref.spice
      ? Math.abs(d.spice_level - { mild: 1, medium: 2, hot: 4 }[pref.spice])
      : 0;
    const speed = intent.preferFast ? (d.eta_minutes ?? 240) / 100 : 0;
    return cuisine + spice + speed;
  };
  items.sort((a, b) => score(a) - score(b));
}
async function search(ctx: Context) {
  const group =
    ctx.intent.noAction &&
    ctx.intent.quantity === 2 &&
    /\b(?:dono|do logon)\b/i.test(ctx.text);
  if (group && !ctx.intent.query) {
    delete ctx.state.query;
    delete ctx.state.filters;
  }
  let choices = await discover(ctx);
  if (
    ctx.intent.alternateQuery &&
    !ctx.intent.preferredDish &&
    !ctx.addressRequired
  ) {
    const other = await discover({
      ...ctx,
      state: { ...ctx.state },
      intent: {
        ...ctx.intent,
        query: ctx.intent.alternateQuery,
        alternateQuery: undefined,
      },
    });
    const merged = choices
      .flatMap((item, i) => [item, ...other.slice(i, i + 1)])
      .concat(other.slice(choices.length));
    rank(merged, ctx.intent);
    choices = ctx.state.candidates = [
      ...new Map(merged.map((d) => [d.id, d])).values(),
    ].slice(0, 10);
  }
  if (ctx.addressRequired && !choices.length) {
    ctx.emit({
      type: "clarification_required",
      text: say(
        ctx,
        "Save a default address to check delivery prices and availability.",
        "Delivery price aur availability ke liye default address save karein.",
      ),
    });
    return;
  }
  // An unavailable group selection can offer local alternatives only with a
  // new explicit choice. Keep portion count, policy, price and ETA filters.
  let localAlternatives = false;
  if (
    ctx.intent.operation === "portionSelection" &&
    ctx.intent.query &&
    !ctx.addressRequired &&
    choices.length &&
    choices.every((d) => d.delivered_total_rupees == null)
  ) {
    const words = ctx.intent.query.split(/\s+/);
    delete ctx.state.query;
    choices = await discover({
      ...ctx,
      intent: {
        ...ctx.intent,
        query: words.length > 1 ? words[0] : undefined,
        includesFees: true,
      },
    });
    localAlternatives = choices.length > 0;
  }
  let alternative = false;
  // Only a stated preference may be removed. Preserve every other filter,
  // including the per-portion price cap and the session policy.
  if (!choices.length && ctx.intent.preferredDish && ctx.intent.query) {
    const original = ctx.state.query;
    delete ctx.state.query;
    choices = await discover({
      ...ctx,
      intent: { ...ctx.intent, query: ctx.intent.alternateQuery },
    });
    if (!ctx.intent.alternateQuery) ctx.state.query = original;
    alternative = choices.length > 0;
  }
  if (
    choices.length &&
    ctx.intent.operation === "portionSelection" &&
    ctx.intent.quantity
  ) {
    const n = ctx.intent.quantity;
    ctx.state.awaitingAdd = n;
    ctx.emit({
      type: "clarification_required",
      text:
        say(
          ctx,
          (localAlternatives
            ? "That dish is unavailable for delivery. These are different local alternatives. "
            : "") +
            `Which dish should I add for ${n} portions? Reply with its number to add all ${n}.`,
          (localAlternatives
            ? "Woh dish delivery ke liye nahi mili. Ye doosre local options hain. "
            : "") +
            `${n} portions ke liye kaunsi dish add karun? Number batao.`,
        ) + feeNote(ctx),
      data: { choices },
    });
    return;
  }
  const query = ctx.state.query?.toLowerCase();
  const indirect =
    !alternative &&
    query &&
    choices.length &&
    !choices.some((d) => {
      const name = d.name.toLowerCase();
      return (
        name.includes(query) ||
        (ctx.intent.alternateQuery &&
          name.includes(ctx.intent.alternateQuery.toLowerCase()))
      );
    });
  const text = indirect
    ? say(
        ctx,
        "Only the restaurant or cuisine matched. Choose a dish by number or ID.",
        "Sirf restaurant ya cuisine match hua. Number ya ID se dish chuno.",
      )
    : choices.length
      ? say(
          ctx,
          "Choose a dish by number or ID.",
          "Number ya ID se dish chuno.",
        )
      : say(
          ctx,
          "No eligible matches. Which preference should I change? Your diet and allergies stay in place.",
          "Koi match nahi mila. Kaunsi preference badlein? Diet aur allergy rules rahenge.",
        );
  const f = ctx.state.filters;
  const limits = [
    f?.cuisine,
    f?.minSpice && "spice ≥" + f.minSpice,
    f?.maxSpice !== undefined && "spice ≤" + f.maxSpice,
    f?.maxEta && "≤" + f.maxEta + " min",
    ctx.state.budget && "≤₹" + ctx.state.budget,
  ].filter(Boolean);
  const preference = ctx.intent.preferences;
  if (preference?.spice) limits.push("prefer " + preference.spice + " spice");
  if (preference?.cuisine) limits.push("prefer " + preference.cuisine);
  if (preference?.etaFrom)
    limits.push("prefer " + preference.etaFrom + "–" + f?.maxEta + " min");
  const restrictions = [
    ctx.intent.diet,
    ...(ctx.intent.allergens ?? []).map(
      (a) => say(ctx, "excluding ", "bina ") + a,
    ),
    ...limits,
  ].filter(Boolean);
  const detail = restrictions.length
    ? " (" + restrictions.join(", ") + ")"
    : "";
  const requested = [ctx.intent.query, ctx.intent.alternateQuery]
    .filter(Boolean)
    .join(" / ");
  const summary =
    requested && (ctx.intent.includesFees || ctx.intent.preferFast)
      ? choices.length
        ? say(ctx, "Search results for ", "Search results: ") + requested + ". "
        : say(
            ctx,
            "No delivery matches for " + requested + " under these filters. ",
            "In filters mein " + requested + " ka delivery match nahi mila. ",
          )
      : "";
  const caveat = [
    group
      ? "Ek hi dish ke 2 portions ka total hai. Dono ki alag diet verify nahi hui. "
      : "",
    ctx.intent.diet === "jain" && /\bonion\b/i.test(ctx.text)
      ? "Jain-friendly tag use kiya. Onion aur garlic ki alag ingredient list verify nahi hai. "
      : "",
    /\bminutes? and daily including delivery\b/i.test(ctx.text)
      ? "These estimates are for one delivery only. "
      : "",
    /\bkal\b/i.test(ctx.text)
      ? "Yeh abhi ke estimates hain. Kal ki delivery schedule ya guarantee nahi kar sakta. "
      : "",
    /\boily\b/i.test(ctx.text) ? "Oil ki quantity verify nahi ho sakti. " : "",
  ].join("");
  const intro = alternative
    ? say(
        ctx,
        "Preferred dish unavailable. Other options with the same limits: ",
        "Pasand ki dish nahi mili. Wahi limits ke saath doosre options: ",
      )
    : "";
  ctx.emit({
    type: "message_completed",
    text:
      summary +
      caveat +
      intro +
      (!choices.length && summary
        ? say(
            ctx,
            "Try another dish. Diet and allergy exclusions stay active.",
            "Koi aur dish try karein. Diet aur allergy rules rahenge.",
          )
        : text) +
      detail +
      feeNote(ctx),
    data: { choices },
  });
}
function feeNote(ctx: Context) {
  if (!ctx.intent.includesFees && !ctx.state.includesFees) return "";
  return say(
    ctx,
    " Delivery included in quoted totals. Review the cart before checkout.",
    " Quoted total mein delivery shamil hai. Checkout se pehle cart dekhein.",
  );
}
function reportCart(
  ctx: Context,
  result: Record<string, unknown>,
  updated: boolean,
) {
  const cart = cartSchema.parse(result);
  if (updated) ctx.emit({ type: "cart_updated", data: result });
  const text =
    cart.delivery_fee_rupees == null && cart.items.length
      ? "Subtotal ₹" +
        cart.subtotal_rupees +
        ". Delivery quote unavailable. Check your saved address and restaurant city."
      : "Cart total ₹" +
        cart.total_rupees +
        " · Subtotal ₹" +
        cart.subtotal_rupees +
        " + delivery ₹" +
        (cart.delivery_fee_rupees ?? 0) +
        (cart.quote_status === "blocked" ? " · Review cart restrictions." : "");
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
  delete state.undo;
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
  if (intent.operation === "previousItem") {
    const latest = state.undo;
    if (
      !latest ||
      latest.cartId !== cart.id ||
      latest.version !== cart.version ||
      !cart.items.some((line) => line.id === latest.id)
    )
      return clarify(ctx, cart.items);
    intent.dishId = latest.id;
  }
  if (
    intent.action === "replace" ||
    (state.replacementFor &&
      (intent.action === "add" || intent.action === "clarify"))
  )
    return replace(ctx, cart);
  if (
    intent.operation === "reselect" &&
    !state.focus &&
    state.candidates.length !== 1
  )
    return clarify(ctx, state.candidates);
  if (intent.operation === "decrease") {
    const line = select(ctx, cart.items);
    if (!line || !intent.quantity || line.quantity <= intent.quantity)
      return clarify(ctx, cart.items);
    intent.quantity = line.quantity - intent.quantity;
  }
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
  const undo = state.undo;
  state.undo = {
    cartId: cart.id,
    version: cart.version + 1,
    id: dishId,
    quantity: cart.items.find((item) => item.id === dishId)?.quantity ?? 0,
  };
  let result: Record<string, unknown>;
  try {
    result = await ctx.tool(name, {
      dishId,
      version: cart.version,
      ...(removing ? {} : { quantity: intent.quantity ?? 1 }),
    });
  } catch (error) {
    state.undo = undo;
    throw error;
  }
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
      cartVersion: z.int(),
      delivery: z.object({ id: z.uuid() }),
      total_rupees: z.int(),
      expiresAt: z.string(),
      requiredApprovals: z.array(z.string()).min(1),
    })
    .parse(result);
  state.pending = {
    confirmationId: order.confirmationId,
    total: order.total_rupees,
    cartVersion: order.cartVersion,
    addressId: order.delivery.id,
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
  const missing = intent.uncertainFields?.[0];
  if (intent.action === "clarify" && missing && missing !== "allergen") {
    const prompts = {
      dish: "Which dishes should I include or exclude?",
      budget: "What is the maximum total in rupees?",
      eta: "How many minutes can delivery take?",
      diet: "Which diet should I apply?",
      fees: "Does the budget include delivery?",
      action: "Should I only show options or change your cart?",
      quantity: "How many portions?",
      reference: "Which earlier option do you mean?",
    };
    ctx.emit({ type: "clarification_required", text: prompts[missing] });
    return;
  }
  if (intent.reviewDiscovery) {
    ctx.emit({
      type: "clarification_required",
      text:
        intent.reviewDiscovery === "ingredients"
          ? "Jain dish samajh aayi. Kya aap onion aur garlic ke saath oil bhi avoid karna chahte hain? Oil-free verify nahi kar sakta. Cart nahi badla."
          : intent.reviewDiscovery === "dish"
            ? "Kaunsi dish chahiye? Draft mein dish ka naam theek karke poori request bhejein. Cart mein kuch nahi badla."
            : intent.reviewDiscovery === "allergy"
              ? "Kis ingredient se allergy hai? Dish aur allergy ka naam check karke poori request dobara bhejein. Cart mein kuch nahi badla."
              : ctx.voice
                ? "Dish, allergy ya budget clear nahi hua. Voice draft mein dish, allergy, delivery ke saath budget aur time limit check karke dobara bhejein."
                : "Kaunsi dish aur delivery limits chahiye?",
    });
    return;
  }
  if (intent.includesFees && intent.budget) state.includesFees = true;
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
  if (intent.operation === "menu") {
    const selected = select(ctx, state.candidates, false);
    if (!selected) return clarify(ctx, state.candidates);
    const menu = await ctx.tool("get_menu", {
      ...state.filters,
      restaurantId: selected.restaurant_id,
      limit: 10,
      deliveryOnly: true,
      ...(state.budget
        ? {
            maxPrice: Math.min(
              state.budget,
              state.filters?.maxPrice ?? Infinity,
            ),
          }
        : {}),
    });
    state.candidates = z.array(dish).parse(menu.items).slice(0, 10);
    delete state.focus;
    ctx.emit({
      type: "message_completed",
      text:
        (state.candidates.length
          ? say(
              ctx,
              "Menu for the selected option. Nothing added.",
              "Chune hue option ka menu. Kuch add nahi hua.",
            )
          : say(
              ctx,
              "No eligible menu items under your current limits.",
              "In limits mein koi dish nahi mili.",
            )) + feeNote(ctx),
      data: { choices: state.candidates },
    });
    return;
  }
  if (intent.operation === "negative") {
    ctx.emit({
      type: "clarification_required",
      text: say(
        ctx,
        "Nothing changed. What would you like instead?",
        "Kuch nahi badla. Kya chahiye?",
      ),
    });
    return;
  }
  if (intent.operation === "undo") {
    const cart = cartSchema.parse(await ctx.tool("view_cart", {}));
    const undo = state.undo;
    if (!undo || undo.cartId !== cart.id || undo.version !== cart.version) {
      ctx.emit({
        type: "clarification_required",
        text: say(
          ctx,
          "Which cart item should I change?",
          "Cart mein kya badlun?",
        ),
      });
      return;
    }
    const action = !undo.quantity
      ? "remove_item"
      : cart.items.some((d) => d.id === undo.id)
        ? "set_quantity"
        : "add_to_cart";
    delete state.undo;
    const result = await ctx.tool(action, {
      dishId: undo.id,
      version: cart.version,
      ...(undo.quantity ? { quantity: undo.quantity } : {}),
    });
    state.candidates = [];
    delete state.focus;
    return reportCart(ctx, result, true);
  }
  if (
    intent.operation &&
    ["milder", "cheaper", "elsewhere", "eta"].includes(intent.operation)
  ) {
    const choices = state.candidates.length
      ? state.candidates
      : cartSchema.parse(await ctx.tool("view_cart", {})).items;
    const previous = state.focus
      ? choices.find((d) => d.id === state.focus)
      : choices.length === 1
        ? choices[0]
        : undefined;
    if (!previous) return clarify(ctx, choices);
    if (intent.operation === "eta") {
      const result = await ctx.tool("get_menu", {
        restaurantId: previous.restaurant_id,
        limit: 50,
        deliveryOnly: true,
      });
      const match = z
        .array(dish)
        .parse(result.items)
        .find((d) => d.id === previous.id);
      if (match?.eta_minutes === undefined) return clarify(ctx);
      ctx.emit({
        type: "message_completed",
        text:
          say(ctx, "Estimated delivery in about ", "Delivery ka estimate ") +
          match.eta_minutes +
          " min.",
        data: { eta_minutes: match.eta_minutes },
      });
      return;
    }
    if (
      (intent.operation === "milder" && previous.spice_level === 0) ||
      (intent.operation === "cheaper" && previous.price <= 1)
    ) {
      ctx.emit({
        type: "clarification_required",
        text: "No lower match. Which preference should I change?",
      });
      return;
    }
    intent.filters =
      intent.operation === "milder"
        ? { maxSpice: previous.spice_level - 1 }
        : intent.operation === "cheaper"
          ? { maxPrice: previous.price - 1 }
          : {
              exactName: previous.name,
              excludeRestaurant: previous.restaurant_id,
            };
    if (intent.operation === "elsewhere") intent.query = previous.name;
    if (intent.operation === "milder" && state.filters)
      delete state.filters.minSpice;
    return search(ctx);
  }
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
        text:
          say(ctx, "Restrictions updated.", "Restrictions update ho gayi.") +
          feeNote(ctx),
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
