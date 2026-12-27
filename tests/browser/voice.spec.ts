import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

async function open(page: Page, supported = true, evaluation = false) {
  await page.addInitScript((available) => {
    // Only the speech boundary is synthetic. Auth, SSE, MCP and the database are real.
    class Recognition {
      static async available() {
        return document.body.dataset.pack ?? "available";
      }
      static install() {
        return new Promise<boolean>(() => {});
      }
      get processLocally() {
        return document.body.dataset.local === "yes";
      }
      set processLocally(value: boolean) {
        document.body.dataset.local = value ? "yes" : "no";
      }
      lang = "";
      continuous = false;
      interimResults = false;
      onend!: () => void;
      onstart!: () => void;
      onresult!: (e: unknown) => void;
      onerror!: (e: unknown) => void;
      start() {
        document.body.dataset.language = this.lang;
        document.body.dataset.starts = String(
          Number(document.body.dataset.starts ?? 0) + 1,
        );
        if (document.body.dataset.liveTest && this.interimResults) {
          this.onstart();
          const output = (text: string, isFinal: boolean) =>
            this.onresult({
              results: [
                Object.assign([{ transcript: text, confidence: 0.99 }], {
                  isFinal,
                }),
              ],
            });
          output("add the first one", false);
          document.addEventListener("revise", () => output("show dosa", true), {
            once: true,
          });
          return;
        }
        if (document.body.dataset.queue) {
          const queue = JSON.parse(document.body.dataset.queue) as string[];
          const next = queue.shift();
          document.body.dataset.queue = JSON.stringify(queue);
          document.body.dataset.autoTranscript = next ?? "";
        }
        if (document.body.dataset.autoTranscript) {
          const text = document.body.dataset.autoTranscript;
          const alternatives: Record<string, string[]> = JSON.parse(
            document.body.dataset.alternatives ?? "{}",
          );
          const results = [
            [
              {
                transcript: text,
                confidence:
                  document.body.dataset.zeroConfidence === text ||
                  (document.body.dataset.singleShotZero && !this.continuous)
                    ? 0
                    : 0.99,
              },
              ...(alternatives[text] ?? []).map((transcript) => ({
                transcript,
                confidence: 0.4,
              })),
            ],
          ];
          queueMicrotask(() => {
            this.onresult({
              results,
            });
            this.onresult({
              results,
            });
          });
        }
        this.onstart();
        if (this.continuous && !document.body.dataset.autoTranscript)
          this.onresult({ results: [[{ transcript: "Show dosa" }]] });
        const error = document.body.dataset.failure;
        if (error === "sound") {
          (this as unknown as { onsoundstart: () => void }).onsoundstart();
          this.onerror({ error: "no-speech" });
          this.stop();
          return;
        }
        if (error === "nomatch") {
          (this as unknown as { onnomatch: () => void }).onnomatch();
          this.stop();
          return;
        }
        if (error) {
          this.onerror({ error });
          this.stop();
        }
      }
      stop() {
        if (document.body.dataset.silentStop) return;
        if (this.continuous && document.body.dataset.autoTranscript) {
          this.onend();
          return;
        }
        if (this.continuous) {
          this.onresult({
            results: [
              [{ transcript: "Show dosa" }],
              [{ transcript: " without peanuts" }],
            ],
          });
          this.onend();
          return;
        }
        const results = [
          [
            { transcript: "add D0002", confidence: 0.45 },
            { transcript: "add D0003", confidence: 0.3 },
          ],
        ];
        this.onresult({ results });
        this.onresult({ results });
      }
      abort() {}
    }
    for (const key of ["SpeechRecognition", "webkitSpeechRecognition"])
      Object.defineProperty(window, key, {
        value: available ? Recognition : undefined,
      });
    Object.defineProperty(window, "speechSynthesis", {
      value: {
        speak: (u: SpeechSynthesisUtterance) => {
          document.body.dataset.spoken = u.text;
          if (u.text.startsWith("Simulated order"))
            document.body.dataset.review = u.text;
          if (document.body.dataset.finishSpeech)
            queueMicrotask(() => {
              u.onend?.(new Event("end") as SpeechSynthesisEvent);
            });
        },
        cancel: () => {
          delete document.body.dataset.spoken;
        },
      },
    });
  }, supported);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  if (evaluation) {
    const auth = await page.request.post("/api/eval/token", {
      data: { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 },
    });
    expect(auth.ok()).toBe(true);
    const { token } = await auth.json();
    const conversation = await page.request.post("/api/genie/conversations", {
      headers: { Authorization: "Bearer " + token },
      data: {},
    });
    expect(conversation.ok()).toBe(true);
    const { conversationId: id } = await conversation.json();
    await page.addInitScript(
      (value) =>
        sessionStorage.setItem("twiggy.session", JSON.stringify(value)),
      { token, id, lines: [] },
    );
    await page.goto("/");
  } else {
    await page.goto("/");
    await button("New here? Create an account").click();
    await page.getByLabel("Email").fill(randomUUID() + "@example.test");
    await page.getByLabel("Password").fill(randomUUID());
    await button("Create account").click();
  }
  await button("Voice settings").click();
  return button;
}

