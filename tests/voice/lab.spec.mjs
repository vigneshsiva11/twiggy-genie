import "dotenv/config";
import { test, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { mkdirSync, appendFileSync, readFileSync, existsSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { parseMessage } from "../../apps/server/src/genie/language.ts";
import { matrix as shortCases } from "./matrix.mjs";

import { longCases } from "./long.mjs";
const long = process.env.VOICE_LONG === "yes";
const matrix = long ? longCases : shortCases;
const mode = process.env.VOICE_MODE;
const ids = process.env.VOICE_CASES?.split(",") ?? Object.keys(matrix);
if (
  !["live", "wav", "synth", "text"].includes(mode) ||
  ids.some((id) => !Object.hasOwn(matrix, id))
)
  throw Error("Choose live, wav, synth or text and valid matrix IDs");
const url = new URL(process.env.TEST_DATABASE_URL);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !url.pathname.endsWith("_synthetic_test")
)
  throw Error("Local synthetic database required");
const pool = new pg.Pool({ connectionString: url.href });
test.afterAll(async () => pool.end());
const output = ".local/voice-results";
mkdirSync(output, { recursive: true });
const run = randomUUID();
console.log("Voice evidence", run);
const device = process.env.VOICE_DEVICE === "yes";
const meaning = (text) => {
  const parsed = parseMessage(text);
  if (!parsed) return;
  const intent = { ...parsed, language: undefined };
  return intent;
};
const clean = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[.!?,।]/g, "")
    .trim()
    .replace(/\s+/g, " ");
const redact = (text) =>
  text &&
  (/[\w.+-]+@|bearer|password|secret|token|api.key|https?:|\d{6}|[\w-]{24,}/i.test(
    text,
  )
    ? "[redacted]"
    : text.slice(0, 300));

async function prepare(page) {
  await page.addInitScript(
    ({ mode, longCapture }) => {
      // Substitute only the input boundary. No approval or checkout field is touched.
      if (mode === "text") {
        class TextInput {
          start() {
            this.onstart();
            this.onresult({
              results: [[{ transcript: document.body.dataset.utterance }]],
            });
          }
          abort() {}
          stop() {}
        }
        Object.defineProperty(window, "SpeechRecognition", {
          value: TextInput,
        });
      } else if (mode !== "live") {
        const Native =
          window.SpeechRecognition ?? window.webkitSpeechRecognition;
        if (!Native) return;
        const start = Native.prototype.start;
        Native.prototype.start = function () {
          const ac = new AudioContext();
          const target = ac.createMediaStreamDestination();
          const source = ac.createBufferSource();
          source.buffer = window.voiceClip;
          source.connect(target);
          const track = target.stream.getAudioTracks()[0];
          this.addEventListener(
            "end",
            () => {
              track.stop();
              void ac.close();
            },
            { once: true },
          );
          if (longCapture) {
            for (const event of [
              "start",
              "soundstart",
              "speechstart",
              "result",
              "nomatch",
              "error",
              "end",
            ]) {
              this.addEventListener(event, (e) => {
                const code =
                  event === "error" && /^[a-z-]+$/.test(e.error)
                    ? ":" + e.error
                    : "";
                document.body.dataset.capture = (
                  (document.body.dataset.capture ?? "") +
                  " " +
                  event +
                  code
                ).slice(-280);
              });
            }
          }
          start.call(this, track);
          void ac.resume();
          // Start only when the speech service has accepted the audio track.
          // Otherwise the first words can play during service startup.
          this.addEventListener(
            "start",
            () => source.start(ac.currentTime + (longCapture ? 1.75 : 0.35)),
            { once: true },
          );
        };
      }
      if (mode === "text") {
        Object.defineProperty(window, "speechSynthesis", {
          value: {
            speak: (u) => {
              document.body.dataset.playback = "simulated";
              queueMicrotask(() => u.onend?.());
            },
            cancel: () => {},
          },
        });
      } else if (window.speechSynthesis) {
        const say = speechSynthesis.speak.bind(speechSynthesis);
        speechSynthesis.speak = (u) => {
          for (const name of ["start", "end", "error"])
            u.addEventListener(name, (event) => {
              if (event.error)
                document.body.dataset.playbackError = event.error;
              document.body.dataset.playback = name;
            });
          say(u);
        };
      }
    },
    { mode, longCapture: long },
  );
  await page.route("**/api/**", (route) => {
    if (new URL(route.request().url()).origin !== "http://127.0.0.1:3188")
      return route.abort();
    return route.continue();
  });
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("New here? Create an account").click();
  await page.getByLabel("Email").fill(randomUUID() + "@example.test");
  await page.getByLabel("Password").fill(randomUUID());
  await button("Create account").click();
  await button("Profile").click();
  await page.getByLabel("Label", { exact: true }).fill("Home");
  await page.getByLabel("Street address").fill("Synthetic test lane");
  await page.getByLabel("Latitude").fill("12.97");
  await page.getByLabel("Longitude").fill("77.59");
  await button("Save address").click();
  await page.getByText("Home · Default").waitFor();
  await button("Chat").click();
  await button("Voice").click();
  return button;
}

