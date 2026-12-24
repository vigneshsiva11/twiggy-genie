import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { setTimeout as pause } from "node:timers/promises";
import { createHash } from "node:crypto";
import { interpretGemini } from "../apps/server/src/genie/provider.ts";
import { parseMessage } from "../apps/server/src/genie/language.ts";
import { cases } from "./interpretation-cases.mjs";

if (process.env.RUN_LIVE_GEMINI !== "yes")
  throw new Error(
    "Set RUN_LIVE_GEMINI=yes to run the authorized direct-model evaluation.",
  );
const model = process.env.GEMINI_MODEL;
const revision = createHash("sha256")
  .update(JSON.stringify([model, cases]))
  .update(
    readFileSync(
      new URL("../apps/server/src/genie/provider.ts", import.meta.url),
    ),
  )
  .digest("hex")
  .slice(0, 16);
mkdirSync(".local", { recursive: true });
const path = ".local/interpretation-" + revision + ".jsonl";
const rows = existsSync(path)
  ? readFileSync(path, "utf8")
      .trim()
      .split("\n")
      .filter(Boolean)
      .map(JSON.parse)
  : [];
const completed = new Set(
  rows
    .filter((r) => r.scored || r.category === "PRIVATE_INPUT")
    .map((r) => r.id),
);
const pending = cases.filter((c) => !completed.has(c.id));
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical).sort();
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([, v]) =>
            v !== false && v !== undefined && !(Array.isArray(v) && !v.length),
        )
        .map(([k, v]) => [k, canonical(v)]),
    );
  return typeof value === "string" ? value.toLowerCase().trim() : value;
}
async function run(c) {
  const started = Date.now();
  const row = {
    id: c.id,
    route: parseMessage(c.text) ? "deterministic" : "model",
    scored: false,
  };
  try {
    const { intent, tokens } = await interpretGemini(
      c.text,
      { language: c.language, candidates: [], ...c.context },
      AbortSignal.timeout(25000),
    );
    Object.assign(row, {
      scored: true,
      valid: true,
      tokens,
      mismatchedFields: [
        ...new Set([...Object.keys(intent), ...Object.keys(c.expected)]),
      ].filter(
        (key) =>
          !isDeepStrictEqual(
            canonical({ [key]: intent[key] }),
            canonical({ [key]: c.expected[key] }),
          ),
      ),
      correct: isDeepStrictEqual(canonical(intent), canonical(c.expected)),
    });
  } catch (error) {
    row.category = error.code ?? "UNEXPECTED_FAILURE";
    if (row.category === "INVALID_MODEL_OUTPUT")
      Object.assign(row, { scored: true, valid: false, correct: false });
  }
  row.ms = Date.now() - started;
  appendFileSync(path, JSON.stringify(row) + "\n");
  console.log(JSON.stringify(row));
  return row;
}
if (pending.length) {
  const preflight = await run({
    id: 0,
    text: "Any falafel nearby?",
    language: "en",
    expected: { action: "search", language: "en", query: "falafel" },
  });
  if (preflight.valid)
    for (const c of pending) {
      await pause(15000);
      const row = await run(c);
      if (!row.scored && row.category !== "PRIVATE_INPUT") break;
    }
}
