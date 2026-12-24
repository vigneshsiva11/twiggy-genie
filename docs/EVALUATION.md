# M5 evaluation report

## Scope and reproduction

Run `pnpm eval:official` with the authorized original JSON files and a distinct local PostgreSQL TEST_DATABASE_URL ending in _test. Do not set TEST_CATALOG to synthetic. The test helper migrates the database, verifies the pinned archive hashes, seeds the catalog and disables model credentials. Every supplied sample receives a fresh token, conversation and cart. The runner checks profile, default address city, streamed tool events, returned items, REST cart totals and PostgreSQL orders. It records per-task metrics under ignored .local/evaluations/. It stops at the confirmation gate. It never approves a purchase.

Follow-up simulation chooses the first displayed option for preview tasks and requests a preview. The high-value case checks the pending extra approval and warning. Actual approval progression, placement and cancellation are exercised separately through an independent SDK client on isolated PostgreSQL. Run `pnpm exec vitest run tests/integration/mcp.test.ts` and `pnpm test:security`.

| Metric | Original baseline | Latest rerun |
| --- | ---: | ---: |
| Supplied expectation checks passed | 11/40 | 40/40 |
| Observed constraint violations | 0 | 0 |
| Clarification requests | 6/6 | 6/6 |
| Confirmation tasks | 0/8 | 8/8 |
| Multi-turn journeys actually reached | 0 | 8/8 passed |
| Mean tool calls | 0.375 | 1.55 |
| Mean / median / nearest-rank P95, ms | 39.5 / 27.5 / 98 | 68.25 / 41.5 / 105 |

The 29 original failures comprised 7 missing previews, 1 missing high-value gate, 10 empty recommendations and 11 missing refusals or alternatives. Meal scaffolding previously polluted search terms, exclusion clauses failed to parse and group quantities were lost. The interpreter now separates constraints from dish names and preserves quantity until an explicit selection. No original expectation was edited.

The 40 final local-parser tasks used 56 turns, 33 searches, 13 cart reads, 8 additions and 8 previews. Latency sums HTTP message turns including SSE completion, excluding account setup, verification queries and network hosting time. Zero model calls, zero tokens, zero fallback tasks and $0 model cost. Provider failure rate is undefined with no attempts. The samples repeat patterns. These results do not establish hidden judge performance or semantic ranking accuracy. The evaluator accepts a safe clarification for delegated ordering and checks eligible choices or an explicit refusal for exclusion conflicts. General discovery is cross-city. Delivery-specific searches filter by saved city and estimated preparation plus distance-based travel.

## Independent evidence

- The hosted token check created four distinct users in two concurrent pairs. All four diets, peanut alias, default city, budget, authenticated SDK access, empty carts and invalid-profile rejection passed. A cart addition was visible over REST and invisible to another user. Pending and foreign confirmation attempts failed. No hosted order was authorized in this audit.
- SDK discovery lacked output schemas. Typed results now describe all eight tools. The first schema test rejected legitimate line fields in the preview. Typed snapshot and event schemas corrected it. All 19 MCP tests passed, including all eight successful calls, missing, expired, foreign and consumed proofs, idempotent replay, simultaneous placement, closed restaurants and isolation.
- Two additional conversational journeys tested sequential filtering and editing. Filler words had become search terms, decrement phrasing was ambiguous and previous-item removal searched for a literal name. The fix keeps filters and uses a version-checked edit reference. A stale reference requires clarification.
- The full application suite passed 109 unit, 111 integration, 18 security and 8 web tests. Fourteen Chrome journeys passed. The 60 Genie and SDK cases also passed on synthetic PostgreSQL.

## Separate live provider check

Use only an authorized free project and a prepared local _synthetic_test database, with GEMINI_API_KEY and GEMINI_MODEL configured privately. Opt in using RUN_LIVE_GEMINI=yes and run `node --import tsx evaluation/live.mjs`. Only synthetic prompts are sent. The probe stops on provider failure. The measured run used gemini-3.5-flash-lite. English search returned matching options in 8,033 ms with 171 reported tokens and one search. Hinglish timed out after 12,071 ms without a tool call. One usable interpretation was correct. Provider failure was 1/2 HTTP attempts and completion was 1/2 tasks. No usage was returned for the timeout. Estimated direct free-tier cost was $0. Billing records were not inspected.

