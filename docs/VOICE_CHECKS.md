# Voice checks

## Reproduce on a disposable database

Build with pnpm build. Set TEST_DATABASE_URL locally to a dedicated loopback PostgreSQL database ending in _synthetic_test, separate from DATABASE_URL. The Playwright server migrates and seeds synthetic data on startup and serves the application on port 3188. Use installed Chrome. Keep the frontend API origin local. The lab uses deterministic Genie without a model key.

~~~powershell
$env:VOICE_MODE = "text"
$env:VOICE_CASES = "M02,M03,S03"
pnpm exec playwright test --config tests/voice/playwright.config.ts
Remove-Item Env:VOICE_CASES
pnpm exec playwright test --config tests/voice/playwright.config.ts
~~~

[Scenarios](../tests/voice/matrix.mjs) E01–10 cover English, H01–10 Hinglish, M01–10 stateful conversations and S01–10 safety and ambiguity. Repeat important edits and approval refusals. Pick one mode per run.

- text simulates recognition and speech output. The UI, streaming server, MCP and PostgreSQL are real.
- live opens Chrome. Follow the prompt, press Start recording, speak, review and correct the draft, then press Send & listen. Verify audibility yourself. Never approve a checkout during this exercise.
- wav uses consented recordings in .local/voice-samples/E01-1.wav and equivalent ID-step names. synth uses the same layout for artificial speech. Both require [recognition from an audio track](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/start). A draft mismatch stops automatic submission. This guard belongs to the test harness. The product relies on human review.