test("unsupported speech leaves typing available", async ({ page }) => {
  const button = await open(page, false);
  await expect(
    page.getByText(/Speech recognition is unavailable/),
  ).toBeVisible();
  await page.getByLabel("Message Genie").fill("View cart");
  await expect(button("Send message")).toBeEnabled();
});
test("denial and offline recognition never send requests", async ({ page }) => {
  const button = await open(page);
  for (const [error, notice] of [
    ["not-allowed", "Microphone blocked"],
    ["network", "Speech service offline"],
    ["sound", "Sound detected but no transcript"],
    ["no-speech", "No speech detected. Check your microphone"],
  ]) {
    await page.evaluate((e) => {
      document.body.dataset.failure = e;
    }, error);
    await button("Start recording").click();
    await expect(page.getByText(new RegExp(notice))).toBeVisible();
    await expect(button("Send message")).toBeDisabled();
  }
});
test("review, correct and replay a lost voice turn without adding twice", async ({
  page,
}) => {
  const button = await open(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.postData()!);
  });
  await page.getByLabel("Speech language").selectOption("hi-IN");
  await button("Start recording").click();
  await expect(page.locator("body")).toHaveAttribute("data-language", "hi-IN");
  await button("Stop").click();
  const input = page.getByLabel("Message Genie");
  await expect(input).toHaveValue("add D0002");
  expect(sent).toHaveLength(0);
  await page.getByText("Review alternatives", { exact: true }).click();
  await page.getByRole("button", { name: /Alternative 1/ }).click();
  await expect(input).toHaveValue("add D0003");
  await page.getByRole("button", { name: /Original ·/ }).click();
  await expect(input).toHaveValue("add D0002");
  expect(sent).toHaveLength(0);
  await input.fill("add D0001");
  await page.route(
    "**/messages",
    async (route) => {
      const res = await route.fetch();
      expect(res.ok()).toBe(true);
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await button("Send & listen").click();
  await button("Retry same message").click();
  await expect(
    page.getByText(
      "Subtotal ₹343. Delivery quote unavailable. Check your saved address and restaurant city.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[0]).toBe(sent[1]);
  expect(JSON.parse(sent[0])).toMatchObject({
    source: "voice",
    text: "add D0001",
  });
  await expect(page.locator("body")).toHaveAttribute("data-spoken", /.+/);
  await button("Stop playback").click();
  await expect(page.locator("body")).not.toHaveAttribute("data-spoken", /.+/);
  await input.fill("View cart");
  await button("Send message").click();
  await expect(
    page.getByText(
      "Subtotal ₹343. Delivery quote unavailable. Check your saved address and restaurant city.",
      { exact: true },
    ),
  ).toHaveCount(2);
  expect(JSON.parse(sent[2]).source).toBe("typed");
});

test("mobile recording can be discarded before submission", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const button = await open(page);
  await button("Start recording").click();
  await expect(page.locator("body")).toHaveAttribute("data-language", "en-IN");
  await button("Discard").click();
  await expect(page.getByLabel("Message Genie")).toHaveValue("");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await button("Start recording").click();
  await button("Stop").click();
  await button("Discard draft").click();
  await expect(button("Send message")).toBeDisabled();
  await test.step("long requests retain late exclusions and wait for review", async () => {
    const input = page.getByLabel("Message Genie");
    await page.getByLabel("Long request").check();
    await button("Start recording").click();
    await expect(input).toHaveValue("");
    await button("Discard").click();
    await expect(input).toHaveValue("");
    await button("Start recording").click();
    await button("Stop").click();
    await expect(input).toHaveValue("Show dosa without peanuts");
    await expect(button("Send & listen")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".turn")).toHaveCount(0);
  });
});

