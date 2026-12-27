import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  budget,
  city,
  diet,
  did,
  rid,
  Failure,
} from "../../../../packages/contracts/src/index.js";
import type {
  Actor,
  Checkpoint,
} from "../../../../packages/commerce/src/context.js";
import { search } from "../../../../packages/commerce/src/restaurants/index.js";
import { cart } from "../../../../packages/commerce/src/carts/index.js";
import {
  previewOrder,
  approveOrder,
  placeOrder,
} from "../../../../packages/commerce/src/orders/checkout.js";
import {
  cancelOrder,
  trackOrder,
} from "../../../../packages/commerce/src/orders/lifecycle.js";
import { config } from "../config/index.js";

import { randomInt } from "node:crypto";
// Only these operations may be registered in the future Genie agent.
export const GENIE_TOOL_NAMES = Object.freeze([
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "track_order",
  "cancel_order",
] as const);
const filters = {
  q: z.string().trim().min(1).max(100).optional(),
  cuisine: z.string().trim().min(1).max(80).optional(),
  city: city.optional(),
  diet: diet.optional(),
  allergens: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(40)
        .regex(/^[^,]+$/),
    )
    .max(20)
    .optional(),
  portions: z.int().min(1).max(99).optional(),
  maxPrice: budget.optional(),
  minRating: z.number().min(0).max(5).optional(),
  maxEta: budget.optional(),
  minRestaurantRating: z.number().min(0).max(5).optional(),
  minSpice: z.int().min(0).max(5).optional(),
  maxSpice: z.int().min(0).max(5).optional(),
  exactName: z.string().min(1).max(100).optional(),
  excludeRestaurant: z
    .string()
    .regex(/^R[0-9]{3}$/)
    .optional(),
  deliveryOnly: z.boolean().optional(),
  spiceLevel: z.int().min(0).max(5).optional(),
  jainFriendly: z.boolean().optional(),
  page: budget.optional(),
  limit: z.int().min(1).max(50).optional(),
};
function asQuery(input: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(input)
      .filter(([, value]) => !Array.isArray(value) || value.length > 0)
      .map(([key, value]) => [key, String(value)]),
  );
}

async function preview(
  server: Server,
  actor: Actor,
  input: { budget?: number },
  requestId: string | number,
) {
  const order = await previewOrder(actor, input, config.ENFORCE_OPEN_HOURS);
  if (!server.getClientCapabilities()?.elicitation?.form) {
    return {
      ...order,
      approvalStatus: "pending",
      instructions:
        "Ask the user to set TWIGGY_TOKEN to the same bearer token privately in a trusted terminal and run pnpm approve " +
        order.confirmationId +
        ". Never ask the user to share credentials or approve on their behalf.",
    };
  }
  const summary = [
    "Review order for ₹" + order.total_rupees + " from " + order.restaurantId,
    order.restaurant_name +
      " · " +
      order.eta_minutes +
      " min · subtotal ₹" +
      order.subtotal_rupees +
      " + delivery ₹" +
      order.delivery_fee_rupees,
    ...order.items.map(
      (item) =>
        item.quantity +
        " × " +
        item.dish_name_snapshot +
        " at ₹" +
        item.unit_price_snapshot +
        " (₹" +
        item.line_total_rupees +
        ")",
    ),
    "Delivery to " +
      JSON.stringify(order.delivery.label) +
      ", " +
      order.delivery.city,
    ...order.warnings.map((w) => w.message),
  ].join("\n");
  for (const [step, phrase] of order.requiredApprovals.entries()) {
    const challenge = phrase + " " + randomInt(100000, 1000000);
    // Send the prompt over the requesting client's stream, never a tool argument.
    const response = await server.elicitInput(
      {
        mode: "form",
        message: summary + "\nTo approve, type exactly: " + challenge,
        requestedSchema: {
          type: "object",
          properties: { phrase: { type: "string", title: "Approval phrase" } },
          required: ["phrase"],
        },
      },
      { relatedRequestId: requestId },
    );
    if (response.action !== "accept")
      return { ...order, approvalStatus: "declined" };
    const typed = z.string().parse(response.content?.phrase);
    if (typed !== challenge)
      throw new Failure(
        403,
        "INVALID_APPROVAL",
        "Approval phrase did not match.",
      );
    await approveOrder(
      actor,
      order.confirmationId,
      phrase,
      config.ENFORCE_OPEN_HOURS,
      step,
    );
  }
  return {
    ...order,
    approvalsReceived: order.requiredApprovals.length,
    approvalStatus: "approved",
  };
}

