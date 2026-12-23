import { Failure } from "../../../../packages/contracts/src/index.js";
import {
  tighten,
  type Actor,
} from "../../../../packages/commerce/src/context.js";
import { connectTools } from "./adapter.js";
import { interpretGemini } from "./provider.js";
import { parseMessage } from "./language.js";
import { orchestrate } from "./orchestrator.js";
import {
  intentSchema,
  eventSchema,
  type Event,
  type State,
  type Intent,
} from "./contracts.js";
import { confirm, explicit, prompt } from "./confirmation.js";
import {
  checkpointFor,
  reserve,
  finish,
  type Message,
} from "./conversations.js";

type Metrics = { duration_ms: number; tokens: number; tool_count: number };
async function interpret(
  text: string,
  state: State,
  signal: AbortSignal,
  metrics: Metrics,
): Promise<Intent> {
  const local = parseMessage(text);
  if (local) return intentSchema.parse(local);
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL)
    return { action: "clarify", language: state.language };
  const result = await interpretGemini(text, state, signal);
  metrics.tokens = result.tokens;
  // Only literal, deterministic commands can authorize writes. A novel model
  // interpretation can surface options for the user to select in a later turn.
  const intent = intentSchema.parse(result.intent);
  // Clarifications may carry ordinal selections in the local parser. Keep
  // model-generated fields out of that write-capable path entirely.
  if (
    intent.operation ||
    !["search", "cart", "track"].includes(intent.action) ||
    (intent.includesFees && !intent.budget && intent.action === "search") ||
    (intent.preferredDish && !/\b(?:preferably|i prefer)\b/i.test(text))
  )
    return { action: "clarify", language: intent.language };
  return intent;
}
async function respond(
  actor: Actor,
  message: Message,
  state: State,
  signal: AbortSignal,
  checkpoint: ReturnType<typeof checkpointFor>,
  emit: (event: Event) => void,
  metrics: Metrics,
) {
  signal.throwIfAborted();
  if (message.confirmationId || explicit.test(message.text)) {
    const result = await confirm(actor, message, state, signal, checkpoint);
    if (result.type === "message_completed")
      emit({ type: "cart_updated", data: { items: [], total_rupees: 0 } });
    emit(result);
    return;
  }
  // Any unrelated turn breaks the link to a previous preview.
  delete state.pending;
  const intent = await interpret(message.text, state, signal, metrics);
  signal.throwIfAborted();
  if (
    intent.action !== "clarify" &&
    (intent.allergens?.length || intent.diet || intent.budget)
  ) {
    await tighten(actor, {
      allergens: intent.allergens,
      diet: intent.diet,
      budget: intent.budget,
      requireFeeQuote: Boolean(intent.budget && intent.includesFees),
    });
  }
  const tools = await connectTools(actor, signal, checkpoint);
  try {
    await orchestrate({
      intent,
      state,
      text: message.text,
      emit: (event) => {
        if (event.type !== "confirmation_required") return emit(event);
        // The MCP terminal fallback instructions are irrelevant to this trusted chat.
        const preview = event.data as Record<string, unknown>;
        const { items, delivery, restaurantId, total_rupees, warnings } =
          preview;
        emit(
          prompt(state, {
            items,
            delivery,
            restaurantId,
            total_rupees,
            warnings,
          }),
        );
      },
      tool: async (name, args) => {
        signal.throwIfAborted();
        metrics.tool_count++;
        emit({ type: "tool_started", data: { name } });
        const start = Date.now();
        const result = await tools.call(name, args);
        emit({
          type: "tool_completed",
          data: { name, durationMs: Date.now() - start },
        });
        return result;
      },
    });
  } finally {
    await tools.close();
  }
}

export async function runTurn(
  actor: Actor,
  id: string,
  message: Message,
  signal: AbortSignal,
  send: (event: Event) => void,
) {
  const started = Date.now();
  const metrics = { duration_ms: 0, tokens: 0, tool_count: 0 };
  const reservation = await reserve(actor, id, message);
  if (reservation.replay) {
    for (const event of reservation.replay) send(event);
    return;
  }
  const state = reservation.state;
  const events: Event[] = [];
  let streamed = 0;
  function emit(input: Event) {
    const event = eventSchema.parse(input);
    events.push(event);
    // Send progress immediately. Publish results only after durable state commits.
    if (
      ["message_started", "tool_started", "tool_completed"].includes(event.type)
    ) {
      send(event);
      streamed++;
    }
  }
  emit({ type: "message_started", data: { messageId: message.messageId } });
  try {
    await respond(
      actor,
      message,
      state,
      signal,
      checkpointFor(actor, id, message.messageId, state),
      emit,
      metrics,
    );
  } catch (error) {
    delete state.pending;
    const failure = signal.aborted
      ? new Failure(
          499,
          "CANCELLED",
          "Turn interrupted. Check current cart and order status.",
        )
      : error instanceof Failure
        ? error
        : new Failure(500, "GENIE_ERROR", "Unable to complete this request.");
    emit({
      type: "error",
      text: failure.message,
      data: { code: failure.code },
    });
  }
  metrics.duration_ms = Date.now() - started;
  const committed = await finish(
    actor,
    id,
    message.messageId,
    state,
    events,
    metrics,
  );
  for (const event of committed.slice(committed === events ? streamed : 1))
    send(event);
}