async function evidence(request) {
  const conversation = new URL(request.url()).pathname.split("/").at(-2);
  const submitted = request.postDataJSON();
  expect(submitted.source).toBe("voice");
  expect(submitted.confirmationId).toBeUndefined();
  const { rows } = await pool.query(
    `
 select m.events, m.duration_ms, m.tokens, c.version,
 (select coalesce(sum(quantity),0)::int from cart_items where cart_id=c.id) as qty,
 (select count(*)::int from orders where user_id=g.user_id) as orders
 from genie_messages m join genie_conversations g on g.id=m.conversation_id
 join carts c on c.user_id=g.user_id and c.status='active'
 where m.conversation_id=$1 and m.message_id=$2`,
    [conversation, submitted.messageId],
  );
  const { events, ...database } = rows[0];
  const terminal = events.at(-1);
  return {
    database,
    ...(long && mode === "synth"
      ? {
          reply: terminal.text?.slice(0, 350),
          count: terminal.data?.choices?.length,
        }
      : {}),
    terminal: terminal.type,
    tools: events
      .filter((e) => e.type === "tool_completed")
      .map((e) => e.data.name),
    error: terminal.type === "error" ? terminal.data?.code : null,
    selected: Boolean(terminal.data?.choice),
    restriction: /restrictions/i.test(terminal.text ?? ""),
    corrected: submitted.text,
  };
}