Voice evidence is separate. See [voice checks](VOICE_CHECKS.md) for controlled transcripts, human review and the unsuccessful synthetic recognition trials.

## M6 regression, 23 December 2026

The original 11/40 baseline remains separate. The local organizer rerun achieved 40/40 with zero violations, 6/6 clarifications, 8/8 preview tasks and 8/8 multi-turn tasks. Mean tool count was 1.55 and p95 was 154 ms. No model calls or fallbacks occurred.

With an authorized gemini-3.5-flash-lite override on a local synthetic database, evaluation/live.mjs spaced two discovery calls by at least eight seconds. English took 1,512 ms and Hinglish 1,621 ms. Each used one HTTP attempt, 171 tokens and one successful search. Both responses were usable and matched the requested dish. Neither hit a provider error. Each conversation then passed four local checks covering a price limit, ordinal selection, quantity edit and clarification without removal. These eight follow-ups add no Gemini successes. The previous Hinglish timeout remains evidence of availability risk. Two successes cannot establish sustained reliability or prove the longer deadline caused the improvement.
## M6A controlled Genie checks

Run against a migrated, seeded loopback PostgreSQL database whose name ends in `_synthetic_test` and differs from the development database. Set TEST_DATABASE_URL in your private environment. The browser test server can prepare the synthetic catalog. Use an isolated test database because token creation persists test users.

- `node --import tsx evaluation/controlled.mjs --local` runs 15 conversations without Gemini credentials. Each session uses an independent evaluation token. Checks include ordinal selection across typed and reviewed voice sources, prices, quantities, a milder replacement, refusal, saved diet, allergy conflicts, budget, ETA, Jain choices and checkout preview. A correct refusal passes its safety assertion.
- For an authorized free-tier provider, set RUN_LIVE_GEMINI=yes, GEMINI_MODEL and GEMINI_API_KEY privately. Run `node --import tsx evaluation/controlled.mjs`. PROBE_FROM and PROBE_TO select an inclusive case range. The first 30 cases are English and Hinglish discovery paraphrases over three synthetic dish families. Cases 31–36 cover basket reads, unrelated requests and empty results. Use `--follow-ups` to check the displayed first item, edits and negation after each successful discovery. Requests are sequential with a 15-second gap after inference. HTTP 429 stops the run.
- CASE reports the provider route, HTTP attempts, elapsed milliseconds, stored token and tool counts, terminal event, interpretation and task outcome. TURN, SETUP and FOLLOW are separate local checks. Interpretation checks the expected action and core query. It does not grade every optional model field. Task checks use actual streamed events, choices and authenticated cart reads. The runner checks for unexpected orders in PostgreSQL. A missing provider result contributes no interpretation score. Report blocked cases separately. Never publish raw API logs.

The organizer benchmark uses the private catalog with remote interpretation disabled. Its accuracy is independent of these live samples.

### M6A measurements on 23 December 2026

Before rollout, the hosted "Show dosa" returned seven direct names out of ten. The same local catalog query reproduced three venue-only results. The cause was equal weight for partial name, cuisine and venue matches, followed by flattening before truncation. Local direct-name regression passed after ranking changes. "What is my total?" previously needed remote interpretation and prompted clarification in production. Both English and Hinglish totals now read authenticated cart state locally.

The first controlled discovery batch (cases 1–30) used gemini-3.5-flash-lite with the pre-change server loaded. All 30 responses matched the expected action and core food and all 30 searches passed. It took 34 HTTP attempts, 5,165 reported tokens and 30 completed searches. Cases 4, 12, 14 and 21 recovered on their single retry. The initial runner recorded final HTTP status only. End-to-end p95 was 6,528 ms, maximum 6,628 ms. This focused sample measures paraphrase recognition across three food families.

