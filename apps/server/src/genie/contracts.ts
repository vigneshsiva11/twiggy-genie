import { z } from "zod";
import {
  did,
  diet,
  budget,
  allergens,
} from "../../../../packages/contracts/src/index.js";
const language = z.enum(["en", "hi"]);
export const intentSchema = z.strictObject({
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
  lessSpicy: z.boolean().optional(),
  language,
});
export type Intent = z.infer<typeof intentSchema>;
export const stateSchema = z.object({
  language,
  query: z.string().max(100).optional(),
  budget: budget.optional(),
  candidates: z
    .array(
      z.object({
        id: did,
        name: z.string(),
        spice_level: z.number(),
        restaurant_id: z.string(),
        price: z.number(),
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
      expiresAt: z.string(),
      step: z.int(),
      steps: z.array(z.string()),
      instruction: z.string().optional(),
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
  text: string;
  state: State;
  intent: Intent;
  tool: (
    name: string,
    args: Record<string, unknown>,
  ) => Promise<Record<string, unknown>>;
  emit: (event: Event) => void;
};
