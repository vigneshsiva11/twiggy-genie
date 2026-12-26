import type { Intent } from "./contracts.js";

export function needsDiscoveryInterpretation(text: string, intent: Intent) {
  if (
    intent.reviewDiscovery ||
    intent.operation ||
    intent.ordinal ||
    intent.dishId
  )
    return false;
  if (intent.action === "search")
    return /[.!?]\s+\S|\b(?:could|would|meeting|leaves|reaches|at most)\b/i.test(
      intent.query ?? "",
    );
  return (
    intent.action === "clarify" &&
    /\b(?:show|find|suggest|recommend|see|options|dikhao|chahiye|mujhe|milegi|dekhna)\b/i.test(
      text,
    ) &&
    !/\b(?:add|put|remove|replace|cancel|checkout|approve|confirm|quantity|daalo|hatao|badlo|place)\b/i.test(
      text,
    )
  );
}
