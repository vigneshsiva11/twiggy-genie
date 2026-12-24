import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { call, fresh } from "../helpers.js";
import * as adapter from "../../apps/server/src/genie/adapter.js";
import { parseMessage } from "../../apps/server/src/genie/language.js";
import { pool } from "../../packages/database/src/client.js";
import { cases } from "../../evaluation/interpretation-cases.mjs";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  [
    1,
    {
      action: "search",
      language: "en",
      query: "wrap",
      filters: { maxEta: 22 },
    },
    { q: "wrap", maxEta: 22, deliveryOnly: true },
  ],
  [
    5,
    {
      action: "search",
      language: "en",
      query: "cutlets",
      allergens: ["peanut"],
    },
    { q: "cutlets", deliveryOnly: false },
  ],
  [
    21,
    {
      action: "search",
      language: "hi",
      query: "Sandwich",
      budget: 365,
      includesFees: true,
    },
    { q: "Sandwich", maxPrice: 365, deliveryOnly: false },
  ],
  [
    25,
    {
      action: "search",
      language: "hi",
      query: "veg pulao",
      diet: "veg",
      filters: { maxEta: 28 },
    },
    { q: "pulao", maxEta: 28, deliveryOnly: true },
  ],
] as const)(
  "traces case %s through authenticated Genie and real MCP",
  async (id, intent, expected) => {
    const scenario = cases.find((c) => c.id === id)!;
    const token = await fresh({ diet: "veg", budget: 800 });
    const prefix = "genie/conversations";
    const { conversationId } = (
      await call(token, prefix, "post", {}).expect(201)
    ).body;
    vi.stubEnv("GEMINI_API_KEY", randomUUID());
    vi.stubEnv("GEMINI_MODEL", "fixture");
    const generate = vi.fn(async () =>
      Response.json({
        candidates: [
          {
            finishReason: "STOP",
            content: { parts: [{ text: JSON.stringify(intent) }] },
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", generate);
    const calls: unknown[] = [];
    const connect = adapter.connectTools;
    vi.spyOn(adapter, "connectTools").mockImplementation(async (...input) => {
      const sdk = await connect(...input);
      return {
        ...sdk,
        call: async (name, args) => {
          calls.push({ name, args });
          return sdk.call(name, args);
        },
      };
    });
    const stream = await call(
      token,
      prefix + "/" + conversationId + "/messages",
      "post",
      { text: scenario.text, messageId: randomUUID(), source: "typed" },
    ).expect(200);
    const final = stream.text
      .split("\n")
      .filter((line: string) => line.startsWith("data: "))
      .map((line: string) => JSON.parse(line.slice(6)))
      .at(-1);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([{ name: "search_restaurants", args: expected }]);
    expect(final.type).toBe("message_completed");
    expect((await call(token, "cart").expect(200)).body.items).toEqual([]);
    const other = await fresh();
    await call(other, prefix + "/" + conversationId + "/messages", "post", {
      text: "Show dosa",
      messageId: randomUUID(),
    }).expect(404);
    if (process.env.CATALOG_TRACE === "yes") {
      const { rows } = await pool.query(
        "select count(*)::int as count from dishes where name ilike $1",
        ["%" + expected.q + "%"],
      );
      console.log(
        JSON.stringify({
          id,
          local: parseMessage(scenario.text),
          modelFixture: intent,
          calls,
          unfilteredDishNames: rows[0].count,
          choices: final.data?.choices?.length,
          response: final.text,
        }),
      );
    }
  },
);
