import type { Intent, State } from "../apps/server/src/genie/contracts.js";

export const cases: {
  id: number;
  language: Intent["language"];
  text: string;
  expected: Partial<Intent>;
  context: Partial<State>;
}[];
