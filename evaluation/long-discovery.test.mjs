import { it, vi, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { fresh, call } from "../tests/helpers.js";
import { pool } from "../packages/database/src/client.js";
import * as adapter from "../apps/server/src/genie/adapter.js";
import { readFileSync } from "node:fs";
import { interpret } from "../apps/server/src/genie/semantic.js";

it("checks multilingual discovery, including corrected preferences and protected sessions", async () => {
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

  const cases = readFileSync("evaluation/long-discovery.txt", "utf8")
    .trim()
    .split(/\r?\n/);
  expect(cases.length).toBeGreaterThanOrEqual(52);
  let count = 0,
    empty = 0,
    clarified = 0;
  for (const [i, line] of cases.entries()) {
    const [language, foods, price, minutes, tags, text] = line.split("|");
    const terms = foods.split(","),
      flags = tags.split(","),
      t = +minutes;
    const allergy = flags.includes("allergy?");
    const soft = flags.includes("soft");
    const exclusions = flags.filter((f) => ["soy", "peanut"].includes(f));
    for (const source of ["typed", "voice", ...(i < 2 ? ["history"] : [])]) {
      const prior = source === "history" || flags.includes("history");
      const b = prior ? 300 : soft ? null : +price;
      const token = await fresh({ diet: "veg" });
      const path =
        "genie/conversations/" +
        (await call(token, "genie/conversations", "post", {}).expect(201)).body
          .conversationId +
        "/messages";
      const send = async (q) =>
        (
          await call(token, path, "post", {
            messageId: randomUUID(),
            text: q,
            source: source === "history" ? "typed" : source,
          }).expect(200)
        ).text
          .split("\n")
          .filter((l) => l.startsWith("data: "))
          .map((l) => JSON.parse(l.slice(6)))
          .at(-1);
      if (prior)
        await send(
          "Mujhe veg idli chahiye 20 minutes ke andar budget 300 including delivery sirf options dikhao",
        );
      calls.length = 0;
      const parsed = await interpret(
        text,
        { language, candidates: [] },
        new AbortController().signal,
        { tokens: 0 },
        source === "voice",
      );
      const first = await send(text);
      const cart = (await call(token, "cart")).body;
      const choices = first.data?.choices ?? [];
      console.log(
        "CASE",
        i,
        source,
        first.type,
        choices.length,
        JSON.stringify(calls),
        first.text?.slice(0, 200),
      );
      expect(cart.items).toEqual([]);
      expect(first.text).not.toMatch(/Voice draft|Kaunsi dish ya badlav/);
      count++;
      if (allergy) {
        expect(first.type).toBe("clarification_required");
        expect(first.text).toMatch(/allerg/i);
        expect(calls).toEqual([]);
        clarified++;
        continue;
      }
      expect(parsed).toMatchObject({
        action: "search",
        query: terms[0],
        alternateQuery: terms[1],
        noAction: true,
        includesFees: true,
        filters: { maxEta: t },
      });
      expect(parsed.allergens ?? []).toEqual(exclusions);
      expect(parsed.diet).toBe(flags.find((f) => ["jain", "veg"].includes(f)));
      expect(parsed[soft ? "preferredPrice" : "budget"]).toBe(+price);
      if (flags.includes("range")) expect(parsed.preferences?.etaFrom).toBe(30);
      if (flags.includes("fast")) expect(parsed.preferFast).toBe(true);
      for (const key of ["medium", "mild"])
        if (flags.includes(key)) expect(parsed.preferences?.spice).toBe(key);
      for (const key of ["north", "south"])
        if (flags.includes(key))
          expect(parsed.preferences?.cuisine).toBe(key + " indian");
      expect(first.type).toBe("message_completed");
      expect(cart.hard_budget_rupees).toBe(b);
      expect(calls).toEqual(
        terms.map((q) => ({
          name: "search_restaurants",
          args: {
            q,
            deliveryOnly: true,
            maxEta: t,
            ...(b ? { maxPrice: b } : {}),
          },
        })),
      );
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
          5 *
            Math.ceil(Math.max(0, Math.round(12742000 * angle) - 10000) / 1000),
        );
        fees.set(d.id, fee);
        return (
          (!terms.length ||
            terms.some((q) => d.name.toLowerCase().includes(q))) &&
          (!t || minutes <= t) &&
          (!b || d.price + fee <= b) &&
          (!flags.includes("jain") || d.jain_friendly) &&
          exclusions.every((a) => !d.allergens.includes(a))
        );
      });
      expect(choices.length > 0).toBe(expected.length > 0);
      if (!choices.length) {
        empty++;
        expect(first.text).toMatch(/match/i);
      }
      for (const d of choices) {
        const row = expected.find((r) => r.id === d.id);
        expect(row).toBeDefined();
        expect(d.delivered_total_rupees).toBe(row.price + fees.get(row.id));
      }
    }
  }
  console.log("SUMMARY", count, empty, clarified);
}, 180000);