test("voice review and send are visible together on short and narrow screens", async ({
  page,
}) => {
  const button = await open(page);
  await button("Start recording").click();
  await button("Stop").click();
  for (const [width, height] of [
    [1280, 600],
    [781, 560],
    [820, 560],
    [390, 670],
    [360, 560],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height });
    // Wider system fonts must wrap the actions, not squeeze the warning
    // into a vertical strip that pushes the transcript out of the window.
    await page.evaluate((wide) => {
      document.body.style.letterSpacing = wide ? "1.5px" : "";
    }, width === 781);
    await expect
      .poll(() =>
        page.locator(".review-bar > strong").evaluate((el) => el.clientWidth),
      )
      .toBeGreaterThanOrEqual(200);
    const draft = page.getByLabel("Message Genie");
    await expect(draft).toHaveValue("add D0002");
    await expect(draft).toBeInViewport({ ratio: 1 });
    await expect(button("Send & listen")).toContainText("Send & listen");
    await expect(button("Send & listen")).toBeInViewport({ ratio: 1 });
    await expect(button("Discard draft")).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if ([390, 1280].includes(width))
      await page.screenshot({ path: ".local/review-" + width + ".png" });
  }
});

test("Hinglish voice asks for a missing list, then adds only after a fresh request", async ({
  page,
}) => {
  const button = await open(page);
  await page.getByLabel("Speech language").selectOption("hi-IN");
  async function ordinal() {
    await button("Start recording").click();
    await button("Stop").click();
    await page.getByLabel("Message Genie").fill("pehla wala add karo");
    await button("Send & listen").click();
  }
  await ordinal();
  const first = page.locator(".answer .dish strong").first();
  await expect(first).toBeVisible({ timeout: 30000 });
  await expect(page.getByText("Your cart is empty")).toBeVisible();
  const name = (await first.innerText()).replace(/^1\.\s*/, "");
  await expect(page.getByText(/Abhi kuch add nahi hua/)).toBeVisible();
  await ordinal();
  await expect(page.locator("aside")).toContainText(name, { timeout: 30000 });
  await expect(
    page.getByText("add to cart · Completed", { exact: true }),
  ).toHaveCount(1);
});

test("two network failures with late results, then a fresh on-device draft", async ({
  page,
}) => {
  const button = await open(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.method());
  });
  await page.evaluate(() => {
    document.body.dataset.failure = "network";
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    await button("Start recording").click();
    await expect(page.getByText(/Speech service offline/)).toBeVisible();
    await expect(page.getByLabel("Message Genie")).toHaveValue("");
  }
  await page.evaluate(() => {
    delete document.body.dataset.failure;
  });
  await page.getByLabel("On-device recognition").check();
  await button("Start recording").click();
  await expect(page.locator("body")).toHaveAttribute("data-local", "yes");
  await button("Stop").click();
  await expect(page.getByText(/Low confidence/)).toBeVisible();
  await page.getByText("Review alternatives", { exact: true }).click();
  await expect(page.locator(".voice-versions mark")).toContainText(
    "45% confidence",
  );
  await expect(page.locator(".voice-versions")).toContainText("30% confidence");
  await page.getByLabel("Message Genie").fill("Show dosa");
  await expect(page.locator(".voice-versions mark")).toContainText("add D0002");
  await button("Discard draft").click();
  expect(sent).toHaveLength(0);
});
test("offline browser, interrupted capture and silence timeout leave typing available", async ({
  page,
}) => {
  const button = await open(page);
  await page.context().setOffline(true);
  await button("Start recording").click();
  await expect(page.getByText(/device appears offline/)).toBeVisible();
  await page.context().setOffline(false);
  await page.evaluate(() => {
    document.body.dataset.failure = "aborted";
  });
  await button("Start recording").click();
  await expect(page.getByText(/Recording interrupted/)).toBeVisible();
  await page.evaluate(() => {
    delete document.body.dataset.failure;
  });
  await page.clock.install();
  await button("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(page.getByText(/Recording timed out/)).toBeVisible();
  await page.getByLabel("Message Genie").fill("View cart");
  await expect(button("Send message")).toBeEnabled();
});

test("an unresponsive device download releases recording without a silent switch", async ({
  page,
}) => {
  const button = await open(page);
  await page.clock.install();
  await page.evaluate(() => {
    document.body.dataset.pack = "downloadable";
  });
  await page.getByLabel("Speech language").selectOption("hi-IN");
  await button("Download offline language").click();
  await expect(button("Start recording")).toBeDisabled();
  await page.clock.fastForward(46000);
  await expect(button("Start recording")).toBeEnabled();
  await expect(page.getByText(/download incomplete/i)).toBeVisible();
});
test("no match, lost stop and a new draft never submit the old recording", async ({
  page,
}) => {
  const button = await open(page);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.method());
  });
  await page.clock.install();
  await page.evaluate(() => {
    document.body.dataset.failure = "nomatch";
  });
  await button("Start recording").click();
  await expect(page.getByText(/speech unclear/i)).toBeVisible();
  await page.evaluate(() => {
    delete document.body.dataset.failure;
    document.body.dataset.silentStop = "yes";
  });
  await button("Start recording").click();
  await button("Stop").click();
  await expect(page.getByText(/Transcribing/)).toBeVisible();
  await page.clock.fastForward(11000);
  await expect(page.getByText(/Recording timed out/)).toBeVisible();
  await page.evaluate(() => {
    delete document.body.dataset.silentStop;
  });
  await button("Start recording").click();
  await button("Stop").click();
  await page.getByLabel("Message Genie").fill("wrong quantity ".repeat(35));
  await page.setViewportSize({ width: 360, height: 410 });
  await expect(button("Send & listen")).toBeInViewport({ ratio: 1 });
  await button("Record again").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
  await button("Discard").click();
  await expect(page.getByLabel("Message Genie")).toHaveValue("");
  expect(sent).toHaveLength(0);
});
test("stalled playback stops and releases the microphone", async ({ page }) => {
  const button = await open(page);
  await page.clock.install();
  await button("Start recording").click();
  await button("Stop").click();
  await page.getByLabel("Message Genie").fill("Show dosa");
  await button("Send & listen").click();
  await expect(button("Stop playback")).toBeVisible();
  await page.clock.fastForward(61000);
  await expect(page.getByText(/Playback timed out/)).toBeVisible();
  await button("Start recording").click();
  await expect(page.getByText(/Listening/)).toBeVisible();
});

