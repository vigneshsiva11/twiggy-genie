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