const pricing = {
  currency: z.literal("INR"),
  subtotal_rupees: z.int(),
  delivery_fee_rupees: z.int(),
  total_rupees: z.int(),
};
const dishResult = z.looseObject({
  id: did,
  name: z.string(),
  price: z.int(),
  quoted_quantity: z.int().optional(),
  delivered_total_rupees: z.int().nullable().optional(),
  delivery_fee_rupees: z.int().nullable().optional(),
  restaurant_id: rid,
  eta_minutes: z.number().optional(),
});
const cartResult = z.looseObject({
  ...pricing,
  delivery_fee_rupees: z.int().nullable(),
  payable_rupees: z.int().nullable(),
  quote_status: z.string(),
  version: z.int(),
  items: z.array(dishResult.extend({ quantity: z.int() })),
  total_rupees: z.int(),
});
const lines = z.array(
  z.looseObject({
    dish_id: did,
    dish_name_snapshot: z.string(),
    quantity: z.int(),
    unit_price_snapshot: z.int(),
    line_total_rupees: z.int(),
  }),
);
const receiptResult = z.looseObject({
  orderId: z.string(),
  status: z.string(),
});
const orderResult = receiptResult.extend({
  ...pricing,
  restaurantId: rid,
  total_rupees: z.int(),
  items: lines,
  events: z.array(
    z.looseObject({ new_status: z.string(), occurred_at: z.string() }),
  ),
});
const pageResult = z.looseObject({ page: z.int(), total: z.int() });
const outputs = {
  search_restaurants: pageResult.extend({
    items: z.array(
      z.looseObject({
        id: rid,
        name: z.string(),
        city: z.string(),
        dishes: z.array(dishResult),
      }),
    ),
  }),
  get_menu: pageResult.extend({ items: z.array(dishResult) }),
  add_to_cart: cartResult,
  view_cart: cartResult,
  preview_order: z.looseObject({
    ...pricing,
    eta_minutes: z.int(),
    restaurant_name: z.string(),
    confirmationId: z.string(),
    expiresAt: z.string(),
    total_rupees: z.int(),
    requiredApprovals: z.array(z.string()),
    approvalStatus: z.enum(["pending", "approved", "declined"]),
    items: lines,
  }),
  place_order: receiptResult,
  track_order: orderResult,
  cancel_order: orderResult,
};
// SDK clients validate structuredContent even on isError replies after listTools.
const errorResult = z.strictObject({
  error: z.strictObject({ code: z.string(), message: z.string() }),
});
function tool<T extends z.ZodObject>(
  name: keyof typeof outputs,
  description: string,
  schema: T,
  execute: (input: z.output<T>, requestId: string | number) => Promise<unknown>,
) {
  const inputSchema = z.toJSONSchema(schema, {
    io: "input",
  }) as Tool["inputSchema"];
  return {
    definition: {
      name,
      description,
      inputSchema,
      outputSchema: {
        ...z.toJSONSchema(z.union([outputs[name], errorResult]), {
          target: "draft-7",
        }),
        type: "object",
        // Required fields differ by branch. No key is common to both.
        required: [],
      } as Tool["outputSchema"],
    },
    run: (raw: unknown, id: string | number) => execute(schema.parse(raw), id),
  };
}
function result(value: unknown, isError = false) {
  const text = JSON.stringify(value);
  // Use the wire representation in both formats (dates become ISO strings).
  return {
    isError,
    content: [{ type: "text" as const, text }],
    structuredContent: JSON.parse(text) as Record<string, unknown>,
  };
}

export function createToolServer(actor: Actor, checkpoint?: Checkpoint) {
  const server = new Server(
    { name: "twiggy-genie", version: "1.0.0" },
    { capabilities: { tools: {} } },
  );
  const hours = config.ENFORCE_OPEN_HOURS;
  const orderRef = z.strictObject({ orderId: z.uuid() });
  const tools = [
    tool(
      "search_restaurants",
      "Find open restaurants serving compatible dishes. Prices in INR and ETA in minutes.",
      z.strictObject(filters),
      (input) => search(actor, { kind: "search" }, asQuery(input), hours),
    ),
    tool(
      "get_menu",
      "List compatible dishes for one restaurant.",
      z.strictObject({ ...filters, restaurantId: rid }),
      ({ restaurantId, ...query }) =>
        search(
          actor,
          { kind: "menu", id: restaurantId },
          asQuery(query),
          hours,
        ),
    ),
    tool(
      "add_to_cart",
      "Increment dish quantity. Use version to reject stale updates.",
      z.strictObject({
        dishId: did,
        quantity: z.int().min(1).max(99),
        version: z.int().nonnegative().optional(),
        budget: budget.optional(),
      }),
      (input) => cart(actor, { action: "add", ...input }, hours, checkpoint),
    ),
    tool(
      "view_cart",
      "Read current cart, totals and restrictions.",
      z.strictObject({}),
      () => cart(actor, { action: "read" }, hours),
    ),
    tool(
      "preview_order",
      "Review the cart and request human approval. Does not place an order.",
      z.strictObject({ budget: budget.optional() }),
      (input, id) => preview(server, actor, input, id),
    ),
    tool(
      "place_order",
      "Place a previously approved order. Retry with the same idempotency key.",
      z.strictObject({
        confirmationId: z.uuid(),
        idempotencyKey: z.string().min(1).max(128).regex(/^\S+$/),
      }),
      (input) => placeOrder(actor, input, hours),
    ),
    tool("track_order", "Track an order you own.", orderRef, ({ orderId }) =>
      trackOrder(actor, orderId),
    ),
    tool(
      "cancel_order",
      "Cancel an eligible order you own.",
      orderRef,
      ({ orderId }) => cancelOrder(actor, orderId, checkpoint),
    ),
  ];
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: tools.map((t) => t.definition),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }, extra) => {
    try {
      const selected = tools.find((t) => t.definition.name === params.name);
      if (!selected) throw new Failure(404, "TOOL_NOT_FOUND", "Unknown tool.");
      return result(
        await selected.run(params.arguments ?? {}, extra.requestId),
      );
    } catch (error) {
      const failure =
        error instanceof Failure
          ? error
          : error instanceof z.ZodError
            ? new Failure(400, "VALIDATION_ERROR", "Invalid tool parameters.")
            : new Failure(500, "INTERNAL_ERROR", "Unable to complete request.");
      return result(
        { error: { code: failure.code, message: failure.message } },
        true,
      );
    }
  });
  return server;
}
