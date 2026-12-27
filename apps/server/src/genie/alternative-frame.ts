import { intentSchema, type Intent } from "./contracts.js";
export { alternativeFrame } from "../../../../packages/contracts/src/alternative-frame.js";
export function resolveAlternative(
  evidence: Intent,
  model: Intent | undefined,
): Intent {
  if (evidence.action !== "search") return evidence;
  const result = evidence;
  // Optional ranking hints may only refine a matching read. Never merge
  // remote prices, approval, quantities, mutations or ungrounded searches.
  if (
    model?.action !== "search" ||
    model.operation ||
    model.quantity ||
    model.ordinal ||
    model.dishId ||
    model.uncertainFields?.length ||
    model.query?.toLowerCase() !== result.query ||
    model.alternateQuery?.toLowerCase() !== result.alternateQuery
  )
    return result;
  return intentSchema.parse({
    ...result,
    language: model.language,
  });
}
