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
