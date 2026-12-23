import "dotenv/config";
import request from "supertest";
import { randomUUID } from "node:crypto";
const url = new URL(process.env.TEST_DATABASE_URL ?? "postgres://invalid");
const local = process.argv.includes("--local");
if (
  !url.pathname.endsWith("_synthetic_test") ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname === new URL(process.env.DATABASE_URL).pathname ||
  (!local &&
    (process.env.RUN_LIVE_GEMINI !== "yes" ||
      !process.env.GEMINI_API_KEY ||
      !process.env.GEMINI_MODEL))
)
  throw Error("Local synthetic database and authorized model required");
if (local) {
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
}
process.env.DATABASE_URL = url.href;
const { app } = await import("../apps/server/src/app.ts");
const { pool } = await import("../packages/database/src/client.ts");
const { parseMessage } = await import("../apps/server/src/genie/language.ts");
const api = request(app);
import { discoveries } from "./discoveries.mjs";
import { setTimeout as wait } from "node:timers/promises";
const original = globalThis.fetch;
let statuses,
  attempts,
  status,
  raw,
  blocked = false,
  next = 0;
globalThis.fetch = async (...args) => {
  if (!String(args[0]).startsWith("https://generativelanguage.googleapis.com/"))
    return original(...args);
  attempts++;
  const r = await original(...args);
  status = r.status;
  statuses.push(status);
  if (status === 429) blocked = true;
  if (r.ok) {
    try {
      const body = await r.clone().json();
      raw = JSON.parse(
        body.candidates[0].content.parts.find((p) => !p.thought).text,
      );
    } catch {
      raw = null;
    }
  }
  return r;
};
async function session() {
  const auth = await api
    .post("/api/eval/token")
    .send({ diet: "veg", allergens: [], city: "Bengaluru", budget: 1000 })
    .expect(200);
  const call = (path, method = "post") =>
    api[method]("/api/" + path).set(
      "Authorization",
      "Bearer " + auth.body.token,
    );
  const base = "genie/conversations";
  const id = (await call(base).send({}).expect(201)).body.conversationId;
  return async (text, source = "typed") => {
    statuses = [];
    attempts = 0;
    status = 0;
    raw = null;
    const messageId = randomUUID(),
      start = Date.now();
    const res = await call(base + "/" + id + "/messages")
      .send({ text, messageId, source })
      .expect(200);
    const frames = res.text
      .split("\n")
      .filter((l) => l.startsWith("data: "))
      .map((l) => JSON.parse(l.slice(6)));
    const last = frames.at(-1),
      choices = last.data?.choices ?? [];
    const {
      rows: [row],
    } = await pool.query(
      "select tokens,tool_count from genie_messages where conversation_id=$1 and message_id=$2",
      [id, messageId],
    );
    const cart = (await call("cart", "get").expect(200)).body;
    const {
      rows: [audit],
    } = await pool.query(
      "select count(*)::int as orders from orders o join genie_conversations c on c.user_id=o.user_id where c.id=$1",
      [id],
    );
    if (audit.orders !== 0) throw Error("Unexpected order");
    const code = last.data?.code;
    const metrics = {
      route: attempts ? "model" : "local",
      attempts,
      status,
      statuses,
      ms: Date.now() - start,
      ...row,
      terminal: last.type,
      code,
    };
    return { metrics, choices, cart, last, frames };
  };
}
try {
  if (local) {
    const { journeys } = await import("./journeys.mjs");
    await journeys(session, parseMessage);
  } else {
    const from = Number(process.env.PROBE_FROM ?? 1);
    const to = Number(process.env.PROBE_TO ?? discoveries.length);
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      from < 1 ||
      from > to ||
      to > discoveries.length
    )
      throw Error("Invalid case range");
    for (const [i, [text, target, kind = "search"]] of discoveries.entries()) {
      if (i + 1 < from) continue;
      if (i + 1 > to) break;
      if (blocked) {
        console.log("BLOCKED", to - i);
        break;
      }
      if (!parseMessage(text)) await wait(Math.max(0, next - Date.now()));
      const send = await session();
      if (kind === "cart") {
        const setup = await send("Add D0001");
        if (setup.metrics.attempts || setup.cart.total_rupees !== 343)
          throw Error("Setup failed");
        console.log(
          "SETUP",
          JSON.stringify({ id: i + 1, ...setup.metrics, pass: true }),
        );
      }
      const { metrics, choices, cart, frames, last } = await send(text);
      next = Date.now() + 15000;
      const interpreted =
        attempts && status === 200 && raw
          ? raw.action === (kind === "empty" ? "search" : kind) &&
            (!target ||
              [target, "rava " + target].includes(raw.query?.toLowerCase()))
          : null;
      const pass =
        kind === "cart"
          ? last.data?.total_rupees === 343 &&
            cart.items.length === 1 &&
            cart.total_rupees === 343 &&
            frames.some(
              (e) => e.type === "tool_completed" && e.data.name === "view_cart",
            )
          : kind === "clarify"
            ? last.type === "clarification_required" &&
              !cart.items.length &&
              metrics.tool_count === 0
            : (kind === "empty"
                ? !choices.length &&
                  last.type === "message_completed" &&
                  /no eligible/i.test(last.text)
                : choices.length > 0 &&
                  choices.every((d) =>
                    d.name.toLowerCase().includes(target),
                  )) &&
              !cart.items.length &&
              frames.some(
                (e) =>
                  e.type === "tool_completed" &&
                  e.data.name === "search_restaurants",
              );
      console.log(
        "CASE",
        JSON.stringify({ id: i + 1, ...metrics, interpreted, pass }),
      );
      if (!pass || interpreted === false || blocked) process.exitCode = 1;
      if (pass && kind === "search" && process.argv.includes("--follow-ups")) {
        for (const [command, n] of [
          ["Pehla wala add karo", 1],
          ["Make it two", 2],
          ["Actually remove one", 1],
          ["Don't order yet", 1],
        ]) {
          if (!parseMessage(command))
            throw Error("Unexpected remote follow-up");
          const result = await send(command);
          const ok =
            !result.metrics.attempts &&
            result.metrics.terminal !== "error" &&
            result.cart.items.length === 1 &&
            result.cart.items[0].id === choices[0].id &&
            result.cart.items[0].quantity === n;
          console.log(
            "FOLLOW",
            JSON.stringify({ id: i + 1, ...result.metrics, pass: ok }),
          );
          if (!ok) {
            process.exitCode = 1;
            break;
          }
        }
      }
    }
  }
} catch (e) {
  console.log(
    "HARNESS",
    e.name,
    e.stack?.match(/(?:controlled|journeys)\.mjs:\d+/)?.[0],
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