test("continuous session relistens after playback and stops on explicit pause", async ({
  page,
}) => {
  const button = await open(page, true, true);

  await page.evaluate(() => {
    document.body.dataset.autoTranscript = "Show dosa";
    document.body.dataset.finishSpeech = "yes";
  });
  await page.getByLabel("Auto-send clear discovery requests").check();
  await button("Start continuous voice").click();
  await expect
    .poll(async () =>
      Number(await page.locator("body").getAttribute("data-starts")),
    )
    .toBeGreaterThanOrEqual(2);
  await button("Pause session").click();
  const starts = await page.locator("body").getAttribute("data-starts");
  await page.waitForTimeout(750);
  expect(await page.locator("body").getAttribute("data-starts")).toBe(starts);
  await button("Stop session").click();
  await expect(button("Start continuous voice")).toBeVisible();
});
test("continuous session reviews cart edits and never auto-submits duplicates", async ({
  page,
}) => {
  const button = await open(page, true, true);

  await page.evaluate(() => {
    document.body.dataset.autoTranscript = "add D0002";
  });
  await page.getByLabel("Auto-send clear discovery requests").check();
  await button("Start continuous voice").click();
  await expect(page.getByLabel("Message Genie")).toHaveValue("add D0002");
  await expect(button("Send & listen")).toBeVisible();
  await button("Stop session").click();
  await button("Discard draft").click();
  await expect(page.getByLabel("Message Genie")).toHaveValue("");
});

test("continuous sessions keep long capture through pauses and review the complete draft", async ({
  page,
}) => {
  const button = await open(page, true, true);
  await page.getByLabel("Long request (50s)").check();

  await button("Start continuous voice").click();
  await expect(button("Stop")).toBeVisible();
  await expect(page.getByLabel("Message Genie")).toHaveValue("");
  await button("Stop").click();
  await expect(page.getByLabel("Message Genie")).toHaveValue(
    "Show dosa without peanuts",
  );
  await button("Stop session").click();
});
test("sound with no transcript retries only once in continuous mode", async ({
  page,
}) => {
  const button = await open(page, true, true);

  await page.evaluate(() => {
    document.body.dataset.failure = "sound";
  });
  await button("Start continuous voice").click();
  await expect(page.getByText("Voice session needs attention")).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page.locator("body")).toHaveAttribute("data-starts", "2");
  await expect(button("Send message")).toBeDisabled();
});