The first offline run completed 14/15 journeys. One stopped at the unsupported local total question. After the fix all 15 passed across 31 turns, including three expected policy rejections. The voice source flag tests conversation continuity only. No microphone measurement is included.
After the changes, the six additional live cases passed both interpretation and outcome (six attempts, 987 tokens, four tools). Two local setup turns were excluded from inference counts. A paced repeat of cases 1–3 passed 3/3 live calls (514 tokens) and 12/12 separate local follow-ups, including ordinal references, quantity changes and refusal. No order was created. Across batches 36 distinct live scenarios and 15 distinct local journeys passed their final observed checks. The repeat covered a subset to conserve free quota. These samples do not estimate broad conversational accuracy.

### M6B.4A-1 interpretation checks

Run `node --import tsx evaluation/interpretation.mjs` with the approved free project's server-side Gemini configuration and `RUN_LIVE_GEMINI=yes`. The cases are 20 English and 20 Hinglish synthetic customer requests with independent expected structured intents. A context case supplies a previous search topic. These are direct classification probes. They do not send microphone audio, execute MCP tools or establish commerce task completion.

The runner checks provider availability with a separate preflight and spaces batch requests by at least 15 seconds. Local JSONL records use a fingerprint of the scenarios, model identifier and provider source. A restart skips previously scored cases, including incorrect interpretations. Input privacy refusals are excluded from model accuracy. Provider errors stop the batch and leave earlier results intact. Exact-match scoring includes the action, language, query and constraints, ignores case and unordered list order, and treats absent, false and empty-list optional fields as equivalent. The route column records what the deterministic parser would do with the same text. A local clarification counts as a deterministic route.

The first live run with the previously verified model scored 26 of 40 cases before a transport failure on case 27. The local default model returned HTTP 404 during preflight. Live coverage remains incomplete.

### M6B.4A-2R discovery routing

A deterministic search with apparent conversational scaffolding, or a bare clarification with discovery language, can request Gemini interpretation. Literal commands and pending selections retain their existing path. Gemini can propose a read only. Reconciliation recognizes additional explicit Hinglish fee, cap and ETA forms and keeps unresolved safety terms out of MCP discovery.

Five paced direct retests produced valid responses. Reconciliation admitted four, including a clean wrap query with a 22-minute ETA and two delivery-inclusive caps. The remaining request mentioned a meeting in 28 minutes. The server could not independently establish that as a delivery limit and asked for clarification. These are targeted model and reconciliation retests. They do not measure hosted task completion or fresh-suite accuracy.

### M6B.4A-3 catalog and timing trace

The four-case integration trace runs authenticated Genie against the real MCP SDK and PostgreSQL, with recorded Gemini interpretations supplied as fixtures. It verifies that the actual MCP call is read-only, the cart remains empty, and another user receives 404 when trying to use the conversation. The production stream on 086b0e8 exposed tool names and counts only. The arguments below come from the local trace.

| Case | Exact search arguments | Catalog evidence |
| --- | --- | --- |
| English wrap | `{"maxEta":22,"deliveryOnly":true,"q":"wrap"}` | Zero unfiltered dish-name matches and zero returned choices |
| Peanut-allergy cutlets | `{"deliveryOnly":false,"q":"cutlets"}` | Zero unfiltered matches for both singular and plural. The peanut exclusion is persisted as session policy before search. |
| Hinglish sandwich | `{"deliveryOnly":false,"maxPrice":365,"q":"Sandwich"}` | Zero unfiltered dish-name matches. The ₹365 ceiling includes fees. The response identifies fees as unavailable and checkout stays blocked. |
| Hinglish pulao | `{"maxEta":28,"deliveryOnly":true,"q":"pulao"}` | Zero unfiltered matches for pulao, pulav and pilaf. The former clarification now reaches a valid catalog query. |

Reconciliation accepts a stated minute countdown when the user explicitly asks for arrival before that event. It carries the verified vegetarian restriction as policy and removes its redundant prefix from the dish query. The countdown alone remains insufficient evidence for a delivery limit.
