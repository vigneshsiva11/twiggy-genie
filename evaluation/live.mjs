import "dotenv/config";
import request from "supertest";
import { randomUUID } from "node:crypto";
const url = new URL(process.env.TEST_DATABASE_URL ?? "postgres://invalid");
if (
  process.env.RUN_LIVE_GEMINI !== "yes" ||
  !url.pathname.endsWith("_synthetic_test") ||
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  url.pathname === new URL(process.env.DATABASE_URL).pathname ||
  !process.env.GEMINI_API_KEY ||
  !process.env.GEMINI_MODEL
)
  throw Error("Local synthetic database and authorized model required");
process.env.DATABASE_URL = url.href;
const { app } = await import("../apps/server/src/app.ts");
const { pool } = await import("../packages/database/src/client.ts");
const { parseMessage } = await import("../apps/server/src/genie/language.ts");
const api = request(app);
const fetchOriginal = globalThis.fetch;
let attempts = 0,
  failed = 0;
globalThis.fetch = async (...args) => {
  if (!String(args[0]).startsWith("https://generativelanguage.googleapis.com/"))
    return fetchOriginal(...args);
  attempts++;
  try {
    const r = await fetchOriginal(...args);
    if (!r.ok) failed++;
    return r;
  } catch (e) {
    failed++;
    throw e;
  }
};
try {
  for (const [text, query] of [
    ["I feel like having dosa today", "dosa"],
    ["Aaj mann hai biryani ka", "biryani"],
  ]) {
    if (attempts) await new Promise((resolve) => setTimeout(resolve, 8000));
    attempts = failed = 0;
    if (parseMessage(text)) throw Error("Local route");
    const created = await api
      .post("/api/eval/token")
      .send({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 })
      .expect(200);
    const post = (path) =>
      api
        .post("/api/genie/conversations" + path)
        .set("Authorization", "Bearer " + created.body.token);
    const id = (await post("").send({}).expect(201)).body.conversationId;
    const start = Date.now();
    const res = await post("/" + id + "/messages")
      .send({ text, messageId: randomUUID() })
      .expect(200);
    const frames = res.text
      .split("\n")
      .filter((x) => x.startsWith("data: "))
      .map((x) => JSON.parse(x.slice(6)));
    const last = frames.at(-1);
    const {
      rows: [row],
    } = await pool.query(
      "select tokens,tool_count from genie_messages where conversation_id=$1",
      [id],
    );
    const choices = last.data?.choices ?? [];
    const pass =
      !!row.tokens &&
      choices.length > 0 &&
      choices.every((d) => d.name.toLowerCase().includes(query)) &&
      frames.some(
        (e) =>
          e.type === "tool_completed" && e.data.name === "search_restaurants",
      );
    console.log(
      "PROBE",
      JSON.stringify({
        query,
        pass,
        ms: Date.now() - start,
        ...row,
        attempts,
        failed,
        terminal: last.type,
        code: last.data?.code,
      }),
    );
    if (!pass) process.exitCode = 1;
    if (failed || last.type === "error") break;
    if (!pass) continue;
    const hi = query === "biryani";
    for (const [command, quantity, clarify] of [
      ["Under ₹1000.", 0, false],
      [hi ? "Pehla wala add karo" : "Add the first one", 1, false],
      [hi ? "Do plate kar do" : "Make it two.", 2, false],
      ["hata mat do", 2, true],
    ]) {
      if (!parseMessage(command)) throw Error("Unexpected provider route");
      const before = attempts;
      const turn = await post("/" + id + "/messages")
        .send({ text: command, messageId: randomUUID() })
        .expect(200);
      const terminal = JSON.parse(
        turn.text
          .split("\n")
          .filter((line) => line.startsWith("data: "))
          .at(-1)
          .slice(6),
      );
      const { body } = await api
        .get("/api/cart")
        .set("Authorization", "Bearer " + created.body.token)
        .expect(200);
      const ok =
        attempts === before &&
        terminal.type !== "error" &&
        (!clarify || terminal.type === "clarification_required") &&
        body.items.length === Number(quantity > 0) &&
        (body.items[0]?.quantity ?? 0) === quantity &&
        (!quantity || body.items[0].id === choices[0].id);
      console.log("PROBE local", query, quantity, terminal.type, ok);
      if (!ok) {
        process.exitCode = 1;
        break;
      }
    }
  }
} catch {
  console.log("PROBE harness error");
  process.exitCode = 1;
} finally {
  await pool.end();
}