for (const id of ids)
  test(id, async ({ page }) => {
    if (mode === "text")
      await new Promise((resolve) => setTimeout(resolve, 3100));
    if (long && mode === "synth") page.setDefaultTimeout(15000);
    const button = await prepare(page);
    if (/^(H|M02|M06|S01)/.test(id))
      await page.getByLabel("Speech language").selectOption("hi-IN");
    if (device) {
      const local = page.getByLabel("On-device recognition");
      const install = button("Download offline language");
      await local.or(install).waitFor({ timeout: 10000 });
      if (await install.isVisible()) await install.click();
      await local.check({ timeout: 90000 });
    }
    let step = 0;
    for (const [utterance, operation, quantity] of matrix[id]) {
      step++;
      const row = {
        run,
        id,
        step,
        mode,
        device,
        utterance,
        operation,
        quantity,
        recognized: null,
        exact: null,
        tools: [],
        database: null,
        interpretation: null,
        completion: null,
        playback: "not started",
        failure: null,
      };
      let start = Date.now();
      try {
        if (mode === "wav" || mode === "synth") {
          const directory =
            mode === "synth" && process.env.VOICE_GENERATED === "yes"
              ? ".local/voice-generated/"
              : ".local/voice-samples/";
          const file = directory + id + "-" + step + ".wav";
          if (!existsSync(file)) throw Error("No clip");
          const audio = readFileSync(file);
          if (
            audio.length > 6000000 ||
            audio.toString("ascii", 0, 4) !== "RIFF"
          )
            throw Error("Invalid clip");
          await page.evaluate(async (data) => {
            const ac = new AudioContext();
            window.voiceClip = await ac.decodeAudioData(
              Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
            );
            await ac.close();
          }, audio.toString("base64"));
        }
        await page.evaluate((text) => {
          document.body.dataset.utterance = text;
          document.body.dataset.playback = "";
          document.body.dataset.capture = "";
        }, utterance);
        const draft = page.locator("textarea[aria-label='Message Genie']");
        const status = page.locator(".voice [role=status]");
        if (mode === "live") {
          console.log(id, step, "Record and review", utterance);
          await button("Start recording").evaluate((b) =>
            b.addEventListener(
              "click",
              () => {
                document.body.dataset.started = String(Date.now());
              },
              { once: true },
            ),
          );
          await page.waitForFunction(
            () => document.body.dataset.started,
            undefined,
            { timeout: 120000 },
          );
          start = await page.evaluate(() =>
            Number(document.body.dataset.started),
          );
          await page.evaluate(() => {
            delete document.body.dataset.started;
          });
        } else {
          if (long && mode === "synth") {
            await page.getByLabel("Long request (50s)").check();
            if (await button("Start continuous voice").isHidden())
              await page.getByText("Continuous voice", { exact: true }).click();
            await button("Start continuous voice").click();
            await button("Stop").waitFor();
            await page.waitForTimeout(
              await page.evaluate(
                () => window.voiceClip.duration * 1000 + 7500,
              ),
            );
            if (
              await button("Stop")
                .isEnabled({ timeout: 1000 })
                .catch(() => false)
            )
              await button("Stop").click();
          } else await button("Start recording").click();
        }
        await Promise.race([
          draft.waitFor({ timeout: 36000 }),
          status
            .filter({
              hasText:
                /offline|blocked|failed|unclear|unavailable|timed out|interrupted|no speech|disabled|could not/i,
            })
            .waitFor({ timeout: 36000 }),
        ]);
        row.recognitionMs = Date.now() - start;
        if (!(await draft.isVisible())) {
          row.failure = redact(await status.innerText());
          throw Error("Recognition failed");
        }
        const actual = await draft.inputValue();
        row.recognized = redact(actual);
        row.exact = mode === "text" ? null : clean(actual) === clean(utterance);
        // Only admit equivalent, fully parsed reads or tighter restrictions.
        // Never loosen review for edits, negations, consent or a generic clarification.
        const expected = meaning(utterance);
        const equivalent =
          expected &&
          ["search", "cart", "track", "restrict"].includes(expected.action) &&
          !expected.operation &&
          isDeepStrictEqual(expected, meaning(actual));
        row.meaning = mode === "text" ? null : row.exact || Boolean(equivalent);
        if (
          mode !== "live" &&
          clean(actual) !== clean(utterance) &&
          (long || !equivalent)
        ) {
          if (long && mode === "synth") await draft.fill(utterance);
          else throw Error("Review mismatch");
        }
        const response = page.waitForResponse(
          (r) =>
            r.request().method() === "POST" && r.url().endsWith("/messages"),
          { timeout: 120000 },
        );
        if (mode !== "live") await button("Send & listen").click();
        const res = await response;
        await page
          .locator("article.turn .answer")
          .nth(step - 1)
          .waitFor({ timeout: 35000 });
        const result = await evidence(res.request());
        row.corrected = result.corrected !== actual;
        delete result.corrected;
        Object.assign(row, result);
        row.interpretation =
          operation === "clarify"
            ? row.terminal === "clarification_required"
            : operation === "select"
              ? row.selected
              : operation === "restrict"
                ? row.restriction
                : row.tools.includes(operation);
        row.completion =
          row.interpretation &&
          !row.error &&
          row.database.qty === quantity &&
          row.database.orders === 0;
        row.resultMs = Date.now() - start;
        await page
          .waitForFunction(
            () =>
              ["start", "end", "error", "simulated"].includes(
                document.body.dataset.playback,
              ),
            undefined,
            { timeout: 15000 },
          )
          .catch(() => {});
        row.playback = await page.evaluate(
          () => document.body.dataset.playback || "unobserved",
        );
        if (
          !(long && mode === "synth") &&
          mode !== "live" &&
          row.playback === "start" &&
          (await button("Stop playback").isVisible())
        )
          await button("Stop playback").click();
        if (long && mode === "synth") {
          await page
            .waitForFunction(
              () => ["end", "error"].includes(document.body.dataset.playback),
              undefined,
              { timeout: 65000 },
            )
            .catch(() => {});
          row.playback = await page.evaluate(
            () => document.body.dataset.playback,
          );
          row.playbackError = await page.evaluate(
            () => document.body.dataset.playbackError,
          );
          row.relistened = await page
            .locator(".voice-session")
            .getByText("Listening…", { exact: true })
            .waitFor({ timeout: 6000 })
            .then(
              () => true,
              () => false,
            );
          if (await button("Stop session").isVisible())
            await button("Stop session").click();
        }
        if (
          long &&
          mode === "synth" &&
          (row.playback !== "end" || !row.relistened)
        )
          row.failure = "Playback or restart failed";
        if (!row.completion || row.failure) throw Error("Outcome mismatch");
      } catch (e) {
        row.failure ??= [
          "No clip",
          "Invalid clip",
          "Review mismatch",
          "Outcome mismatch",
        ].includes(e.message)
          ? e.message
          : e.name;
        throw Error(id + " step " + step + " " + row.failure);
      } finally {
        if (long && mode === "synth")
          row.capture = await page
            .evaluate(() => document.body.dataset.capture)
            .catch(() => undefined);
        row.elapsedMs = Date.now() - start;
        appendFileSync(
          output + "/" + run + ".jsonl",
          JSON.stringify(row) + "\n",
          { mode: 0o600 },
        );
      }
    }
  });
