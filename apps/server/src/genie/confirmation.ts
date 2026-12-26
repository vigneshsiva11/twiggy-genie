import { voiceDecision } from "../../../../packages/contracts/src/voice.js";
import { randomUUID, randomInt } from "node:crypto";
import {
  approveOrder,
  placeOrder,
} from "../../../../packages/commerce/src/orders/checkout.js";
import type {
  Actor,
  Checkpoint,
} from "../../../../packages/commerce/src/context.js";
import type { Message } from "./conversations.js";
import type { Event, State } from "./contracts.js";
import { config } from "../config/index.js";

export function prompt(state: State, data: unknown, voice = false): Event {
  const pending = state.pending!;
  const step = pending.step;
  const instruction =
    step === 0
      ? state.language === "hi"
        ? "Order confirm karo"
        : "Yes, confirm"
      : pending.steps[step] + " " + randomInt(100000, 1000000);
  pending.instruction = instruction;
  pending.voiceChallenge = voice && step === 0 ? randomUUID() : undefined;
  return {
    type: "confirmation_required",
    text:
      state.language === "hi"
        ? "Order check karke yeh type karein: " + instruction
        : "Review this order and type " + instruction,
    data: {
      preview: data,
      voiceChallenge: pending.voiceChallenge,
      confirmationId: pending.confirmationId,
      total: pending.total,
      step,
      expiresAt: pending.expiresAt,
      instruction,
    },
  };
}
export const explicit =
  /^(?:yes,?\s+confirm|confirm (?:my )?order|order confirm karo)[.!]?$/i;
// First-step voice requires a separate preview challenge. No model call
// or tool output can supply an approval. Each extra step has a fresh challenge.
export async function confirm(
  actor: Actor,
  message: Message,
  state: State,
  signal: AbortSignal,
  checkpoint: Checkpoint,
): Promise<Event> {
  const pending = state.pending;
  const hi = state.language === "hi";
  const voice =
    message.source === "voice" &&
    pending?.step === 0 &&
    !!pending.voiceChallenge &&
    pending.voiceChallenge === message.voiceChallenge &&
    pending.confirmationId === message.confirmationId;
  if (voice && voiceDecision(message.text) === "reject") {
    delete state.pending;
    return {
      type: "message_completed",
      text: "Preview dismissed. No order placed. Your cart is unchanged.",
    };
  }
  if (
    !pending ||
    (message.source !== "typed" && !voice) ||
    message.confirmationId !== pending.confirmationId ||
    !(pending.step === 0
      ? voice
        ? voiceDecision(message.text) === "approve"
        : explicit.test(message.text)
      : message.text === pending.instruction)
  ) {
    return {
      type: "clarification_required",
      text: !pending
        ? "No active preview. Request an order preview first. No order placed."
        : hi
          ? "Order place nahi hua. Preview dekh kar sahi response type karein."
          : "No order placed. Review the current preview and type its exact response.",
    };
  }
  signal.throwIfAborted();
  const hours = config.ENFORCE_OPEN_HOURS;
  const result = await approveOrder(
    actor,
    pending.confirmationId,
    pending.steps[pending.step],
    hours,
    pending.step,
  );
  pending.step = result.approvalsReceived;
  if (!result.approved)
    return prompt(state, { warnings: pending.steps.slice(pending.step) });
  // Approval is now committed. Finish atomically even if the response stream closes.
  const receipt = await placeOrder(
    actor,
    {
      confirmationId: pending.confirmationId,
      idempotencyKey: "genie-" + pending.confirmationId,
    },
    hours,
    checkpoint,
  );
  state.orderId = receipt.orderId;
  delete state.pending;
  delete state.focus;
  delete state.replacementFor;
  state.candidates = [];
  return {
    type: "message_completed",
    text: hi ? "Order place ho gaya." : "Order placed.",
    data: receipt,
  };
}