for (const decision of ["confirm", "नहीं", "maybe", "stop"]) {
  test(
    "continuous spoken preview handles " +
      decision +
      " without duplicate actions",
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      await page.evaluate((decision) => {
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.queue = JSON.stringify([
          "show dosa",
          "add the first one",
          "preview order",
          decision,
          ...(decision === "maybe" ? ["stop"] : []),
        ]);
      }, decision);
      await button("Voice settings").click();
      if (decision === "confirm")
        await page.screenshot({ path: ".local/handsfree-ready.png" });
      if (decision === "नहीं")
        await page.setViewportSize({ width: 390, height: 844 });
      await button("Start continuous voice").click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-review",
        /1 times Dosa fixture 1.*Delivery fee 0 rupees.*Final total 343 rupees.*Deliver to .+, Bengaluru/,
        { timeout: 20000 },
      );
      if (decision === "नहीं")
        await page.screenshot({
          path: ".local/handsfree-mobile.png",
          mask: [page.locator(".paper small")],
        });
      if (decision === "confirm")
        await expect(
          page.getByText("Order placed.", { exact: true }),
        ).toBeVisible();
      else if (decision === "नहीं") {
        await expect(page.getByText(/Preview dismissed/)).toBeVisible();
        await button("Stop session").click();
      } else await expect(button("Start continuous voice")).toBeVisible();
      await expect(button("Start continuous voice")).toBeVisible();
      const starts = await page.locator("body").getAttribute("data-starts");
      await page.waitForTimeout(700);
      expect(await page.locator("body").getAttribute("data-starts")).toBe(
        starts,
      );
      expect(sent).toEqual([
        "show dosa",
        "add the first one",
        "preview order",
        ...(["confirm", "नहीं"].includes(decision) ? [decision] : []),
      ]);
      if (decision !== "confirm")
        await expect(
          page.getByText("Order placed.", { exact: true }),
        ).toHaveCount(0);
    },
  );
}

test("blocked automatic restart requires an explicit gesture and never records over playback", async ({
  page,
}) => {
  const button = await open(page, true, true);
  await page.evaluate(() => {
    document.body.dataset.queue = JSON.stringify(["Show dosa", "confirm"]);
  });
  await button("Start continuous voice").click();
  await expect(page.locator("body")).toHaveAttribute("data-spoken", /.+/);
  await page.waitForTimeout(750);
  await expect(page.locator("body")).toHaveAttribute("data-starts", "1");
  await button("Pause session").click();
  await page.evaluate(() => {
    document.body.dataset.failure = "not-allowed";
    delete document.body.dataset.queue;
    delete document.body.dataset.autoTranscript;
  });
  await button("Resume session").click();
  await expect(page.getByText("Voice session needs attention")).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.locator("body")).toHaveAttribute("data-starts", "2");
  await page.evaluate(() => {
    delete document.body.dataset.failure;
  });
  await button("Resume session").click();
  await expect(page.locator("body")).toHaveAttribute("data-starts", "3");
  await button("Stop session").click();
});
test("misheard ordinal needs explicit consent and conflicting checkout alternatives require another turn", async ({
  page,
}) => {
  const button = await open(page, true, true);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.postDataJSON().text);
  });
  await page.evaluate(() => {
    document.body.dataset.finishSpeech = "yes";
    document.body.dataset.queue = JSON.stringify([
      "show dosa",
      "happy first one",
      "yes",
      "preview order",
      "येस कन्फर्म",
      "confirm",
      "Confirm the order.",
    ]);
    document.body.dataset.zeroConfidence = "येस कन्फर्म";
    document.body.dataset.alternatives = JSON.stringify({
      "happy first one": ["add the first one"],
      confirm: ["no"],
      "Confirm the order.": ["confirm", "yes confirm"],
    });
    const synth = window.speechSynthesis;
    const say = synth.speak.bind(synth);
    synth.speak = (u) => {
      if (u.text.includes("Did you mean")) document.body.dataset.asked = "yes";
      if (u.text.includes("Nothing approved"))
        document.body.dataset.retried = "yes";
      say(u);
    };
  });
  await button("Voice settings").click();
  await button("Start continuous voice").click();
  await expect(page.getByText("Order placed.", { exact: true })).toBeVisible({
    timeout: 20000,
  });
  await expect(page.locator("body")).toHaveAttribute("data-asked", "yes");
  await expect(page.locator("body")).toHaveAttribute("data-retried", "yes");
  await expect(button("Start continuous voice")).toBeVisible();
  expect(sent).toEqual([
    "show dosa",
    expect.stringMatching(/^add D/),
    "preview order",
    "Confirm the order.",
  ]);
});
for (const long of [false, true])
  test(
    "a reviewed meal search can reach a single bound placement without clicks after Start, long=" +
      long,
    async ({ page }) => {
      const button = await open(page, true, true);
      const query =
        "Mujhe dinner ke liye vegetarian dosa ya idli chahiye jo 40 minutes ke andar deliver ho sake. Total budget 490 rupaye delivery ke saath hai. Pehle options dikhao, cart mein kuch add mat karna." +
        (long ? "”" : "");
      const sent: Array<{ text: string; source: string; bound: boolean }> = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST") {
          const m = r.postDataJSON();
          sent.push({
            text: m.text,
            source: m.source,
            bound: !!m.confirmationId && !!m.voiceChallenge,
          });
        }
      });
      await page.getByLabel(/Read back supported/).check();
      if (long) {
        await page.getByLabel("Long request (50s)").check();
        // Reproduce Chrome returning zero for single-shot review and checkout.
        await page.evaluate(() => {
          document.body.dataset.singleShotZero = "yes";
        });
      }
      await page.evaluate((q) => {
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.queue = JSON.stringify([
          q,
          "confirm",
          "send search",
          "add the first one",
          "preview order",
          "Confirm this order",
        ]);
        const synth = window.speechSynthesis;
        const say = synth.speak.bind(synth);
        synth.speak = (u) => {
          if (u.text.includes(q)) document.body.dataset.read = "yes";
          if (u.text.startsWith("Nothing sent"))
            document.body.dataset.blocked = "yes";
          say(u);
        };
      }, query);
      await button("Start continuous voice").click();
      await expect(
        page.getByText(/^(Order placed\.|Order place ho gaya\.)$/),
      ).toBeVisible({ timeout: 25000 });
      await expect(page.locator("body")).toHaveAttribute("data-read", "yes");
      await expect(page.locator("body")).toHaveAttribute("data-blocked", "yes");
      await expect(page.locator("body")).toHaveAttribute(
        "data-review",
        /1 times .*Delivery fee .*Final total .*Deliver to .+, Bengaluru/,
      );
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toEqual(
        [query, "add the first one", "preview order", "Confirm this order"].map(
          (text, i) => ({ text, source: "voice", bound: i === 3 }),
        ),
      );
    },
  );
