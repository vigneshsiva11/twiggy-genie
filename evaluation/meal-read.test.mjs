import { compoundCases } from "./compound-cases.mjs";
import { it, vi, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { fresh, call } from "../tests/helpers.js";
import { pool } from "../packages/database/src/client.js";
import * as adapter from "../apps/server/src/genie/adapter.js";
import { interpret } from "../apps/server/src/genie/semantic.js";
import { parseMessage } from "../apps/server/src/genie/language.js";

it("validates compound requests and alternatives against independent delivery estimates", async () => {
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
  const tests = [
    [
      "Mujhe aaj lunch ke liye kuch paneer-based khana chahiye, lekin bahut oily ya extra spicy nahi hona chahiye. Meri meeting 35 minutes mein start hone wali hai, isliye usse pehle delivery ho jaani chahiye. Delivery charges mila ke total ₹450 ke andar rakhna. Pehle sirf available options dikhao, cart mein kuch add mat karna.",
      ["paneer"],
      450,
      35,
    ],
    [
      "Kal breakfast ke liye mujhe idli ya vada jaisa kuch halka khana chahiye. Main vegetarian hoon aur mujhe peanuts se allergy hai, toh peanut-containing dishes bilkul suggest mat karna. Agar 25 minutes ke andar delivery possible hai toh options dikhao. Budget ₹300 including delivery hai, lekin abhi order confirm mat karna.",
      ["idli", "vada"],
      300,
      25,
    ],
    [
      "Mujhe dinner ke liye paneer ya paratha mein se koi achha vegetarian option suggest karo jo 40 minutes ke andar deliver ho sake. Total budget ₹550 delivery ke saath hai. Pehle options dikhao; main choose karne ke baad do plates add karunga. Agar baad mein main quantity ek karne ko bolun toh cart update karna, lekin meri permission ke bina order place bilkul mat karna.",
      ["paneer", "paratha"],
      550,
      40,
    ],
    [
      "Mujhe aaj lunch ke liye vegetarian dosa chahiye, delivery ke saath budget 350 hai, sirf options dikhao",
      ["dosa"],
      350,
      null,
    ],
    [
      "Mujhe veg idli chahiye delivery ke saath budget 400 hai, matlab 300, abhi cart mein kuch add mat karna",
      ["idli"],
      300,
      null,
    ],
    [
      "I need vegetarian idli delivered within 38 minutes including delivery under 390 rupees, just show options",
      ["idli"],
      390,
      38,
    ],
    [
      "मुझे शाकाहारी डोसा चाहिए जो तीस मिनट में पहुंच जाए और डिलीवरी सहित कुल खर्च चार सौ रुपये से अधिक न हो।",
      ["dosa"],
      400,
      30,
    ],
    [
      "I need vegetarian idli delivered within 38 minutes and daily including delivery under Rs 390 just show options",
      ["idli"],
      390,
      38,
    ],
    [
      "मुझे आज लंच के लिए वेजीटेरियन दौसा चाहिए डिलीवरी के साथ बजट 350 है सिर्फ ऑप्शन दिखाओ",
      ["dosa"],
      350,
      null,
    ],
    [
      "मुझे शाकाहारी दोसा चाहिए जो 30 मिनट में पहुंच जाए और डिलीवरी सहित कुल खर्च ₹400 से अधिक ना हो",
      ["dosa"],
      400,
      30,
    ],
    [
      "मुझे शाकाहारी दौसा चाहिए जो 30 मिनट में पहुंच जाए और डिलीवरी सहित कुल खर्च 400 रुपये से अधिक न हो",
      ["dosa"],
      400,
      30,
    ],
    [
      "Mujhe aaj lunch ke liye vegetarian dosa ya phir idli chahiye jo 35 minutes ke andar deliver ho sake. Total budget ₹ 450, sorry ₹350 delivery ke saath hai. Pehle sirf options dikhao, abhi order confirm mat karna.",
      ["dosa", "idli"],
      350,
      35,
    ],
    [
      "Dinner ke liye paneer or paratha mein se koi vegetarian option suggest karo jo 38 mins ke andar deliver ho sake. Budget 520 matlab 420 including delivery hai. Main select karne ke baad 2 portions add karungi, meri approval ke bina order place mat karna.",
      ["paneer", "paratha"],
      420,
      38,
    ],
    [
      "Mujhe breakfast ke liye idli ya vada chahiye, vegetarian hoon aur mujhe peanut se allergy hai. Agar 32 minutes ke andar delivery possible hai toh options dikhao. Budget ₹380 correction 320 delivery ke saath hai, cart mein kuch add mat karna.",
      ["idli", "vada"],
      320,
      32,
    ],
    [
      "Mujhe aaj raat ke liye kuch halka vegetarian khana chahiye, shayad idli ya rice-based dish. Lekin peanuts bilkul nahi hone chahiye. Delivery 30 minutes ke andar chahiye aur total bill delivery charges ke saath ₹420 se zyada nahi hona chahiye. Pehle options dikhao, cart mein kuch mat daalna.",
      ["idli", "rice"],
      420,
      30,
    ],
    [
      "Main aur mera friend dinner karne wale hain. Mujhe vegetarian khana chahiye aur usko spicy food pasand hai. Dono ke liye kuch suitable options suggest karo jo 45 minutes ke andar deliver ho sakein. Total budget ₹650 including delivery hai. Abhi order mat karna.",
      [],
      650,
      45,
    ],
    [
      "Kal lunch ke liye mujhe kuch North Indian khana chahiye, par onion aur garlic avoid karna hai. Agar paratha ya rice options available hain toh dikhao. Budget ₹480 delivery mila ke hai. Pehle sirf recommendations do, main baad mein quantity decide karunga.",
      ["paratha", "rice"],
      480,
      null,
    ],
    [
      "Mujhe aaj raat ke liye kuch halka vegetarian khana chahiye, shayad idli ya rice-based dish. Lekin peanuts bilkul nahi hone chahiye. Delivery 30 minutes ke andar chahiye aur total bill delivery charges ke saath 420 rupaye se zyada nahi hona chahiye. Pehle options dikhao, cart mein kuch mat daalna.",
      ["idli", "rice"],
      420,
      30,
    ],
    [
      "mujhe aaj raat ke liye Kuchh Halka vegetarian khana chahie,shayad idli ya rice-based dish. Lekin peanuts bilkul nahi hone chahiye,Delivery 30 minutes ke andar chahiye aur total bill delivery charges ke saath 420 rupaye se zyada nahi hona chahiye. Pehle options dikhao, cart mein kuch mat daalna.",
      ["idli", "rice"],
      420,
      30,
    ],
    ...compoundCases,
  ];
  for (const source of ["typed", "voice"])
    for (const [i, [s, terms, b, t]] of tests.entries()) {
      if (i >= 19) {
        const intent = await interpret(
          s,
          { language: "hi", candidates: [] },
          new AbortController().signal,
          { tokens: 0 },
          source === "voice",
        );
        expect(intent, s).toMatchObject({
          action: "search",
          query: terms[0],
          alternateQuery: terms[1],
          budget: b,
          includesFees: true,
          noAction: true,
          diet: "veg",
          filters: { maxEta: t },
        });
        expect(intent.quantity).toBeUndefined();
        expect(intent.allergens ?? []).toEqual(
          s.includes("peanuts") ? ["peanut"] : [],
        );
      }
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
            source,
            text,
          }).expect(200)
        ).text
          .split("\n")
          .filter((l) => l.startsWith("data: "))
          .map((l) => JSON.parse(l.slice(6)))
          .at(-1);
      const first = await send(s);

      const choices = first.data?.choices ?? [];
      const cart = (await call(token, "cart")).body;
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
          (!b || (i === 15 ? 2 : 1) * d.price + fee <= b) &&
          (i !== 15 || d.spice_level >= 3) &&
          (i !== 16 || (d.jain_friendly && d.cuisine === "North Indian")) &&
          (i !== 0 || d.spice_level <= 3) &&
          (!([1, 13, 14, 17, 18].includes(i) || s.includes("peanuts")) ||
            !d.allergens.includes("peanut"))
        );
      });
      if (process.env.CATALOG_TRACE === "yes")
        appendFileSync(
          ".local/meal-audit.jsonl",
          JSON.stringify({
            i,
            source,
            parsed: parseMessage(s),
            calls,
            eligible: expected.length,
            shown: choices.length,
            reply: first.text,
            cap: cart.hard_budget_rupees,
          }) + "\n",
        );
      expect(first.type).toBe("message_completed");
      expect(calls.map((c) => c.name)).toEqual(
        (terms.length ? terms : [undefined]).map(() => "search_restaurants"),
      );
      expect(calls.map((c) => c.args.q)).toEqual(
        terms.length ? terms : [undefined],
      );
      if (i >= 19) {
        expect(calls).toEqual(
          terms.map((q) => ({
            name: "search_restaurants",
            args: { q, maxPrice: b, maxEta: t, deliveryOnly: true },
          })),
        );
        expect(choices).toHaveLength(Math.min(10, expected.length));
      }
      if (i >= 14) {
        expect(choices.length).toBeGreaterThan(0);
        expect(first.text).not.toMatch(/Sirf restaurant|Only the restaurant/i);
        for (const { args } of calls) {
          expect(args).toMatchObject({
            deliveryOnly: true,
            maxPrice: i === 15 ? 325 : b,
            ...(t ? { maxEta: t } : { cuisine: "north indian" }),
            ...(i === 15 ? { portions: 2, minSpice: 3 } : {}),
          });
        }
        if ([14, 17, 18].includes(i)) {
          expect(first.text).toMatch(/bina peanut/i);
          expect(choices).toHaveLength(Math.min(10, expected.length));
        }
        if (i === 15) expect(first.text).toMatch(/alag diet/);
        if (i === 16) expect(first.text).toMatch(/Jain-friendly/);
      }
      expect(choices.length > 0).toBe(expected.length > 0);
      for (const d of choices)
        expect(
          expected.some(
            (row) =>
              row.id === d.id &&
              (i === 15 ? 2 : 1) * row.price + fees.get(row.id) ===
                d.delivered_total_rupees,
          ),
        ).toBe(true);
      expect(cart).toMatchObject({ items: [], hard_budget_rupees: b });
      if (i === 0) expect(first.text).toMatch(/oil/i);
      if (i === 1) expect(first.text).toMatch(/kal/i);
    }
}, 90000);