Keep recordings and .local/voice-results/*.jsonl private. Use non-personal utterances only. Browser recognition may send speech to an external service. Review expected and recognized words, corrections, expected operation, observed tools, quantity, order count, playback events, latency and failure per turn. Verify meaning and selected dish manually where the tool alone is insufficient. Playback events cannot prove audible output.

## Evidence and acceptance

40/40 transcript cases passed across 66 turns (10 English, 10 Hinglish, 31 multi-turn and 15 safety turns). M02, M03 and S03 passed again. Upper middle elapsed time was 199 ms with simulated speech. Observed 32 search_restaurants, 27 view_cart, 12 add_to_cart, four set_quantity, two preview_order, one get_menu and one remove_item. No orders. Checks cover expected operations and database effects, with separate language and policy tests. Ranking quality, human speech and Gemini inference require separate evidence.

One synthetic English clip failed exact transcription in 2.19 seconds. Chrome returned “Shiv dosa” for “Show dosa”. The lab stopped before submission. No human recordings were available. Repeat live with varied speeds, noise, interruptions, quantities, negations and speakers where consent permits. Report raw recognition matches over attempted audio, correct intent over correctly transcribed turns and completed eligible tasks over eligible attempts separately. Include failed service attempts and mark corrections. Require at least 95% interpretation and 95% completion, zero unintended orders, unsafe food, duplicate mutations or checkout without approval. Human audio acceptance remains open.

## Failure diagnosis and alternatives

Two earlier browser network events occurred before submission. [The error code](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognitionErrorEvent/error) identifies communication failure but cannot distinguish local connectivity from provider availability. Other turns worked. No evidence ties those errors to a particular locale or permission denial. Fresh Chrome reported a permission prompt and downloadable en-IN and hi-IN packs. Downloadable does not establish installed or working offline recognition. Retry manually or type. Changing language or installing a pack never replays a turn.

| Option | Latency and privacy | Deployment and cost |
| --- | --- | --- |
| Browser service | Network dependent, audio may leave device | No app-managed provider key, availability varies |
| [On-device Web Speech](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) | Initial pack download, local recognition afterwards | Optional on compatible devices, no backend inference load |
| [Gemini audio](https://ai.google.dev/gemini-api/docs/audio) | Upload and inference delay, provider receives audio | Needs consent, upload limits and [model quota and data handling review](https://ai.google.dev/gemini-api/docs/pricing). Free capacity uncertain |
| [Transformers.js](https://huggingface.co/docs/transformers.js/en/index) | Local processing after model download, device dependent | Memory and startup cost on mobile, requires separate benchmarks |

Only browser recognition, optional local packs and typing are enabled. No additional paid service or audio upload endpoint. Alternative latency has not been benchmarked.

## Follow-up audio audit

The hosted human check on 982086b produced ten choices, then one item, then quantity two. The participant confirmed hearing all three replies. This demonstrates three reviewed submissions. Draft retries and corrections were not measured, so raw human recognition accuracy is unknown. A separate hosted Chrome run at 390 × 844 with injected transcripts also verified decrement and undo. Physical mobile remains open.

A subsequent local Chrome run used Windows synthetic speech through a real browser recognition track. It used English system voices, including Romanized input for Hindi. These are poor proxies for Hindi speakers. No human recordings were supplied. The test stops a case at the first mismatch. Of 66 prepared steps only 40 were attempted.

| Group | Exact normalized drafts and expected database outcome | No transcript | Different draft |
| --- | ---: | ---: | ---: |
| English | 2/10 | 1 | 7 |
| Hinglish | 0/10 | 3 | 7 |
| Multi-turn | 0/10 | 10 | 0 |
| Safety | 2/10 | 5 | 3 |

Four of 40 initial drafts matched exactly after normalization. All four passed the operation and state checks. E03 and E04 invoked search_restaurants with playback start observed. S07 and S08 clarified without tools and playback ended. Elapsed times including the playback wait were 18.4, 19.2, 9.2 and 7.4 seconds respectively. No cart change or order was expected or observed for those four. No multi-turn edit reached Genie in this run. The other 36 were stopped by the lab before submission. The application requires the human to review the draft and cannot automatically compare it with a known answer.

Some differences preserved meaning, including currency formatting and “four” for “4”. Others changed words or dropped a clause. A parser check exposed a clarification for spoken integer ratings. The parser now accepts one through five in rating context and asks for clarification on unsupported spoken fractions. The strict audio comparison remains unchanged.

Eight separate recognition-only probes used slow, fast, noisy, repeated, quantity, negation, dish and Hinglish clips. Only negation matched exactly. Fast speech timed out. The other six differed, including a misheard quantity. Four additional probes delaying audio until after recognition started still produced one empty and three different transcripts. No commerce requests were sent by these probes. This does not establish a cause for earlier network events.

Human audio acceptance remains open. The 10% synthetic exact-match and scenario pass rate cannot estimate accuracy for human speakers. The four accepted drafts are too few to certify the 95% targets. Repeat with consented human speech across the full matrix, with original drafts, corrections, timing and playback logged separately. Keep checkout behind trusted approval.

M5 judge rerun repeated M02, M03, M06, S01, S03 and S10 with transcript injection. All six passed. No new human audio was collected. The earlier three reviewed microphone submissions and 4/40 synthetic audio result remain separate.

## M6B reliability checks, 23 December 2026

Use the published UI only for manual microphone checks. Build locally with VITE_API_ORIGIN unset before using the lab. Local browser requests to off-machine API paths are blocked by the lab. The lab never records microphone audio. Keep local evidence private because it can include draft text.

### Repeatable synthetic audio

On Windows with local SAPI voices, run these commands from the repository root after the database setup above. This generator writes only into the ignored .local/voice-generated directory. It leaves consented samples alone.

~~~powershell
./tests/voice/generate.ps1
$env:VOICE_MODE = "synth"
$env:VOICE_GENERATED = "yes"
Remove-Item Env:VOICE_CASES -ErrorAction SilentlyContinue
pnpm exec playwright test --config tests/voice/playwright.config.ts *> .local/voice-run.log
node tests/voice/report.mjs .local/voice-run.log
~~~

To test device packs separately, set VOICE_DEVICE=yes. A pack must install and become available before recording. A missing pack is a blocked run. To use consented recordings, use wav mode and the original voice-samples location. Never point the synthetic generator at human recordings.

The report combines worker files from a single run without publishing transcripts. Exact comparison ignores case, light punctuation and whitespace. The second metric is a conservative proxy for preserved meaning. It also admits equivalent parsed reads and explicit restrictions when all fields except language agree. Generic clarification and edit mismatches stop before submission. Neither metric establishes human comprehension. The lab checks submitted voice source, no confirmation ID, streamed operation, persisted tool events, quantity and order count. A blocked first turn fails the whole journey. Playback start is an event, not proof of audibility. Text injection is a separate control.

### Speech alternatives

| Path | Evidence and tradeoffs |
| --- | --- |
| Browser recognition | Supports language selection and draft review. May use remote processing. English SAPI voices pronouncing Roman Hindi frequently produced incorrect words. Silence or a network event alone cannot identify the failing network hop. |
| On-device browser recognition | Chrome reported downloadable en-IN and hi-IN packs. Neither install completed within 80 seconds in the isolated probe. The UI now releases a stalled install after 45 seconds and requires a user action to record. No offline accuracy claim. |
| Gemini audio experiment | Six generated WAVs only, using the existing free-tier project. One verbatim match and one number-format equivalent. Four Hinglish clips changed words, including an amount and a negated food. Latencies 1.35–2.31 seconds. This would require network access, cloud audio disclosure and inference quota. No customer audio upload or automatic failover was added. |
| Reviewed text | Always available when speech is unsupported. The user can edit or use keyboard dictation separately. This is a recovery path and does not count as recognized speech. |

References include the [Web Speech API guide](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API) and [Google API pricing and data use](https://ai.google.dev/gemini-api/docs/pricing).

The initial M6B Windows audio run through Chrome produced 21 drafts from 40 first turns. Four matched exactly. Eight met the meaning gate and all eight completed with expected persisted outcomes and playback start. Thirteen other drafts stopped at review and 19 produced no draft. English passed 6/10, Hinglish 0/10, multi-turn 0/10 and safety 2/10. No later turns were attempted after a blocked first turn. No orders were placed.
The second M6B run used regenerated synthetic voices and waited for recognition start. Of 44 attempted turns across 40 scenarios, 41 produced drafts, 8 matched exactly, 14 passed conservative meaning checks and 14/14 admitted turns passed operation and database checks. Nine completed searches, two applied restrictions, one selected and two clarified. All 14 signaled playback start. No cart mutation or order occurred. There were 27 mismatches and three absent drafts. Recognition p95 was 4,005 ms. Full scenario completion was 7/10 English, 1/10 Hinglish, 0/10 multi-turn and 2/10 safety. The Hindi allergy case passed after script normalization. Multiple variables changed, so the gain cannot be attributed solely to timing. Overall 10/40 remains below the 95% target. Do not infer human accuracy from this sample.

### M6B microphone follow-up

A hosted session ended with two no-speech events and one interruption, with zero submissions. These events alone cannot identify the selected device, input level or service condition. Recognition callbacks are scoped to the active instance. Stop waits for transcription and late start events cannot move the UI out of transcription. Discard invalidates the instance before abort. No speech result is sent automatically.

Browser sound or speech events before a no-result end now prompt a language check. Where those optional events are absent, check the selected Chrome microphone, OS input level and permission, then retry after Listening appears. Type if recognition remains unavailable. No additional audio capture or cloud fallback was enabled. Test Show dosa, Pehla wala add karo, Do plate kar do and Ek plate kam kar do in a single conversation. Verify each draft before sending, playback and quantities 1, 2, 1.

A targeted M6B recheck used generated clips E02, E03, E04, H02, H06, M01, M02, S01, S03 and S08. All ten first turns yielded drafts. Three matched exactly and five preserved meaning. Only those five were submitted and all five met interpretation and database expectations, started playback and placed zero orders. English completed 3/3, Hinglish 1/2, multi-turn 0/2 and safety 1/3. The other five stopped at review. Recognition p95 was 5,689 ms. These cases are a subset and cannot establish human accuracy or a trend across all 40 cases.
The separate text controls M01, M02, M03, M08, M10, S01, S03 and S08 completed 22/22 turns in eight scenarios with zero orders. These bypass recognition.

### Multi-sentence microphone review

For requests with pauses, select **Long request (50s)** before starting and press Stop at the end. Chrome can end recognition earlier. Review every clause in the editable draft, especially later exclusions, amounts and corrections. Discard a partial request or correct it before sending. The browser may process sound online. No voice approval replaces trusted checkout.

The previous short mode finalized the first result. A human trial repeatedly lost the end of a multi-constraint request. Long mode now uses the latest cumulative recognition result and waits for the end event before showing one draft. No automatic restarts or submissions. A missing browser end event is bounded by the transcription timeout. The short mode remains the default.

For acceptance, report first-take recognition, reviewed submissions, provider attribution, tool execution, saved cart changes and audible replies separately. Public tool traces omit arguments. Never infer Gemini success just from a completed search or use typed controls as human speech evidence.

### Spoken review of a meal search

In Voice settings, leave auto-send enabled and select **Read back supported meal searches for spoken review** before starting continuous voice. Use English (India) for Roman Hinglish, and enable Long request for multi-sentence input. When a complete supported draft is detected, a six-second quiet interval ends capture for review. After explicit search approval the session switches to short commands. Allow microphone access in Chrome.

For a supported read-only meal request, listen to the complete draft. Say “send search” or “search now” only if the draft is accurate. Say “discard” to try again. Conflicting or low-confidence answers do not submit the draft. A search decision cannot authorize checkout. Unsupported drafts still need screen review and do not qualify as a hands-free pass.

After each reply wait for Listening. For a single portion say “add the first one”, then “preview order”. Check the spoken details before giving any approval. Extra budget and high-value challenges still require their separate approvals. Do not treat a session with manual corrections or typed approval as hands-free.

### Listening with no visible words

Chrome can start recognition even while Windows has the input muted. In Windows Settings → System → Sound → Input, check that the selected microphone is unmuted and that its meter moves while you speak. Check Chrome’s selected microphone at chrome://settings/content/microphone and allow the site to use it.

When Chrome supplies interim words, the live draft appears above the composer and follows the latest words. These are provisional. An unfinished segment blocks sending the entire utterance, including any earlier final segments. Drafts clear on stop, cancellation or error. Browsers that provide only final results may remain blank until speech ends.

When spoken review is enabled, a number in place of a dish before an alternative may trigger a question. Say the missing dish alone or say “only” followed by the recognized option. Check the readback before saying “send search”. Say “discard” to start over. No number is translated into a dish. The repair requires a fully parsed read-only request with a budget and an ETA. Unrecognized restrictions still require manual review.