test("live words are visible before final recognition and cannot send a tentative cart command", async ({
  page,
}) => {
  const button = await open(page, true, true);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.postDataJSON().text);
  });
  await button("Voice settings").click();
  await page.setViewportSize({ width: 390, height: 720 });
  await page.evaluate(() => {
    document.body.dataset.liveTest = "true";
  });
  await button("Start continuous voice").click();
  const live = page.getByRole("region", { name: "Live transcript" });
  await expect(live).toContainText("add the first one");
  await expect(live).toBeInViewport({ ratio: 1 });
  await expect(button("Stop session")).toBeInViewport();
  expect(sent).toEqual([]);
  await page.evaluate(() => document.dispatchEvent(new Event("revise")));
  await expect(live).toHaveCount(0);
  await expect.poll(() => sent).toEqual(["show dosa"]);
  await button("Stop session").click();
});
for (const only of [true, false])
  test(
    "misheard dish number waits for a named correction and separate spoken search review, only=" +
      only,
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      await page.getByLabel(/Read back supported/).check();
      await page.getByLabel(/Long request/).check();
      await page.evaluate((only) => {
        document.body.dataset.alternatives = JSON.stringify({
          "only idli": ["only"],
        });
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.queue = JSON.stringify([
          "Mujhe dinner ke liye vegetarian 200 ya Idli chahie Jo 40 mins ke andar deliver ho sake total budget 490 delivery Ke Sath Hai " +
            (only ? "Pahle option" : "mat karna"),
          "confirm",
          only ? "only idli" : "Dosa",
          "send search",
          "stop",
        ]);
        const synth = window.speechSynthesis;
        const say = synth.speak.bind(synth);
        synth.speak = (u) => {
          if (u.text.includes("number 200"))
            document.body.dataset.question = "yes";
          if (u.text.startsWith("Corrected search:"))
            document.body.dataset.corrected = u.text;
          say(u);
        };
      }, only);
      await button("Start continuous voice").click();
      await expect(page.locator("body")).toHaveAttribute(
        "data-question",
        "yes",
        {
          timeout: 15000,
        },
      );
      await expect(page.locator("body")).toHaveAttribute(
        "data-corrected",
        only ? /vegetarian idli chahie/i : /dosa ya idli/i,
      );
      // Synthetic catalog has dosa but no idli.
      if (only)
        await expect(page.locator(".answer")).toContainText(
          /match nahi mila|No delivery matches|No eligible matches/i,
        );
      else
        await expect(page.locator(".answer .dish").first()).toBeVisible({
          timeout: 10000,
        });
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toEqual([
        expect.stringMatching(
          only ? /vegetarian idli.*490/i : /dosa ya idli.*490/i,
        ),
      ]);
    },
  );

