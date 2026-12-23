import { readFileSync } from "node:fs";
import { matrix } from "./matrix.mjs";

// Playwright can restart a worker after a mismatch. Combine only the evidence
// IDs printed by one invocation and reject duplicate steps or mixed sources.
const log = readFileSync(process.argv[2], "utf8");
const planned = log.match(/Running (\d+) tests? using/);
const workers = planned ? log.slice(planned.index) : log;
const ids = [
  ...new Set(
    [...workers.matchAll(/Voice evidence ([a-f0-9-]{36})/g)].map((m) => m[1]),
  ),
];
if (!ids.length) throw Error("Pass the captured Playwright output for one run");
const rows = ids.flatMap((id) =>
  readFileSync(".local/voice-results/" + id + ".jsonl", "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line)),
);
if (planned && new Set(rows.map((r) => r.id)).size !== Number(planned[1]))
  throw Error("Incomplete evidence. Check blocked or failed setup steps.");
const keys = new Set(rows.map((r) => r.id + "-" + r.step));
if (
  keys.size !== rows.length ||
  new Set(rows.map((r) => r.mode + "-" + r.device)).size !== 1
)
  throw Error("Mixed evidence");
for (const group of ["E", "H", "M", "S", "all"]) {
  const entries = rows.filter((r) => group === "all" || r.id.startsWith(group));
  if (!entries.length) continue;
  const cases = [...new Set(entries.map((r) => r.id))];
  const count = (predicate) => entries.filter(predicate).length;
  const complete = cases.filter((id) =>
    matrix[id].every((_, i) =>
      entries.some((r) => r.id === id && r.step === i + 1 && r.completion),
    ),
  ).length;
  const ms = entries
    .map((r) => r.recognitionMs)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  console.log(
    group,
    JSON.stringify({
      mode: rows[0].mode,
      attempted: cases.length,
      complete,
      turns: entries.length,
      exact: count((r) => r.exact),
      meaning: count((r) => r.meaning),
      draft: count((r) => r.recognized),
      corrected: count((r) => r.corrected),
      submitted: count((r) => r.database),
      interpreted: count((r) => r.interpretation),
      completedTurns: count((r) => r.completion),
      orders: count((r) => r.database?.orders > 0),
      playbackStarted: count((r) => ["start", "end"].includes(r.playback)),
      p95ms: ms[Math.ceil(ms.length * 0.95) - 1],
    }),
  );
}
