import {
  catalogTerm,
  correctionAnchor,
  normalizeSlots,
} from "../../../../packages/contracts/src/alternative-frame.js";
import { Failure, allergen } from "../../../../packages/contracts/src/index.js";
import {
  tighten,
  type Actor,
} from "../../../../packages/commerce/src/context.js";
import { connectTools } from "./adapter.js";
import { interpret, pendingRead } from "./semantic.js";
import { parseMessage } from "./language.js";
import { orchestrate } from "./orchestrator.js";
import {
  eventSchema,
  type Event,
  type State,
  type Intent,
} from "./contracts.js";
import { voiceDecision } from "../../../../packages/contracts/src/voice.js";
import { confirm, explicit, prompt } from "./confirmation.js";
import {
  checkpointFor,
  reserve,
  finish,
  type Message,
} from "./conversations.js";

type Metrics = { duration_ms: number; tokens: number; tool_count: number };
async function respond(
  actor: Actor,
  message: Message,
  state: State,
  signal: AbortSignal,
  checkpoint: ReturnType<typeof checkpointFor>,
  emit: (event: Event) => void,
  metrics: Metrics,
  trace: (event: Record<string, unknown>) => void,
) {
  signal.throwIfAborted();
  // Preserve uncertainty across turns, including provider errors. Never send
  // a pending confirmation or an arbitrary model guess through this gate.
  const text = message.text.normalize("NFKC").toLowerCase();
  const correction = state.dishCorrection;
  delete state.dishCorrection;
  const suspect =
    /से\s+अर्जी|\bse arji\b|(?:मुझे|मुझको|mujhe)\s+\S+\s+(?:एनर्जी|energy)\s+(?:है|hai)/iu.test(
      text,
    );
  const suspiciousBinding =
    /\bi(?: am|[’']m) (?!allergic\b)[a-z]{2,12} to (?:peanuts?|nuts?|soy|dairy|gluten|eggs?|shellfish)\b/i;
  const mentionsAllergy = suspect || /एलर्जी|एलर्जि|\ballerg\w*\b/iu.test(text);
  function askAllergy() {
    state.unresolvedAllergy = true;
    delete state.pending;
    delete state.awaitingAdd;
    delete state.replacementFor;
    delete state.focus;
    state.candidates = [];
    emit({
      type: "clarification_required",
      text:
        (state.pendingDiscovery
          ? "Saved search: " +
            [
              state.pendingDiscovery.diet,
              state.pendingDiscovery.query,
              state.pendingDiscovery.filters?.cuisine,
              state.pendingDiscovery.budget &&
                "≤₹" + state.pendingDiscovery.budget,
            ]
              .filter(Boolean)
              .join(" ") +
            ". "
          : "") +
        (/[\u0900-\u097f]|\b(?:mujhe|hai)\b/u.test(text)
          ? "Kis ingredient se allergy hai? Ingredient ka naam aur ‘एलर्जी है’ boliye. Tab tak search aur order roke hain. Cart nahi badla."
          : "Which ingredient are you allergic to? Say ‘I am allergic to’ followed by the ingredient. Search and ordering are paused. Cart unchanged."),
    });
  }
  if (suspiciousBinding.test(text)) {
    const read = parseMessage(
      text
        .replace(/^i am looking for /, "find ")
        .replace(/show me the available options[.!?]?$/, "")
        .replace(suspiciousBinding, " ")
        .replace(/\band need delivery within\b/, "within")
        .replace(/\s+/g, " "),
    );
    state.pendingDiscovery =
      read && !message.confirmationId ? pendingRead(read) : undefined;
    return askAllergy();
  }
  let resumed: Intent | undefined;
  let confirmed = "";
  if (state.unresolvedAllergy || suspect) {
    const ingredient = allergen.safeParse(
      text.trim().replace(/^(?:peanuts|पीनट|मूंगफली)[.!?।]?$/, "peanut"),
    );
    const answer = parseMessage(text);
    const confirmedAllergens = ingredient.success
      ? [ingredient.data]
      : answer?.action === "restrict" && mentionsAllergy
        ? answer.allergens
        : undefined;
    if (!suspect && confirmedAllergens?.length && !message.confirmationId) {
      await tighten(actor, { allergens: confirmedAllergens });
      delete state.unresolvedAllergy;
      confirmed =
        "Confirmed exclusion: " + confirmedAllergens.join(", ") + ". ";
      resumed = state.pendingDiscovery;
      delete state.pendingDiscovery;
      if (!resumed) {
        emit({
          type: "message_completed",
          text: confirmed + "Please repeat your food request. Cart unchanged.",
        });
        return;
      }
      resumed = {
        ...resumed,
        allergens: [
          ...new Set([...(resumed.allergens ?? []), ...confirmedAllergens]),
        ],
      };
    } else {
      if (
        !message.confirmationId &&
        !suspect &&
        answer?.action === "cart" &&
        !answer.operation
      ) {
        // Leave the suspended discovery untouched for informational reads.
        resumed = answer;
      } else {
        if (
          !message.confirmationId &&
          !suspect &&
          answer?.action === "search"
        ) {
          state.pendingDiscovery = pendingRead(answer);
        } else if (
          suspect ||
          message.confirmationId ||
          /(?:चाहिए|दिखाओ|\b(?:show|find|suggest|dikhao|chahiye|instead|cancel|forget|stop)\b)/u.test(
            text,
          ) ||
          answer?.operation ||
          (answer && answer.action !== "clarify")
        )
          delete state.pendingDiscovery;
        return askAllergy();
      }
    }
  }
  if (mentionsAllergy && !resumed) state.unresolvedAllergy = true;
  if (
    message.confirmationId ||
    message.voiceChallenge ||
    explicit.test(message.text) ||
    voiceDecision(message.text) === "approve" ||
    (state.pending && voiceDecision(message.text) === "reject")
  ) {
    if (mentionsAllergy) return askAllergy();
    const result = await confirm(actor, message, state, signal, checkpoint);
    if (
      result.type === "message_completed" &&
      (result.data as { status?: string } | undefined)?.status === "PLACED"
    )
      emit({ type: "cart_updated", data: { items: [], total_rupees: 0 } });
    emit(result);
    return;
  }
  // Any unrelated turn breaks the link to a previous preview.
  delete state.pending;
  // Only an explicit grounded dish selection can resume a previously failed read.
  // All other turns consume the prompt, including approval and allergy turns.
  const canRepair =
    !resumed &&
    !mentionsAllergy &&
    !state.unresolvedAllergy &&
    !state.awaitingAdd &&
    !state.replacementFor;
  if (
    canRepair &&
    correction &&
    correction.until > Date.now() &&
    /^[\p{L}\p{M}\s]+[.!?।]?$/u.test(text.trim())
  ) {
    const words = normalizeSlots(text);
    const [first, join, second] = words;
    // A speaker may narrow the request to one of the two heard names.
    // No extra numbers, exclusions, changes to diet or action words.
    const selected = words.at(-1);
    if (
      correction.read.alternateQuery &&
      selected &&
      [correction.read.query, correction.read.alternateQuery].includes(
        selected,
      ) &&
      words
        .slice(0, -1)
        .every((v) =>
          [
            "i",
            "told",
            "said",
            "meant",
            "only",
            "just",
            "please",
            correction.read.diet,
          ].includes(v),
        )
    ) {
      resumed = {
        ...correction.read,
        query: selected,
        alternateQuery: undefined,
      };
    }
    if (
      words.length === 3 &&
      first === correction.read.query &&
      catalogTerm(second) &&
      first !== second &&
      ["or", "aur", "और", "and"].includes(join)
    ) {
      resumed = { ...correction.read, alternateQuery: second };
    }
  }
  let intent: Intent;
  try {
    intent =
      resumed ??
      (await interpret(
        message.text,
        state,
        signal,
        metrics,
        message.source === "voice",
        trace,
      ));
  } catch (error) {
    if (
      mentionsAllergy &&
      !signal.aborted &&
      error instanceof Failure &&
      error.code.startsWith("MODEL_")
    )
      return askAllergy();
    throw error;
  }
  if (
    canRepair &&
    !resumed &&
    intent.action === "clarify" &&
    !intent.uncertainFields?.length &&
    !intent.reviewDiscovery &&
    !intent.operation &&
    !state.candidates.length
  ) {
    const anchor = correctionAnchor(text);
    const read = anchor && pendingRead({ ...anchor, action: "search" });
    if (read) {
      state.dishCorrection = {
        read: { ...read, preferences: anchor?.preferences },
        until: Date.now() + 120000,
      };
      emit({
        type: "clarification_required",
        text: `I heard ${read.query}${read.alternateQuery ? " and " + read.alternateQuery + ". Say one name for just that dish" : ""}. Say both dishes with “or” between them to search within ${read.filters?.maxEta} minutes and ₹${read.budget} including delivery. Cart unchanged.`,
      });
      return;
    }
  }
  trace({
    stage: "reconciled",
    action: intent.action,
    noAction: intent.noAction,
    cap: intent.budget,
    maxEta: intent.filters?.maxEta,
    missing: intent.uncertainFields,
  });
  if (intent.uncertainFields?.includes("allergen")) {
    if (intent.allergens?.length)
      await tighten(actor, { allergens: intent.allergens });
    state.pendingDiscovery = pendingRead(intent);
    return askAllergy();
  }
  // A deterministic partial read can bind an explicit restriction without
  // authorizing any action. Never rely on model fields for this exception.
  if (
    mentionsAllergy &&
    intent.action === "clarify" &&
    intent.reviewDiscovery &&
    intent.allergens?.length
  ) {
    const local = parseMessage(text);
    if (
      local?.action === "clarify" &&
      local.reviewDiscovery &&
      local.allergens?.length
    ) {
      await tighten(actor, { allergens: local.allergens });
      delete state.unresolvedAllergy;
      emit({
        type: "clarification_required",
        text:
          "Excluded " +
          local.allergens.join(", ") +
          ". " +
          (local.reviewDiscovery === "dish"
            ? "Kaunsi dish chahiye?"
            : "Dish, budget aur delivery time check karke dobara bhejein.") +
          " Cart unchanged.",
      });
      return;
    }
  }
  if (
    mentionsAllergy &&
    (intent.action === "clarify" || !intent.allergens?.length)
  )
    return askAllergy();
  signal.throwIfAborted();
  if (
    intent.action !== "clarify" &&
    (intent.allergens?.length || intent.diet || intent.budget)
  ) {
    const applied = await tighten(actor, {
      allergens: intent.allergens,
      diet: intent.diet,
      budget: intent.budget,
      requireFeeQuote: Boolean(intent.budget && intent.includesFees),
    });
    if (intent.budget) state.requestBudget = intent.budget;
    if (applied.hard_budget_rupees) state.budget = applied.hard_budget_rupees;
    if (applied.require_fee_quote) state.includesFees = true;
    if (intent.action === "search") {
      if (intent.budget && state.budget && intent.budget > state.budget)
        confirmed +=
          "Requested ceiling ₹" +
          intent.budget +
          ". Earlier hard session limit ₹" +
          state.budget +
          " still applies. ";
      if (intent.diet && applied.diet_restriction !== intent.diet)
        confirmed +=
          "Earlier " +
          applied.diet_restriction +
          " restriction still applies. ";
    }
  }
  if (mentionsAllergy) delete state.unresolvedAllergy;
  const tools = await connectTools(actor, signal, checkpoint);
  try {
    await orchestrate({
      voice: message.source === "voice",
      intent,
      state,
      text: message.text,
      emit: (event) => {
        if (
          (event.type === "message_completed" ||
            event.type === "clarification_required") &&
          confirmed
        )
          return emit({ ...event, text: confirmed + (event.text ?? "") });
        if (event.type !== "confirmation_required") return emit(event);
        // The MCP terminal fallback instructions are irrelevant to this trusted chat.
        const preview = event.data as Record<string, unknown>;
        const {
          items,
          delivery,
          restaurantId,
          total_rupees,
          warnings,
          restaurant_name,
          eta_minutes,
          subtotal_rupees,
          delivery_fee_rupees,
          currency,
          profile_budget_rupees,
          hard_budget_rupees,
        } = preview;
        emit(
          prompt(
            state,
            {
              items,
              delivery,
              restaurantId,
              restaurant_name,
              eta_minutes,
              subtotal_rupees,
              delivery_fee_rupees,
              currency,
              profile_budget_rupees,
              hard_budget_rupees,
              total_rupees,
              warnings,
            },
            message.source === "voice",
          ),
        );
      },
      tool: async (name, args) => {
        signal.throwIfAborted();
        metrics.tool_count++;
        const q = catalogTerm(args.q);
        trace({
          stage: "tool",
          name,
          ...(name === "search_restaurants"
            ? {
                q,
                maxEta: args.maxEta,
                maxPrice: args.maxPrice,
                deliveryOnly: args.deliveryOnly,
              }
            : {}),
        });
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
  const trace = (event: Record<string, unknown>) => {
    if (
      process.env.NODE_ENV === "production" ||
      process.env.GENIE_TRACE === "1"
    )
      console.info(
        JSON.stringify({
          event: "genie_turn",
          correlation: message.messageId,
          ...event,
        }),
      );
  };
  const started = Date.now();
  const metrics = { duration_ms: 0, tokens: 0, tool_count: 0 };
  const reservation = await reserve(actor, id, message);
  if (reservation.replay) {
    for (const event of reservation.replay) send(event);
    return;
  }
  const state = reservation.state;
  trace({
    stage: "input",
    source: message.source ?? "typed",
    length: message.text.normalize("NFKC").length,
    priorLimit: state.budget,
    pending: !!state.pending,
    suspended: !!state.pendingDiscovery,
    blocked: !!state.unresolvedAllergy,
    priorEta: state.filters?.maxEta,
    confidence: "not_transmitted",
    model: process.env.GEMINI_MODEL?.match(/^gemini-[a-z0-9.-]{1,40}$/)?.[0],
    deadlineMs: 20000,
  });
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
      trace,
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
  trace({
    stage: "complete",
    classification: committed.at(-1)?.type,
    ...metrics,
  });
  for (const event of committed.slice(committed === events ? streamed : 1))
    send(event);
}