for (const [dish, query] of [
  [
    "dosa",
    "Mujhe dinner ke liye vegetarian dosa ya Idli chahie Jo 40 mins ke andar deliver ho sake total budget 490 delivery Ke Sath Hai Pahle option dikhao",
  ],
  [
    "biryani",
    "Kal lunch ke liye veg biryani chahiye jo 45 minutes ke andar deliver ho sake total budget 510 delivery ke saath hai pehle options dikhao",
  ],
  [
    "paneer",
    "Aaj dinner ke liye paneer ya paratha dikhao vegetarian hoon budget 560 including delivery 35 minutes ke andar sirf options dikhao",
  ],
  [
    "rice",
    "Mujhe rice ya pulao chahiye delivery ke sath budget 450 hai 38 minutes ke andar pehle option dikhao cart mein kuch add mat karna",
  ],
] as const)
  test(
    "clear long discovery without a second send command: " + dish,
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      await page.getByLabel(/Long request/).check();
      await page.evaluate((q) => {
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.queue = JSON.stringify([q, "stop"]);
      }, query);
      await button("Start continuous voice").click();
      await expect(page.locator(".trace").first()).toContainText(
        /search restaurants/i,
        { timeout: 20000 },
      );
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toHaveLength(1);
      expect(sent[0].toLowerCase()).toContain(dish);
    },
  );

for (const unclear of [false, true])
  test(
    "diet review=" +
      unclear +
      " future edit stays in a reviewed discovery and never changes the cart",
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      const text =
        "Mujhe dinner ke liye paneer ya paratha Mein Se Koi Achcha vegetarian option se just karo Jo 40 mins ke andar deliver ho sake total budget 500 rupees delivery Ke Sath Hai Pahle option dikhao Agar bad Mein men quantity Ek karne ko bolun to Kat update karna lekin Meri permission Ke Bina order place bilkul mat karna";
      await page.getByLabel(/Long request/).check();
      await page.evaluate(
        ({ q, unclear }) => {
          document.body.dataset.finishSpeech = "yes";
          document.body.dataset.queue = JSON.stringify(
            unclear
              ? [
                  q.replace("vegetarian", "vajah dariyan"),
                  "confirm",
                  "vegetarian",
                  "send search",
                  "stop",
                ]
              : [q, "send search", "stop"],
          );
        },
        { q: text, unclear },
      );
      await button("Start continuous voice").click();
      await expect(page.locator(".trace").first()).toContainText(
        /search restaurants/i,
        { timeout: 20000 },
      );
      await expect(page.locator(".answer")).toContainText("≤₹500");
      await expect(page.locator(".answer")).toContainText("≤40 min");
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toEqual([text]);
    },
  );

test("reload retains long capture preference but never restarts the microphone", async ({
  page,
}) => {
  const button = await open(page, true, true);
  await page.getByLabel(/Long request/).check();
  await page.reload();
  await expect(button("Start continuous voice")).toBeVisible();
  await button("Voice settings").click();
  await expect(page.getByLabel(/Long request/)).toBeChecked();
  await expect(button("Stop session")).toHaveCount(0);
});

for (const [index, query] of [
  "Mujhe kuch spicy North Indian khana khane ka mann hai, shayad paneer curry ya paratha. Actually, bahut zyada spicy nahi, medium spicy chalega. Delivery 45 minutes ke andar chahiye aur maximum 550 rupees including delivery spend kar sakta hoon. Pehle options batao, phir main decide karunga.",
  "Dekho, mujhe aaj dinner ke liye kuch tasty vegetarian khana order karna hai, lekin pehle options dekhna chahta hoon. Paneer ya rice-based dish chalegi. Mujhe peanuts avoid karne hain, aur delivery bhi jaldi chahiye, preferably 30 se 40 minutes ke andar. Total bill delivery charges mila ke 500 rupees ke andar hona chahiye. Agar koi option match nahi hota toh clearly bata dena, lekin meri permission ke bina cart mein kuch add ya order place mat karna.",
].entries())
  test(
    "multilingual options review sends only discovery " + index,
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      await page.getByLabel(/Long request/).check();
      await page.evaluate((q) => {
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.queue = JSON.stringify([
          q,
          "send search",
          "stop",
        ]);
      }, query);
      await button("Start continuous voice").click();
      await expect(page.locator(".trace").first()).toContainText(
        /search restaurants/i,
        { timeout: 22000 },
      );
      await expect(page.locator(".answer")).toContainText(
        index ? "≤₹500" : "≤₹550",
      );
      await expect(page.locator(".answer")).toContainText(
        index ? "bina peanut" : "prefer medium spice",
      );
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toEqual([query]);
    },
  );

