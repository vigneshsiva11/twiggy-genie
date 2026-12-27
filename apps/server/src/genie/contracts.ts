import { z } from "zod";
import {
  did,
  city,
  rid,
  diet,
  budget,
  allergens,
} from "../../../../packages/contracts/src/index.js";
const language = z.enum(["en", "hi"]);
const constraints = z.strictObject({
  city: city.optional(),
  cuisine: z.string().min(1).max(80).optional(),
  minRestaurantRating: z.number().min(0).max(5).optional(),
  maxEta: budget.optional(),
  minSpice: z.int().min(0).max(5).optional(),
  maxSpice: z.int().min(0).max(5).optional(),
  maxPrice: budget.optional(),
  excludeRestaurant: rid.optional(),
  exactName: z.string().max(100).optional(),
});
export const uncertainty = z.enum([
  "dish",
  "allergen",
  "diet",
  "budget",
  "fees",
  "eta",
  "quantity",
  "action",
  "reference",
]);
export const intentSchema = z.strictObject({
  preferences: z
    .strictObject({
      spice: z.enum(["mild", "medium", "hot"]).optional(),
      cuisine: z.string().max(40).optional(),
      etaFrom: z.int().positive().optional(),
    })
    .optional(),
  uncertainFields: z.array(uncertainty).max(9).optional(),
  noAction: z.boolean().optional(),
  preferFast: z.boolean().optional(),
  reviewDiscovery: z
    .enum(["constraints", "allergy", "dish", "ingredients"])
    .optional(),
  includesFees: z.boolean().optional(),
  preferredPrice: budget.optional(),
  alternateQuery: z.string().min(1).max(60).optional(),
  preferredDish: z.boolean().optional(),
  action: z.enum([
    "search",
    "add",
    "set",
    "remove",
    "replace",
    "cart",
    "preview",
    "track",
    "cancel",
    "restrict",
    "clarify",
  ]),
  query: z.string().trim().min(1).max(100).optional(),
  dishId: did.optional(),
  quantity: z.int().min(1).max(99).optional(),
  budget: budget.optional(),
  diet: diet.optional(),
  allergens: allergens.optional(),
  ordinal: z.int().min(1).max(150).optional(),
  filters: constraints.optional(),
  operation: z
    .enum([
      "decrease",
      "portionSelection",
      "previousItem",
      "undo",
      "cheaper",
      "milder",
      "elsewhere",
      "eta",
      "menu",
      "reselect",
      "negative",
    ])
    .optional(),
  lessSpicy: z.boolean().optional(),
  language,
});
export type Intent = z.infer<typeof intentSchema>;
// Only this projection can cross the clarification boundary. No operation,
// dish ID, ordinal, replacement, payment or confirmation can be resumed.
export const pendingDiscoverySchema = intentSchema
  .pick({
    language: true,
    query: true,
    filters: true,
    diet: true,
    allergens: true,
    budget: true,
    preferredPrice: true,
    preferredDish: true,
    alternateQuery: true,
    includesFees: true,
    preferFast: true,
    quantity: true,
  })
  .extend({ action: z.literal("search"), noAction: z.literal(true) });
export const stateSchema = z.object({
  requestBudget: budget.optional(),
  pendingDiscovery: pendingDiscoverySchema.optional(),
  dishCorrection: z
    .object({
      read: pendingDiscoverySchema.extend({
        preferences: intentSchema.shape.preferences,
      }),
      until: z.number(),
    })
    .optional(),
  unresolvedAllergy: z.boolean().optional(),
  includesFees: z.boolean().optional(),
  language,
  query: z.string().max(100).optional(),
  budget: budget.optional(),
  filters: constraints.optional(),
  undo: z
    .strictObject({
      cartId: z.string(),
      version: z.int(),
      id: did,
      quantity: z.int().nonnegative(),
    })
    .optional(),
  candidates: z
    .array(
      z.object({
        id: did,
        name: z.string(),
        spice_level: z.number(),
        restaurant_id: z.string(),
        restaurant_name: z.string().optional(),
        price: z.number(),
        city: city.optional(),
        eta_minutes: z.number().optional(),
        delivery_fee_rupees: z.int().nullable().optional(),
        quoted_quantity: z.int().optional(),
        delivered_total_rupees: z.int().nullable().optional(),
      }),
    )
    .max(150),
  awaitingAdd: z.int().min(1).max(99).optional(),
  focus: did.optional(),
  orderId: z.uuid().optional(),
  replacementFor: did.optional(),
  pending: z
    .object({
      confirmationId: z.uuid(),
      total: z.number(),
      cartVersion: z.int().optional(),
      addressId: z.uuid().optional(),
      expiresAt: z.string(),
      step: z.int(),
      steps: z.array(z.string()),
      instruction: z.string().optional(),
      voiceChallenge: z.uuid().optional(),
    })
    .optional(),
});
export type State = z.infer<typeof stateSchema>;
export const eventSchema = z.strictObject({
  type: z.enum([
    "message_started",
    "tool_started",
    "tool_completed",
    "cart_updated",
    "clarification_required",
    "confirmation_required",
    "message_completed",
    "error",
  ]),
  text: z.string().optional(),
  data: z.unknown().optional(),
});
export type Event = z.infer<typeof eventSchema>;
export type Context = {
  voice?: boolean;
  addressRequired?: boolean;
  text: string;
  state: State;
  intent: Intent;
  tool: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
  emit: (event: Event) => void;
};
