import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMessage } from "../src/genie/language.js";
import { reconcileRead } from "../src/genie/reconcile.js";
import { interpretGemini } from "../src/genie/provider.js";
import type { State } from "../src/genie/contracts.js";

const state: State = { language: "en", candidates: [] };
describe("model interpretation trust boundary", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it("retains the user's ceiling when a model calls it a preference", () => {
    expect(
      reconcileRead(
        "show dosa under 350",
        { action: "search", language: "en", preferredPrice: 350 },
        state,
      ),
    ).toMatchObject({ action: "search", budget: 350 });
  });
  it("does not accept a dropped negation or resolve a stale selection", () => {
    const model = { action: "add", language: "en", ordinal: 1 } as const;
    expect(reconcileRead("don't add the first one", model, state)).toEqual({
      action: "clarify",
      language: "en",
    });
    expect(
      reconcileRead(
        "that sounded lovely",
        { ...model, action: "search" },
        { ...state, awaitingAdd: 2 },
      ),
    ).toEqual({ action: "clarify", language: "en" });
  });
  it("restores fee, ETA, Jain and allergy conditions independently of Gemini", () => {
    expect(
      reconcileRead(
        "Jain soup under 410 including delivery within 30 minutes without dairy",
        { action: "search", language: "en", query: "soup" },
        { ...state, filters: { maxEta: 25 } },
      ),
    ).toMatchObject({
      action: "search",
      budget: 410,
      includesFees: true,
      filters: { maxEta: 25 },
      diet: "jain",
      allergens: ["dairy"],
    });
  });
  it.each([
    "Gujarati food mein mirch kam chahiye, maa ke liye options dekh rahi hoon.",
    "Both bowls look similar. Put that one in my basket.",
  ])(
    "does not reinterpret discovery or ambiguous context as a cart edit",
    (text) => {
      expect(parseMessage(text)?.action).toBe("clarify");
    },
  );
  it.each([
    "under 300 or under 400",
    "under 12.50",
    "soup without soy and sesame",
    "under 200 but not including delivery",
    "do not add soup",
  ])("clarifies unresolved restrictions", (text) => {
    expect(
      reconcileRead(
        text,
        { action: "search", language: "en", query: "soup" },
        state,
      ),
    ).toEqual({ action: "clarify", language: "en" });
  });
  it.each([
    "{",
    '{"action":"search","language":"en","budget":499,"preferredPrice":500}',
    '{"action":"search","language":"en","privateFieldExample":true}',
  ])("rejects invalid output before tools", async (text) => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubEnv("GEMINI_MODEL", "test-model");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () =>
      Response.json({
        candidates: [{ finishReason: "STOP", content: { parts: [{ text }] } }],
      }),
    );
    await expect(
      interpretGemini("lunch ideas", state, new AbortController().signal),
    ).rejects.toMatchObject({ code: "INVALID_MODEL_OUTPUT" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(
      "privateFieldExample",
    );
  });
});