test("Hindi-script discovery preserves long capture for a second meal request", async ({
  page,
}) => {
  const queries = [
    "मुझे कुछ स्पाइसी नॉर्थ इंडियन खाना खाने का मन है शायद पनीर करी या पराठा एक्चुअली बहुत ज्यादा स्पाइसी नहीं मीडियम स्पाइसी चलेगा डिलीवरी 45 मिनट के अंदर चाहिए और मैक्सिमम 550 रुपए इंक्लूडिंग डिलीवरी स्पेंड कर सकता हूं पहले ऑप्शंस बताओ फिर मीन डिसाइड करुंगा",
    "देखो मुझे आज डिनर के लिए कुछ टेस्टी वेजिटेरियन खाना ऑर्डर करना है लेकिन पहले ऑप्शंस देखना चाहता हूं पनीर या राइस बेस्ड डिश चलेगी मुझे पीनट्स अवॉइड करने हैं और डिलीवरी भी जल्दी चाहिए प्रेफरेबली 30 से 40 मिनट के अंदर टोटल बिल डिलीवरी चार्जेस मिला के 500 रुपए के अंदर होना चाहिए अगर कोई ऑप्शन मैच नहीं होता तो बता देना लेकिन मेरी परमिशन के बिना कार्ट में कुछ ऐड या ऑर्डर प्लेस मत करना",
  ];
  const button = await open(page, true, true);
  const sent: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST")
      sent.push(r.postDataJSON().text);
  });
  await page.getByLabel(/Long request/).check();
  await page.getByLabel(/Read back supported/).check();
  await page.evaluate((q) => {
    document.body.dataset.finishSpeech = "yes";
    document.body.dataset.singleShotZero = "yes";
    document.body.dataset.queue = JSON.stringify([
      q[0],
      "सेंड सर्च",
      q[1],
      "सर्च करो",
      "stop",
    ]);
  }, queries);
  await button("Start continuous voice").click();
  await expect(page.locator(".answer")).toHaveCount(2, { timeout: 26000 });
  await expect(page.locator(".answer").first()).toContainText(
    "prefer medium spice",
  );
  await expect(page.locator(".answer").first()).toContainText("≤₹550");
  await expect(page.locator(".answer").last()).toContainText("bina peanut");
  await expect(page.locator(".answer").last()).toContainText("≤₹500");
  await expect(button("Start continuous voice")).toBeVisible();
  expect(sent).toEqual(queries);
});

test("two zero-confidence search decisions pause without losing the original meal", async ({
  page,
}) => {
  const button = await open(page, true, true);
  const query =
    "Show vegetarian paneer or paratha within 45 minutes for a maximum of 480 rupees including delivery.";
  let sends = 0;
  page.on("request", (r) => {
    if (r.url().endsWith("/messages") && r.method() === "POST") sends++;
  });
  await page.getByLabel(/Long request/).check();
  await page.getByLabel(/Read back supported/).check();
  await page.evaluate((q) => {
    document.body.dataset.finishSpeech = "yes";
    document.body.dataset.zeroConfidence = "सर्च करो";
    document.body.dataset.queue = JSON.stringify([
      q,
      "सर्च करो",
      "सर्च करो",
      "send search",
    ]);
  }, query);
  await button("Start continuous voice").click();
  await expect(button("Resume session")).toBeVisible({ timeout: 16000 });
  await expect(page.locator(".transcript textarea")).toHaveValue(query);
  await expect(page.locator("body")).toHaveAttribute("data-starts", "3");
  expect(sends).toBe(0);
});

for (const decision of ["हाँ", "नहीं"])
  test(
    "Hindi conflicting choices need separate consent for the cart and preview " +
      decision,
    async ({ page }) => {
      const button = await open(page, true, true);
      const sent: string[] = [];
      page.on("request", (r) => {
        if (r.url().endsWith("/messages") && r.method() === "POST")
          sent.push(r.postDataJSON().text);
      });
      await page.evaluate((answer) => {
        document.body.dataset.finishSpeech = "yes";
        document.body.dataset.alternatives = JSON.stringify({
          "पहले वाला ऐड करो": ["दूसरा वाला ऐड करो"],
          "ऑर्डर प्रीव्यू दिखाओ": ["ऑर्डर कन्फर्म करो"],
        });
        document.body.dataset.queue = JSON.stringify([
          "show dosa",
          "पहले वाला ऐड करो",
          answer,
          "ऑर्डर प्रीव्यू दिखाओ",
          answer,
          "stop",
        ]);
      }, decision);
      await button("Start continuous voice").click();
      await expect(page.locator("body")).toHaveAttribute("data-starts", "6", {
        timeout: 18000,
      });
      await expect(button("Start continuous voice")).toBeVisible();
      expect(sent).toEqual(
        decision === "हाँ"
          ? ["show dosa", expect.stringMatching(/^add D/), "preview order"]
          : ["show dosa"],
      );
    },
  );
