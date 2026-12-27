import { it, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { fresh, call } from "../tests/helpers.js";
import { pool } from "../packages/database/src/client.js";
import * as adapter from "../apps/server/src/genie/adapter.js";
import * as semantic from "../apps/server/src/genie/semantic.js";
import { oracle } from "./voice-oracle.mjs";

it("checks twelve voice-source journeys against independently priced catalog rows", async () => {
  const matrix = await oracle(pool);
  expect(matrix.map((c) => c.expected.size)).toEqual([
    20, 8, 43, 28, 40, 18, 50, 15, 20, 30, 6, 0,
  ]);
  const calls = [],
    intents = [];
  const connect = adapter.connectTools,
    interpret = semantic.interpret;
  vi.spyOn(semantic, "interpret").mockImplementation(async (...args) => {
    const i = await interpret(...args);
    intents.push(i);
    return i;
  });
  vi.spyOn(adapter, "connectTools").mockImplementation(async (...args) => {
    const sdk = await connect(...args);
    return {
      ...sdk,
      call: async (name, args) => {
        calls.push({ name, args });
        return sdk.call(name, args);
      },
    };
  });
  // Replay observed recognition variants separately from the 12 scenarios.
  const replays = [
    [
      "E1",
      "for a quite dinner show me a vegetarian paneer ardhal I usually like hot food but actually mild would suit me tonight I need it within 43 minutes for a maximum of 455 including delivery don't add anything",
    ],
    [
      "E1",
      "for a quite dinner show me a vegetarian paneer ar dhal I usually like hot food but actually mild would suit me tonight I need it within 43 minutes for a maximum of 455 including delivery don't add anything",
    ],
    [
      "D1",
      "दोपहर के खाने के लिए शाकाहारी चावल या पराठा दिखाओ मुझे बहुत तीखा नहीं चाहिए मध्य तीखा चलेगा डिलीवरी सहित अधिकतम 410 रुपए और 39 मिनट के अंदर चाहिए अभी कुछ मत डालना",
    ],
  ].map(([id, text]) => ({ ...matrix.find((row) => row.id === id), text }));
  const corrections = ["paneer aur dal", "paneer or dal"].map((answer) => ({
    ...matrix.find((row) => row.id === "E1"),
    answer,
    text: "that's what I sent before show me a vegetarian paneer are there I usually like hot food but actually mild would be tonight I need it in 43 minutes and maximum 455 including delivery",
  }));
  const noisy =
    "show me vegetarian rice are noodles for dinners actually make it milld delivery within 40 minutes maximum 500 rupees including delivery just so options";
  const narrowed = await oracle(pool, [
    {
      id: "E1-pair",
      terms: ["rice", "noodles"],
      cap: 500,
      maxEta: 40,
      flags: ["veg", "mild"],
      text: noisy,
    },
    {
      id: "E1-narrow",
      terms: ["rice"],
      cap: 500,
      maxEta: 40,
      flags: ["veg", "mild"],
      text: noisy.replace("rice are", "rice at"),
      answer: "I told vegetarian rice",
    },
  ]);
  for (const c of [...matrix, ...replays, ...corrections, ...narrowed]) {
    calls.length = intents.length = 0;
    const token = await fresh({ diet: "veg" });
    const path =
      "genie/conversations/" +
      (await call(token, "genie/conversations", "post", {}).expect(201)).body
        .conversationId +
      "/messages";
    const send = async (text, more = {}) => {
      const res = await call(token, path, "post", {
        messageId: randomUUID(),
        text,
        source: "voice",
        ...more,
      }).expect(200);
      return res.text
        .split("\n")
        .filter((l) => l.startsWith("data: "))
        .map((l) => JSON.parse(l.slice(6)))
        .at(-1);
    };
    const cart = async () => (await call(token, "cart")).body;
    const orders = async () =>
      Number(
        (
          await pool.query("select count(*) from orders where user_id=$1", [
            JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString())
              .sub,
          ])
        ).rows[0].count,
      );
    let end = await send(c.text);
    if (c.answer) {
      expect(end.type).toBe("clarification_required");
      expect(end.text).toContain("Say both dishes");
      expect(calls).toEqual([]);
      end = await send(
        c.answer,
        c.answer.includes(" or ") ? { source: "typed" } : {},
      );
    }
    if (c.id === "E2") {
      expect.soft(calls.length).toBe(0);
      expect.soft(end.text).toMatch(/ingredient/i);
      end = await send("peanut");
    }
    const found = end.data?.choices ?? [],
      basket = await cart();
    if (c.id !== "E2" && !c.answer) {
      const intent = intents[0];
      expect(intent, c.id).toMatchObject({
        action: "search",
        query: c.terms[0],
        alternateQuery: c.terms[1],
        noAction: true,
        includesFees: true,
        budget: c.cap,
        filters: { maxEta: c.maxEta },
        diet: c.flags[0],
      });
      expect(intent.allergens ?? []).toEqual(
        c.flags.filter((f) => ["soy", "peanut"].includes(f)),
      );
    } else if (!c.answer) expect(end.text).toContain("Confirmed exclusion");
    expect(await orders()).toBe(0);
    console.log(
      "CHECK",
      c.id,
      JSON.stringify({
        intents,
        calls,
        found: found.length,
        first: found[0]?.delivered_total_rupees,
      }),
    );
    expect.soft(end.type, c.id).toBe("message_completed");
    expect.soft(basket.items.length, c.id).toBe(0);
    expect.soft(basket.hard_budget_rupees, c.id).toBe(c.cap);
    expect.soft(calls, c.id).toEqual(
      c.terms.map((q) => ({
        name: "search_restaurants",
        args: {
          q,
          maxEta: c.maxEta,
          deliveryOnly: true,
          ...(c.cap ? { maxPrice: c.cap } : {}),
        },
      })),
    );
    expect.soft(!!found.length, c.id).toBe(!!c.expected.size);
    if (!c.expected.size) expect.soft(end.text).toMatch(/match/i);
    for (const d of found) {
      const ref = c.expected.get(d.id);
      expect.soft(ref, c.id).toBeDefined();
      expect.soft(d.delivered_total_rupees, c.id).toBe(ref?.total);
      expect.soft(d.eta_minutes, c.id).toBe(ref?.eta);
    }
    for (const f of c.flags)
      expect.soft(end.text.toLowerCase(), c.id).toContain(f);
    if (c.id === "H5" || c.id === "E3") {
      if (!found.length) throw Error("no selection");
      const add = await send("Add the first one");
      expect(add.type).toBe("message_completed");
      expect(calls.filter((x) => x.name === "add_to_cart")).toEqual([
        {
          name: "add_to_cart",
          args: { dishId: found[0].id, version: 0, quantity: 1 },
        },
      ]);
      expect((await cart()).items.map((d) => d.quantity)).toEqual([1]);
      if (c.id === "H5") {
        await send("Do plate kar do");
        const blocked = await cart();
        expect(blocked.items.map((d) => d.quantity)).toEqual([1]);
        expect(blocked.payable_rupees).toBe(272);
        expect(blocked.hard_budget_rupees).toBe(490);
        // Explicit reauthorization in the isolated test account, never a voice override.
        await call(token, "session/budget", "patch", {
          previous: 490,
          next: 600,
          instruction: "SET LIMIT 600",
        }).expect(200);
        await send("Do plate kar do");
        const two = await cart();
        console.log("CART", c.id, two.items[0]?.quantity, two.payable_rupees);
        expect.soft(two.items[0]?.quantity).toBe(2);
        expect.soft(two.payable_rupees).toBe(544);
        await send("Ek plate kam kar do");
        expect.soft((await cart()).items[0]?.quantity).toBe(1);
        expect(
          calls
            .filter((x) => x.name === "set_quantity")
            .map((x) => x.args.quantity),
        ).toEqual([2, 2, 1]);
      } else {
        const preview = await send("Preview order");
        expect(preview.type).toBe("confirmation_required");
        const { confirmationId, voiceChallenge, total } = preview.data;
        expect(Boolean(voiceChallenge)).toBe(true);
        expect(await orders()).toBe(0);
        expect(total).toBe(found[0].delivered_total_rupees);
        const approval = {
          confirmationId,
          voiceChallenge,
          messageId: randomUUID(),
        };
        const placed = await send("Confirm this order", approval);
        expect(placed.data?.status).toBe("PLACED");
        expect(placed.data?.orderId).toBeTruthy();
        const replay = await send("Confirm this order", approval);
        expect(replay.data?.orderId).toBe(placed.data?.orderId);
        expect((await cart()).items.length).toBe(0);
      }
      console.log(
        "FOLLOW",
        c.id,
        add.type,
        JSON.stringify(
          calls.map(({ name, args }) => [
            name,
            Object.fromEntries(
              Object.entries(args).filter(([k]) =>
                [
                  "q",
                  "maxPrice",
                  "maxEta",
                  "quantity",
                  "version",
                  "dishId",
                  "budget",
                  "deliveryOnly",
                ].includes(k),
              ),
            ),
          ]),
        ),
      );
    }
    expect.soft(await orders(), c.id).toBe(c.id === "E3" ? 1 : 0);
  }
}, 120000);
