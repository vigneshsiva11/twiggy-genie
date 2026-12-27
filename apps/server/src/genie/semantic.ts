import { alternativeFrame, resolveAlternative } from "./alternative-frame.js";
import { compoundDiscovery } from "../../../../packages/contracts/src/compound-discovery.js";
import { Failure } from "../../../../packages/contracts/src/index.js";
import {
  intentSchema,
  pendingDiscoverySchema,
  type Intent,
  type State,
} from "./contracts.js";
import { spokenDiscovery } from "./spoken-discovery.js";
import { mealRead } from "./meal-read.js";
import { parseMessage } from "./language.js";
import { interpretGemini } from "./provider.js";
import { reconcileRead, reconcileCompound } from "./reconcile.js";
import { needsDiscoveryInterpretation } from "./routing.js";

export function pendingRead(i: Intent) {
  if (
    (i.action !== "search" &&
      !(
        i.action === "clarify" &&
        i.reviewDiscovery === "allergy" &&
        i.noAction &&
        i.uncertainFields?.includes("allergen")
      )) ||
    i.operation ||
    i.ordinal ||
    i.dishId ||
    (!i.query && !i.filters?.cuisine) ||
    i.uncertainFields?.some((k) => k !== "allergen")
  )
    return;
  const saved = pendingDiscoverySchema
    .strip()
    .safeParse({ ...i, action: "search", noAction: true });
  return saved.success ? saved.data : undefined;
}

export async function interpret(
  text: string,
  state: State,
  signal: AbortSignal,
  metrics: { tokens: number },
  voice: boolean,
  trace: (event: Record<string, unknown>) => void = () => {},
): Promise<Intent> {
  const read = mealRead(text);
  if (read) {
    trace({ stage: "route", route: "complete_meal" });
    return intentSchema.parse(read);
  }
  // service.ts blocks prior unresolved allergies before interpretation and marks
  // new mentions pending until the independently extracted exclusion is applied.
  const evidence = compoundDiscovery(text);
  const frame = !evidence ? alternativeFrame(text) : undefined;
  if (frame) {
    const grounded = intentSchema.parse(frame.intent);
    trace({
      stage: "semantic",
      route: "alternatives",
      ...frame.audit,
      action: grounded.action,
      dishes: [grounded.query, grounded.alternateQuery],
      eta: grounded.filters?.maxEta,
      cap: grounded.budget,
      soft: grounded.preferredPrice,
      fees: grounded.includesFees,
      preferences: grounded.preferences,
      exclusions: grounded.allergens?.length ?? 0,
      dietPresent: !!grounded.diet,
      uncertain: grounded.uncertainFields,
    });
    if (grounded.action !== "search") return grounded;
    if (state.awaitingAdd || state.replacementFor)
      return {
        action: "clarify",
        language: grounded.language,
        uncertainFields: ["reference"],
      };
    let model: Intent | undefined;
    if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
      const start = Date.now();
      try {
        const reply = await interpretGemini(text, state, signal);
        model = reply.intent;
        metrics.tokens = reply.tokens;
        trace({
          stage: "model",
          status: "ok",
          action: model.action,
          aligned:
            model.query === grounded.query &&
            model.alternateQuery === grounded.alternateQuery,
          ms: Date.now() - start,
        });
      } catch (error) {
        if (
          signal.aborted ||
          !(error instanceof Failure) ||
          error.code === "PRIVATE_INPUT"
        )
          throw error;
        trace({ stage: "model", status: error.code, ms: Date.now() - start });
      }
    } else trace({ stage: "model", status: "unconfigured" });
    return resolveAlternative(grounded, model);
  }
  const local: Intent | undefined = evidence ?? parseMessage(text);
  const fallback: Intent = evidence
    ? reconcileCompound(evidence, undefined, state)
    : (local ?? {
        action: "clarify",
        language: state.language,
      });
  const complex =
    (voice || !!evidence) &&
    !local?.operation &&
    !local?.ordinal &&
    !local?.dishId &&
    (!local || local.action === "search" || local.action === "clarify") &&
    (text.trim().split(/\s+/).length >= 10 ||
      !!local?.reviewDiscovery ||
      !!local?.uncertainFields?.length);
  const incomplete = !local || needsDiscoveryInterpretation(text, local);
  trace({
    stage: "route",
    route: evidence ? "compound" : complex || incomplete ? "semantic" : "local",
    complex,
    incomplete,
    action: local?.action,
  });
  if (!complex && !incomplete) return intentSchema.parse(fallback);
  const safeFallback: Intent =
    incomplete && !evidence
      ? { action: "clarify", language: fallback.language }
      : fallback;
  if (evidence && (state.awaitingAdd || state.replacementFor))
    return { action: "clarify", language: state.language };
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL)
    return safeFallback;
  try {
    const result = await interpretGemini(text, state, signal);
    metrics.tokens = result.tokens;
    const model = result.intent;
    if (evidence) {
      // The provider can identify the two alternatives, but has no authority
      // to turn future instructions into edits or relax a grounded limit.
      return reconcileCompound(evidence, model, state);
    }
    if (!complex)
      return model.uncertainFields?.length
        ? safeFallback
        : reconcileRead(text, model, state);
    // Remote suggestions cannot settle an allergy, choose an item for a
    // pending edit, or remove independently recognized constraints.
    if (local?.uncertainFields?.length || local?.reviewDiscovery === "allergy")
      return fallback;
    if (model.action !== "search" || model.uncertainFields?.length)
      return safeFallback;
    if (local?.reviewDiscovery === "dish" && model.query) {
      const grounded = spokenDiscovery(
        text.normalize("NFKC").toLowerCase().trim(),
        model.query,
      );
      if (
        grounded?.action === "search" &&
        grounded.query === model.query.toLowerCase().trim()
      )
        return intentSchema.parse(grounded);
      return safeFallback;
    }
    const validated = reconcileRead(text, model, state);
    if (validated.action !== "search") return safeFallback;
    const query = validated.query?.toLowerCase().trim();
    const original = text.toLowerCase().split(/[^\p{L}\p{M}\d]+/u);
    if (
      query &&
      (!query.split(/\s+/).every((word) => original.includes(word)) ||
        /\b(array|your|can|looking|please|within|would|mujhe|dikhao|chahiye)\b/.test(
          query,
        ))
    )
      return safeFallback;
    if (local?.action === "search") {
      // A model can trim a noisy query but cannot substitute a different dish.
      const words = local.query?.toLowerCase().split(/\s+/);
      if (
        query &&
        words &&
        query.split(/\s+/).every((w) => words.includes(w)) &&
        words.every(
          (w) =>
            query.split(/\s+/).includes(w) ||
            /^(?:array|your|please|can|looking|would|mujhe|dikhao|chahiye)$/.test(
              w,
            ),
        )
      )
        return { ...local, query, noAction: true };
      return safeFallback;
    }
    if (/[\u0900-\u097f]/u.test(text) || !incomplete || !query)
      return safeFallback;
    return { ...validated, noAction: true };
  } catch (e) {
    if (
      signal.aborted ||
      !complex ||
      !(e instanceof Failure) ||
      e.code === "PRIVATE_INPUT"
    )
      throw e;
    return safeFallback;
  }
}
