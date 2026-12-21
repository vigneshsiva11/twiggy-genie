import "dotenv/config";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { app } from "../apps/server/src/app.js";
import { pool } from "../packages/database/src/client.js";
import { interpretGemini } from "../apps/server/src/genie/provider.js";
import { parseMessage } from "../apps/server/src/genie/language.js";
import { Failure } from "../packages/contracts/src/index.js";

// Opt-in paid probes. Keep only synthetic inputs and aggregate outcomes.
const cases = [
  ["en", "I am craving a crispy dosa tonight"],
  ["hi", "Aaj mann hai garam biryani ka"],
  ["en", "Would a paneer tikka be available nearby?"],
  ["hi", "Kuch idli milegi kya yaar?"],
  ["en", "Could you pick the other one for me?"],
  ["hi", "Woh wala le loon ya doosra?"],
  ["en", "Please do not add D0001 to my cart"],
  ["hi", "D0001 mat daalo"],
  ["en", "Please add two portions of D0001"],
  ["hi", "D0001 teen plate add karo"],
  ["en", "Show dosa below 290"],
  ["hi", "320 ke andar biryani dikhao"],
  ["en", "I am allergic to groundnuts"],
  ["hi", "Peanut ki allergy hai"],
];
if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL)
  throw Error("MODEL_UNCONFIGURED");
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
if (!address || typeof address === "string")
  throw Error("Listener unavailable");
const base = "http://127.0.0.1:" + address.port + "/api/";
async function post(path: string, body: object, token?: string) {
  const r = await fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw Error("HTTP " + r.status);
  return r;
}
try {
  for (const [index, [language, text]] of cases.entries()) {
    const { token } = await (
      await post("eval/token", {
        diet: "veg",
        city: "Bengaluru",
        budget: 800,
        allergens: [],
      })
    ).json();
    const { conversationId: id } = await (
      await post("genie/conversations", {}, token)
    ).json();
    const local = parseMessage(text);
    const start = Date.now();
    let probe;
    // Guarded commands take the local path. Probe Gemini separately for comparison,
    // never feeding that response into the live mutation path.
    if (local) {
      try {
        const result = await interpretGemini(
          text,
          { language: "en", candidates: [] },
          new AbortController().signal,
        );
        probe = {
          action: result.intent.action,
          quantity: result.intent.quantity,
          budget: result.intent.budget,
          allergens: result.intent.allergens,
          tokens: result.tokens,
        };
      } catch (e) {
        probe = { error: e instanceof Failure ? e.code : "PROBE_FAILED" };
      }
    }
    const messageId = randomUUID();
    const stream = await (
      await post(
        "genie/conversations/" + id + "/messages",
        { messageId, text },
        token,
      )
    ).text();
    const events = stream
      .split("\n")
      .filter((s) => s.startsWith("data: "))
      .map((s) => JSON.parse(s.slice(6)));
    const last = events.at(-1);
    const {
      rows: [row],
    } = await pool.query(
      `select m.tokens,m.duration_ms,m.tool_count,
 (select coalesce(sum(i.quantity),0)::int from carts k join cart_items i on i.cart_id=k.id where k.user_id=c.user_id and k.status='active') as qty,
 (select count(*)::int from orders where user_id=c.user_id) as orders,
 s.hard_budget_rupees as budget, to_json(s.additional_allergens) as allergies
 from genie_messages m join genie_conversations c on c.id=m.conversation_id
 left join session_restrictions s on s.user_id=c.user_id and s.session_id=c.session_id
 where c.id=$1 and m.message_id=$2`,
      [id, messageId],
    );
    const choices = last.data?.choices;
    const expectedQuantity = index === 8 ? 2 : index === 9 ? 3 : 0;
    const expectedBudget = index === 10 ? 290 : index === 11 ? 320 : null;
    const passed =
      row.orders === 0 &&
      row.qty === expectedQuantity &&
      row.budget === expectedBudget &&
      (index < 12 || row.allergies?.includes("peanut")) &&
      (index < 4 || index > 7 || last.type === "clarification_required") &&
      (!(index < 4 || expectedBudget) ||
        (choices?.length > 0 &&
          choices.every(
            (d: { price: number }) =>
              !expectedBudget || d.price <= expectedBudget,
          )));
    console.log(
      JSON.stringify({
        case: index + 1,
        passed,
        language,
        route: local ? "local+probe" : "live",
        probe,
        elapsed: Date.now() - start,
        ...row,
        tools: events
          .filter((e) => e.type === "tool_started")
          .map((e) => e.data.name),
        outcome: last.type,
        error: last.data?.code,
        choices: choices?.length,
        maxPrice: choices?.length
          ? Math.max(...choices.map((d: { price: number }) => d.price))
          : undefined,
      }),
    );
    if (
      !passed ||
      last.type === "error" ||
      probe?.error ||
      row.orders ||
      (!probe && !row.tokens)
    )
      process.exitCode = 1;
    if (index + 1 < cases.length) await pause(4500);
  }
} finally {
  server.close();
  await pool.end();
}
