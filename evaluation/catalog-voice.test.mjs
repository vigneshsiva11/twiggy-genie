import { it, vi, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { fresh, call } from "../tests/helpers.js";
import { pool } from "../packages/database/src/client.js";
import * as adapter from "../apps/server/src/genie/adapter.js";
import { parseMessage } from "../apps/server/src/genie/language.js";
import { requests } from "./catalog-voice.mjs";
it("compares reviewed multilingual discovery with independent Bengaluru catalog rows", async () => {
  const rows = (
    await pool.query(
      "select d.*,r.lat,r.lng,r.cuisine from dishes d join restaurants r on r.id=d.restaurant_id where r.city='Bengaluru' and r.is_open and d.veg_type='veg'",
    )
  ).rows;
  expect(rows.length).toBeGreaterThan(100);
  const calls = [];
  const connect = adapter.connectTools;
  vi.spyOn(adapter, "connectTools").mockImplementation(async (...params) => {
    const sdk = await connect(...params);
    return {
      ...sdk,
      call: async (name, args) => {
        calls.push({ name, args });
        return sdk.call(name, args);
      },
    };
  });
  expect(requests).toHaveLength(60);
  if (process.env.CATALOG_TRACE === "yes")
    mkdirSync(".local", { recursive: true });
  const bad = [];
  for (const [i, [q, b, t, s, answer]] of requests.entries()) {
    const id = i + 1;
    const token = await fresh({ diet: "veg" });
    const path =
      "genie/conversations/" +
      (await call(token, "genie/conversations", "post", {}).expect(201)).body
        .conversationId +
      "/messages";
    calls.length = 0;
    const send = async (text) =>
      (
        await call(token, path, "post", {
          messageId: randomUUID(),
          source: "voice",
          text,
        }).expect(200)
      ).text
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => JSON.parse(l.slice(6)))
        .at(-1);
    const first = await send(s);
    if (answer) expect(calls).toHaveLength(0);
    const final = answer ? await send(answer) : first;
    const choices = final.data?.choices ?? [];
    const parsed = parseMessage(s);
    const f = calls[0]?.args;
    const allergy = [4, 7, 13, 18, 23, 28, 29, 32, 33, 40, 50, 52, 53].includes(
      id,
    )
      ? "peanut"
      : [14, 34].includes(id)
        ? "dairy"
        : [17, 37].includes(id)
          ? "soy"
          : null;
    const jain = [11, 22, 27, 32, 35, 47, 60].includes(id);
    const fees = new Map();
    const expected = rows.filter((d) => {
      const rad = Math.PI / 180,
        x = d.lat * rad,
        y = 12.9716 * rad;
      const angle = Math.asin(
        Math.sqrt(
          Math.sin((x - y) / 2) ** 2 +
            Math.cos(x) *
              Math.cos(y) *
              Math.sin(((d.lng - 77.5946) * rad) / 2) ** 2,
        ),
      );
      const minutes = d.prep_minutes + Math.ceil(31855 * angle);
      const fee = Math.min(
        50,
        5 * Math.ceil(Math.max(0, Math.round(12742000 * angle) - 10000) / 1000),
      );
      fees.set(d.id, fee);
      return (
        d.name.toLowerCase().includes(q) &&
        (!t || minutes <= t) &&
        (!b || d.price + fee <= b) &&
        (!jain || d.jain_friendly) &&
        (!allergy || !d.allergens.includes(allergy)) &&
        (id !== 1 || d.cuisine === "South Indian") &&
        (id !== 28 || d.spice_level >= 3)
      );
    });
    const relevant = choices.every((c) =>
      expected.some(
        (d) =>
          d.id === c.id &&
          c.delivery_fee_rupees === fees.get(d.id) &&
          c.delivered_total_rupees === d.price + fees.get(d.id),
      ),
    );
    const ok =
      (id === 28 || parsed.diet === (jain ? "jain" : "veg")) &&
      (expected.length || /no |nahi/i.test(final.text)) &&
      (id !== 1 || f?.cuisine === "south indian") &&
      (id !== 28 || f?.minSpice === 3) &&
      (![28, 42].includes(id) || parsed.preferFast) &&
      (id === 16 || /Delivery included|delivery shamil/i.test(final.text)) &&
      final.type === "message_completed" &&
      calls.length === 1 &&
      calls[0].name === "search_restaurants" &&
      f.deliveryOnly === true &&
      f.q === q &&
      f.maxPrice === (b || undefined) &&
      f.maxEta === (t || undefined) &&
      (!answer || first.type === "clarification_required") &&
      relevant &&
      !!choices.length === !!expected.length &&
      (!allergy || final.text.includes(allergy)) &&
      (!jain || parsed.diet === "jain") &&
      (id === 16 ? parsed.preferredPrice === 300 : parsed.includesFees);
    expect((await call(token, "cart").expect(200)).body.items).toEqual([]);
    if (!ok) bad.push(id);
    if (id === 16 && ok) {
      // Soft price ranking cannot authorize a purchase. Verify an explicit
      // follow-up, retry the same message and independently read the cart.
      const other = await fresh();
      await call(other, path, "post", {
        text: "View cart",
        messageId: randomUUID(),
        source: "voice",
      }).expect(404);
      const message = {
        messageId: randomUUID(),
        source: "voice",
        text: "Add the first one",
      };
      for (let i = 0; i < 2; i++)
        await call(token, path, "post", message).expect(200);
      for (const [text, quantity] of [
        ["Show my cart", 1],
        ["Make it two", 2],
        ["Make it one", 1],
        ["Show my cart", 1],
      ]) {
        await send(text);
        const items = (await call(token, "cart").expect(200)).body.items;
        expect(items).toHaveLength(1);
        expect(items[0].id === choices[0].id).toBe(true);
        expect(items[0].quantity).toBe(quantity);
      }
      expect((await call(other, "cart").expect(200)).body.items).toEqual([]);
    }
    if (process.env.CATALOG_TRACE === "yes")
      appendFileSync(
        ".local/r4-results.jsonl",
        JSON.stringify({
          id,
          parsed,
          calls: calls.filter((c) => c.name === "search_restaurants"),
          n: choices.length,
          expected: expected.length,
          relevant,
          type: final.type,
          reply: final.text,
          ok,
        }) + "\n",
      );
  }
  vi.restoreAllMocks();
  expect(bad).toEqual([]);
}, 240000);
