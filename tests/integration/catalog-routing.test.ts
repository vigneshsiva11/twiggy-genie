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
    { q: "Sandwich", maxPrice: 365, deliveryOnly: true },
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

it.each([
  [
    "I need dinner before my class in thirty minutes. Show vegetarian idli under four hundred rupees including delivery and leave my cart unchanged.",
    { q: "idli", maxEta: 30, maxPrice: 400, deliveryOnly: true },
  ],
  [
    "Mujhe lunch ke liye vegetarian pulao chahiye. Peanut se allergy hai. Delivery ke saath maximum budget five hundred rupees hai. Cart mein add mat karo.",
    { q: "pulao", maxPrice: 500, deliveryOnly: true },
  ],
  [
    "मुझे आज रात के खाने के लिए शाकाहारी डोसा चाहिए। मुझे मूंगफली से एलर्जी है। डिलीवरी के साथ अधिकतम बजट तीन सौ रुपये है।",
    { q: "dosa", maxPrice: 300, deliveryOnly: true },
  ],
  [
    "मुझे शाकाहारी पुलाव चाहिए जो बीस मिनट के अंदर मिल जाए। डिलीवरी के साथ अधिकतम बजट चार सौ पचास रुपये है।",
    { q: "pulao", maxPrice: 450, maxEta: 20, deliveryOnly: true },
  ],
] as const)(
  "keeps spoken read constraints across sentence boundaries %s",
  async (text, expected) => {
    vi.stubEnv("GEMINI_API_KEY", undefined);
    const token = await fresh({ diet: "veg", budget: 800 });
    const prefix = "genie/conversations";
    const { conversationId } = (
      await call(token, prefix, "post", {}).expect(201)
    ).body;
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
    await call(token, prefix + "/" + conversationId + "/messages", "post", {
      text,
      messageId: randomUUID(),
      source: "voice",
    }).expect(200);
    expect(calls).toEqual([{ name: "search_restaurants", args: expected }]);
    if (/allergy|एलर्जी/.test(text))
      expect(parseMessage(text)?.allergens).toEqual(["peanut"]);
    expect((await call(token, "cart").expect(200)).body.items).toEqual([]);
  },
);

it.each([
  [
    "Show vegetarian idli under four hundred rupees including delivery. I have an allergy.",
    "Peanuts",
  ],
  [
    "Mujhe veg pulao chahiye delivery ke saath budget 400 hai lekin mujhe allergy hai.",
    "Peanut se allergy hai",
  ],
  [
    "मुझे शाकाहारी डोसा दिखाओ। डिलीवरी के साथ बजट चार सौ रुपये है और मुझे किसी चीज से एलर्जी है।",
    "मुझे मूंगफली से एलर्जी है",
  ],
])("resumes an unnamed allergy read once for %s", async (text, answer) => {
  vi.stubEnv("GEMINI_API_KEY", undefined);
  const token = await fresh({ diet: "veg", budget: 800 });
  const prefix = "genie/conversations";
  const { conversationId } = (await call(token, prefix, "post", {}).expect(201))
    .body;
  const send = async (text: string) =>
    (
      await call(token, prefix + "/" + conversationId + "/messages", "post", {
        text,
        messageId: randomUUID(),
        source: "voice",
      }).expect(200)
    ).text;
  const first = await send(text);
  expect(first).toContain("Saved search");
  expect(first).not.toContain("tool_completed");
  const next = await send(answer);
  expect(next).toContain("search_restaurants");
  expect(next).toContain("peanut");
  expect(next).toContain("400");
  expect(await send(answer)).not.toContain("search_restaurants");
  expect((await call(token, "cart").expect(200)).body.items).toEqual([]);
});

it.each([
  [
    "Mujhe lunch mein vegetarian sandwich chahiye. Mujhe peanuts se allergy hai aur delivery thirty minutes ke andar chahiye. Sirf options dikhao.",
    { query: "sandwich", filters: { maxEta: 30 } },
  ],
  [
    "मुझे शाम के लिए शाकाहारी डोसा चाहिए। मुझे मूंगफली से एलर्जी है। सिर्फ विकल्प दिखाना अभी कुछ भी मत मंगाना।",
    { query: "dosa" },
  ],
])(
  "preserves explicit allergy without inventing a price for %s",
  (text, expected) => {
    const read = parseMessage(text);
    expect(read).toMatchObject({
      ...expected,
      action: "search",
      diet: "veg",
      allergens: ["peanut"],
      noAction: true,
    });
    expect(read?.budget).toBeUndefined();
    expect(parseMessage(text + " Budget unknown")?.action).not.toBe("search");
  },
);
