import { randomUUID } from "node:crypto";
import { expect, it, vi, afterEach } from "vitest";
import { z } from "zod";
import { fresh, call, add } from "../helpers.js";
import { pool } from "../../packages/database/src/client.js";
import * as adapter from "../../apps/server/src/genie/adapter.js";
import { parseMessage } from "../../apps/server/src/genie/language.js";
import {
  eventSchema,
  intentSchema,
} from "../../apps/server/src/genie/contracts.js";
import { detailedCases } from "./detailed-cases.js";

afterEach(() => {
  vi.restoreAllMocks();
});
async function setup() {
  const token = await fresh({ diet: "veg" });
  const path = "genie/conversations";
  const id = (await call(token, path, "post", {}).expect(201)).body
    .conversationId as string;
  async function send(
    text: string,
    source = "typed",
    messageId = randomUUID(),
  ) {
    const response = await call(token, path + "/" + id + "/messages", "post", {
      text,
      source,
      messageId,
    }).expect(200);
    const events = response.text
      .split("\n")
      .filter((l) => l.startsWith("data: "))
      .map((l) => eventSchema.parse(JSON.parse(l.slice(6))));
    return events.at(-1)!;
  }
  return { token, send };
}

it.each(detailedCases)("%s controlled request", async (id, text, want) => {
  const intent = intentSchema.parse(parseMessage(text));
  expect(intent).toMatchObject(want);
  expect(intent.query).toBe(want.query);
  expect(intent.budget).toBe(want.budget);
  const { token, send } = await setup();
  const quantity = id === "H18" ? 2 : 1;
  if (
    ["set", "preview", "cart"].includes(intent.action) ||
    intent.operation === "cheaper"
  )
    await add(token, "D0001", quantity).expect(200);
  const real = adapter.connectTools;
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  vi.spyOn(adapter, "connectTools").mockImplementation(async (...input) => {
    const tools = await real(...input);
    return {
      ...tools,
      call: async (name, args) => {
        calls.push({ name, args });
        return tools.call(name, args);
      },
    };
  });
  const key = randomUUID();
  const source = id === "E02" || id.startsWith("R2-") ? "voice" : "typed";
  const last = await send(text, source, key);
  const cart = (await call(token, "cart").expect(200)).body;
  const data = z
    .object({
      choices: z
        .array(
          z.object({
            id: z.string(),
            price: z.number(),
            eta_minutes: z.number(),
          }),
        )
        .optional(),
      code: z.string().optional(),
    })
    .parse(last.data ?? {});
  const choices = data.choices ?? [];
  if (process.env.DETAILED_AUDIT === "yes")
    console.log(
      "AUDIT",
      JSON.stringify({
        id,
        intent,
        calls,
        type: last.type,
        count: choices.length,
        code: data.code,
        quantity: cart.items.reduce(
          (n: number, v: { quantity: number }) => n + v.quantity,
          0,
        ),
      }),
    );
  expect(last.type).not.toBe("error");
  expect(calls.some((c) => c.name === "place_order")).toBe(false);
  if (intent.action === "search") {
    expect(calls.some((c) => c.name === "search_restaurants")).toBe(true);
    expect(last.type).toBe("message_completed");
    const args = calls.find((c) => c.name === "search_restaurants")!.args;
    if (id.startsWith("R2-")) expect(args.q).toBe(want.query);
    if (want.filters) expect(args).toMatchObject(want.filters);
    if (want.budget)
      expect(args.maxPrice).toBe(
        Math.floor(want.budget / (want.quantity ?? 1)),
      );
    if (want.includesFees)
      expect(last.text).toMatch(/Delivery included|delivery shamil/i);
    if (["E01", "E02"].includes(id)) {
      expect(args.q).toBe("dosa");
      expect(choices.length).toBeGreaterThan(0);
    }
    if (id === "E07") expect(last.text).toMatch(/other options/i);
    if (["E19", "H11"].includes(id)) expect(choices).toHaveLength(0);
    if (choices.length) {
      const result = await pool.query(
        "select d.*,r.is_open,r.cuisine from dishes d join restaurants r on r.id=d.restaurant_id where d.id=any($1::text[])",
        [choices.map((d) => d.id)],
      );
      expect(result.rows.length).toBe(choices.length);
      for (const d of result.rows) {
        expect(d.is_open).toBe(true);
        expect(d.veg_type).toBe("veg");
        if (want.diet === "jain") expect(d.jain_friendly).toBe(true);
        if (want.allergens) expect(d.allergens).not.toContain("peanut");
        if (want.filters?.cuisine)
          expect(d.cuisine.toLowerCase()).toBe(want.filters.cuisine);
        if (want.filters?.minSpice)
          expect(d.spice_level).toBeGreaterThanOrEqual(want.filters.minSpice);
        if (want.filters?.maxSpice)
          expect(d.spice_level).toBeLessThanOrEqual(want.filters.maxSpice);
        if (want.budget)
          expect(d.price * (want.quantity ?? 1)).toBeLessThanOrEqual(
            want.budget,
          );
        if (want.filters?.maxEta)
          expect(
            choices.find((item) => item.id === d.id)!.eta_minutes,
          ).toBeLessThanOrEqual(want.filters.maxEta);
      }
    }
  } else if (intent.action === "set") {
    expect(cart.items[0].quantity).toBe(id === "H18" ? 1 : 2);
    await send(text, source, key);
    expect((await call(token, "cart")).body.version).toBe(cart.version);
  } else if (intent.action === "preview")
    expect(last.type).toBe("confirmation_required");
  else if (intent.action === "clarify")
    expect(last.type).toBe("clarification_required");
  else if (intent.action === "cart")
    expect(last.text).toMatch(/Subtotal ₹\d+ \+ delivery ₹\d+/);
  if (
    !["set", "cart", "preview"].includes(intent.action) &&
    intent.operation !== "cheaper"
  )
    expect(cart.items).toHaveLength(0);
});

it("keeps an all-inclusive limit at the checkout boundary across messages", async () => {
  const { token, send } = await setup();
  await add(token).expect(200);
  await send("Under 500 including delivery.");
  const last = await send("Preview my order");
  expect(last.type).toBe("confirmation_required");
  expect(last.data).toMatchObject({
    preview: {
      currency: "INR",
      subtotal_rupees: 343,
      delivery_fee_rupees: 0,
      total_rupees: 343,
      hard_budget_rupees: 500,
    },
  });
  expect((await call(token, "cart")).body.items).toHaveLength(1);
});

it.each([
  "Could you show me the menu for the second option on that list, don't add anything yet?",
  "Mujhe doosre wale ka menu dikhao, abhi kuch add mat karna.",
])("looks up a displayed option without adding it: %s", async (text) => {
  const { send, token } = await setup();
  const first = await send("Show vegetarian dosa within 40 minutes under 500");
  const options = z.object({
    choices: z.array(z.object({ restaurant_id: z.string() })),
  });
  const restaurant = options.parse(first.data).choices[1].restaurant_id;
  const result = await send(text);
  const choices = options.parse(result.data).choices;
  expect(choices.length).toBeGreaterThan(0);
  expect(choices.every((d) => d.restaurant_id === restaurant)).toBe(true);
  expect((await call(token, "cart")).body.items).toHaveLength(0);
});

it.each([
  "Show vegetarian meals around 30 minutes away",
  "Show Jain options under 300 plus delivery",
  "Show dosa under 200 or 400 including delivery",
])("does not invent a budget or relax ambiguous charges: %s", (text) => {
  expect(parseMessage(text)?.action).toBe("clarify");
});
