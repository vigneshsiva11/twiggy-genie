# Test matrix · 21 December 2026

Original baseline 18 unit + 40 integration + 17 security = 75 passed. After the fix 18 + 40 + 18 = **76 passed, 0 failed, 0 skipped**. The following table records the M1 baseline.

| Requirement | Automated evidence | Live evidence |
|---|---|---|
| Diet, allergens, session, hours and budgets | packages/policy/tests/rules.test.ts · 13 passed | Live profile preserved veg and peanut |
| ETA, snapshots, status and ownership | packages/commerce/tests/domain.test.ts · 5 passed | Placement covered in M2 below |
| Catalog, seed, authentication, profiles, addresses, search, cart and limits | tests/integration/api.test.ts · 30 passed | PostgreSQL twiggy reported 120 restaurants, 3,000 dishes and one migration. Compiled server returned 200 for health and readiness |
| Ten root-cause cases including simultaneous writes and stale versions | tests/integration/regressions.test.ts · 10 passed | Real PostgreSQL test database |
| JWT, isolation, injection, rate limits, logs and unsupported body rejection | tests/security/security.test.ts · 17 passed | Two POST /api/eval/token calls returned token-only objects and distinct users. Both tokens accessed profile, synthetic address and Bengaluru search over loopback HTTP |
| CORS and headers | apps/server/tests/headers.test.ts · 1 passed | HTTP integration only |
| MCP, approvals, tracking | See M2 below | SDK over HTTP |
| Genie, browser, public deployment and evaluation | Pending M3–M7 | No browser or public verification yet |

Reproduce with pnpm install --frozen-lockfile, pnpm typecheck, pnpm lint, pnpm build and pnpm test. Tests migrate and seed the dedicated PostgreSQL test database. For HTTP checks use the README examples twice and compare profile owner IDs without logging credentials.
## M2 verification · 21 December 2026

18 unit + 63 integration + 18 security = **99 passed, 0 failed, 0 skipped**. The 63 include all 40 M1 integrations plus these 23.

| Tests | Evidence |
|---|---|
| tests/integration/mcp.test.ts · 19 | Official SDK client and live HTTP listener, all eight tools, exact form challenges, terminal fallback HTTP routes, stale and expired confirmations, isolation, origin, diet, allergens, prices, budgets, availability, simultaneous same-key and different-key placement, Genie allowlist |
| tests/integration/lifecycle.test.ts · 4 | PostgreSQL locks, concurrent cancellation, illegal cancellation, ownership, catch-up and separate Node process persistence |
| Compiled local server · smoke check outside test counts | SDK connection, tool listing, synthetic evaluation token, D0001, interactive scripts/approve.mjs challenge, placement, track PLACED, cancel CANCELLED and session termination |

The SDK test responder simulates form responses. The CLI smoke used an automated terminal. No MCP Inspector, browser UI, independent judge client or public hosting test is claimed.

## M3 · 21 December 2026

Baseline rerun 99 passed. Final local result **152 passed, 0 failed, 0 skipped** (49 unit, 85 integration, 18 security).

| Requirement | Verification |
|---|---|
| English and Hinglish parsing | 31 added unit cases in packages/commerce/tests/language.test.ts cover IDs, quantities, budgets, aliases, ambiguity and negation |
| Multi-turn isolation and checkout | 22 added integration cases in tests/integration/genie.test.ts cover contextual search, quantity changes, atomic replacement, removal, voice rejection, spending challenges, tracking, cancellation, concurrent duplicates and stale state |
| Interruptions and model failure | Live HTTP stream cancellation under a database lock, invalid provider outputs, model-proposed writes, clarification injection and sensitive context checks |
| Compiled smoke | Authenticated loopback SSE, Hinglish add, preview, explicit typed confirmation, tracking and cancellation. Separate SDK client discovered all eight tools and executed search and cart read |
| Gemini | Live smoke returned MODEL_UNCONFIGURED. No live inference verified. Synthetic HTTP responses verify boundary behavior only |
| CI | Unit and migration gates configured. Database suites on trusted main require TWIGGY_DATASET_URL. Counts above are local |
| Voice and browser | Deferred to M4. Only rejection of voice-labelled approval is tested |

## M3.5 · 21 December 2026

Baseline 152 passed. Typecheck, lint and build passed. Local PostgreSQL with original data passed 49 unit, 92 integration and 18 security tests (159 total, zero failed or skipped). Synthetic PostgreSQL repeated 91 integration and 18 security tests. The separate organizer integrity test requires original JSON. CI previously skipped both database suites without the secret. The new workflow reports that private run separately.

- [Recovery tests](../tests/integration/recovery.test.ts) terminate child processes after cart and placement commits, retry concurrently, repeat confirmation, simulate response loss, fence a stale writer and cover three language regressions. Existing tests cover live stream cancellation, user isolation, policy and approval checks. The authenticated compiled SDK smoke found eight tools and passed search and cart reads.
- [Live probe](../scripts/verify-live.ts) uses five model-routed turns and nine guarded local turns with independent comparison calls. The configured 2.5 Flash returned HTTP 404. A process override to gemini-3.1-flash-lite passed smoke (153 tokens) and initially returned 14 responses (2,094 tokens, median 978 ms including application work, eight tool calls). Two searches returned no choices and English portions needed clarification. One comparison interpreted Hinglish negation as removal. The guard prevented mutation.
- After fixing descriptive searches and portions, a retry encountered a timeout and service failures. With gemini-flash-lite-latest, 7/14 calls responded (1,238 reported tokens, nine application tool calls, 766–3,407 ms per case). Application checks passed 12/14. Dosa, biryani and paneer each returned ten choices. Idli and English ambiguity returned safe errors. Hinglish ambiguity and both negations clarified. Quantities were two and three. Both budget searches peaked at ₹286 under ₹290 and ₹320. Both peanut restrictions persisted. No orders were created. Five failed comparison calls did not block local commands. A clean post-fix live run remains outstanding.

## M4A prerequisite · 21 December 2026 · blocked on live reliability

Baseline 159 passed. After bounding classification retries, typecheck, lint, build and 163 tests passed (49 unit, 96 integration, 18 security). Separate synthetic database run passed 95 integration and 18 security tests. Authenticated compiled MCP smoke listed eight tools and passed search and cart read. Four new cases cover 404, 429, persistent 503 and transient 503 followed by exactly one search.

Model listing succeeded but configured 2.5 Flash generation returned HTTP 404. Alternative structured generation returned intermittent 503s and a timeout. Temporary 3.5 Flash Lite smoke passed (193 tokens). Existing 14-case script passed 13 application checks but only four of five routed requests and five of nine independent probes returned model results. A comparison misread Hinglish negation as removal. The local guard prevented any change.

Two separate live sets used authenticated SSE, four persistent conversations each and per-turn PostgreSQL inspection. These are different sets, not a matched comparison or official evaluation.

- Before retry, 16/20 model searches succeeded, four MODEL_UNAVAILABLE. Across 36 turns the server recorded 2,815 tokens and 33 tool calls.
- After retry, 37 turns included 21 model requests. Three HTTP 429 responses (MODEL_RATE_LIMITED) blocked upma, biryani and dosa requests. Fourteen searches and two cart reads were verified through tool execution. Two ambiguous requests safely clarified but model intent was not independently distinguished from guard fallback. Count 16/21 verified model interpretations, at most 18/21 successful responses. Median model-route server time 890 ms including errors. Across all turns 3,112 reported tokens and 33 tool calls.
- All 16 deterministic turns in each set behaved as expected. A ₹400 cap blocked doubling a cart and preserved one item. Another cart moved from three items to two to empty. Two previews per set required approval. A ₹320 limit and peanut exclusions persisted. Negation and ambiguous additions did not mutate carts. No orders or unintended changes observed.

The 95% gate remains unmet. No frontend or public deployment work started. Confirm quota and authorization before another paid run. Record model action separately from safe fallback in the next trial.

## M4A · local verification and deployment preparation

- Local typecheck, lint and build passed. Vitest passed 49 unit, 96 integration, 18 security and 7 frontend cases (170 total). Chrome passed 3 additional Playwright journeys against local disposable synthetic PostgreSQL. Desktop and mobile covered registration, login, preference and address saves, discovery, Hinglish chat, refresh, cart quantity changes, typed checkout, budget acknowledgment, tracking, cancellation and logout. A third case verified lost-response replay, a simulated provider failure, continued deterministic commands and removal.
- The first Vite build inherited a parent PostCSS configuration. Explicit app-local configuration isolates the build. During streaming the progress name could appear twice. Only completed replies now display historical tool labels. The mobile total assertion now targets the open dialog rather than hidden desktop markup.
- Gemini availability on a temporary 3.5 Flash Lite process override was 21/21 usable final responses after two successful smoke checks. The configured 2.5 Flash still returned 404. Per-attempt availability was not measured. No persistent model setting was changed.
- Interpretation accuracy was 21/21 for the returned actions and expected search topics (17 searches, two cart reads, two explicit model clarifications). The probe inspected the returned action before application guards. No deterministic action counted toward this score. Model-routed median server duration was 2,427 ms. Total reported usage was 3,617 tokens.
- End-to-end controlled results were 37/37 expected turn outcomes across four conversations including 16 deterministic turns and 36 tool operations. A blocked over-budget change left the quantity intact. Peanut exclusions, clarification, negation, cart changes and two previews behaved as expected. Zero unintended orders or changes observed. This small synthetic request set meets the controlled target for the override only. No official intent evaluation or long-term uptime claim.
- Local startup simulation passed fresh migrations, private catalog import, readiness, unauthorized request rejection, preflight and restart without reseeding. Public HTTPS, cloud database, remote streaming and public MCP verification remain outstanding.

## Hosted M4A checks · 22 December 2026

Application revision b742b5a. Vercel and Render both answered over HTTPS. Anonymous cart and MCP requests returned 401. The exact assigned frontend origin passed CORS preflight (204). After an overnight gap the first health response took 22.52 s, a warm check took 465 ms and readiness took 330 ms. Another post-idle readiness check took 20.82 s. These timings are consistent with wake-up delays. No platform sleep event was independently observed.

- PostgreSQL-backed authentication, profile, address, catalog, cart and orders worked. Startup requires TLS configuration for remote databases and runs migrations before accepting traffic. The readiness query verifies catalog counts and schema markers. No independent live database TLS session inspection or fresh import audit was performed.
- Public Chrome passed signup, logout, login, address save, restaurant discovery, Hinglish streaming, refresh, add, increase, decrease, preview, human typed approval, simulated placement and tracking. The first browser run timed out awaiting a cancellation receipt. In a separate hosted mobile-layout run, a user reviewed and approved the simulated ₹343 order, then cancelled it. Chat showed CANCELLED and the cart was empty. A fresh Track order request also returned CANCELLED.
- A separate official SDK client invoked all eight tools against the public /mcp endpoint. The initial form elicitation ended in a preview error before placement. With the trusted fallback the server accepted the user's response. The client observed PLACED, cancelled the order, tracked CANCELLED and confirmed an empty cart. No automatic challenge answers were used.
- Production Gemini availability was one usable response in one request. The local parser did not recognize the synthetic input “Any crispy dosa nearby”. The hosted turn emitted message_started at 1,517 ms, started search_restaurants at 3,888 ms and completed with ten choices at 4,920 ms. The search action matched intent. The public stream does not expose raw provider output, usage or per-attempt timing. Dish relevance was mixed. A separate REST search for dosa matched seven of the first ten by dish and three by restaurant name alone. No broader production accuracy claim.
- Post-deployment typecheck, lint and build passed. The first integration rerun hit ECONNREFUSED on local PostgreSQL. After starting the existing cluster, 49 unit, 96 integration, 18 security and seven web tests passed, 170 total.

## Architecture audit before voice

| Requirement | Implementation | Evidence and scope | Result |
| --- | --- | --- | --- |
| Commerce discovery, menu and cart | apps/server/src/routes/commerce.ts, packages/commerce/src/restaurants and carts | Hosted GET /api/restaurants, /api/restaurants/:id/menu and /api/cart returned 200. Browser added and edited quantities. Integration API tests cover cart writes and deletion. | Pass |
| Catalog | apps/server/src/app.ts, scripts/render-start.mjs, packages/database/src/seeds/load.ts | Hosted /ready 200 requires exactly 120 restaurants and 3,000 dishes. All three local bundle hashes match importer pins. Ten hosted restaurant IDs/names and six dish IDs/names/prices matched originals. Existing databases are count checked, so this is sample evidence rather than a full production row comparison. | Count pass, provenance sampled |
| Creation, tracking and cancellation | packages/commerce/src/orders/checkout.ts and lifecycle.ts via apps/server/src/mcp/tools.ts and Genie | Hosted SDK placed after human approval, tracked PLACED, cancelled, tracked CANCELLED and verified empty cart. No standalone REST order routes. | Pass through shared service |
| Simulator | packages/commerce/src/orders/index.ts and lifecycle.ts | tests/integration/lifecycle.test.ts verifies persistence across processes at offsets 0/30/90/180/300 seconds for PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED. Tracking and cancellation reconcile due events under lock. Only PLACED and ACCEPTED can become CANCELLED. | Local PostgreSQL pass |
| MCP transport and tools | apps/server/src/mcp | Hosted unauthenticated POST /mcp returned 401. Independent SDK listed exactly eight and executed search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order with trusted fallback. | Pass |
| Ownership, approvals and retry safety | tests/integration/mcp.test.ts | Local real SDK tests include foreign sessions, scoped approval, decline, step reuse, concurrent same-key and different-key placement. | Pass locally |
| React chat, tool progress, suggestions and cart | apps/web/src/api.ts and main.tsx | Desktop and mobile Playwright journeys assert completed search and cart changes. Hosted original UI showed names only. This revision consumes tool_completed and retains repeated calls. | Hosted completed search verified on e6be18a |
| Hosted browser checkout | tests/browser/order.spec.ts plus independent Chrome run | Registration, login, address, discovery, Hinglish SSE, reload, quantity edits, human approval, placement and tracking passed. The first automation run lacked a dialog handler and timed out. Explicit handling of the simulated cancellation dialog verified cancellation and fresh CANCELLED tracking on e6be18a. Independent MCP cancellation passed. | Pass |

Local rerun after starting PostgreSQL passed typecheck, lint, build, 49 unit, 96 integration, 18 security, 8 web and three Chrome journeys. Do not infer a live cold start from a 1.42 s readiness response.

### Voice regression evidence

Seven local Chrome journeys passed against synthetic PostgreSQL, including four speech-boundary simulations in tests/browser/voice.spec.ts. These cover unavailable recognition, denial, network error, silence, duplicate callback, editable correction, lost-response UUID replay, typed follow-up with the same cart, playback cancellation and mobile discard. The voice approval rejection case uses actual server logic in tests/integration/genie.test.ts. Typecheck, lint, build and 171 Vitest cases passed.

Real microphone and audible playback are separate manual checks. For each locale, review a discovery draft, correct a dish selection, change quantity, negate an edit, give an allergy and a hard budget, ask an ambiguous question and request preview. Repeat at different speeds and with background noise. Record only outcomes, including any corrections and mismatches. Never dictate the approval. Physical-device checks are pending.

### Mixed-script selection follow-up

Speech engines can return Devanagari or Latin tokens. The parser previously retained "wala" after consuming an ordinal, so an otherwise valid selection asked for clarification. apps/server/src/genie/language.ts normalizes a small selection vocabulary and consumes that suffix only beside an ordinal. Negation, alternatives and leftover qualifiers remain fail-closed for those selections. Seven parser regressions and one PostgreSQL conversation test bring the local totals to 56 unit, 97 integration, 18 security and 8 web. The browser speech mocks are separate from microphone testing.


The first microphone trial reached draft state but the user could not see the controls. The previous footer scrolled internally and the test browser used a fixed viewport. The revised layout replaces recording options with a dedicated editable review panel. Chrome checks full visibility of the transcript, discard and Send & listen at 1280×600, 820×560, 390×670, 360×560 and 667×375. Eight browser journeys passed with simulated recognition. A draft alone does not establish live ordering or playback.

### Hinglish ordinal and menu recovery

The desktop tester heard both replies and confirmed English discovery. The Hinglish request returned a generic clarification. Before the fix, hosted transcript replay reproduced that behavior with no active options. After English discovery, the same phrase selected the first result. The original session state was unavailable for retrospective inspection.

The local PostgreSQL suite covers voice-tagged English discovery followed by Hinglish selection, menu discovery in two scripts, a missing list, message replay, negation and a new menu scoped to the cart restaurant. The browser test uses a simulated speech boundary with real SSE and PostgreSQL. It checks the empty cart before the second reviewed request and exactly one completed addition afterward. Local checks passed with 56 unit, 101 integration, 18 security, 8 web and 9 separate Chrome journeys. Live audio still requires a post-deployment retest.

### Hosted audio evidence and spoken price parsing

On Render release 4b0e8f2, the fresh-chat ordinal probe returned ten options and left the cart empty. A separate hosted Chrome test with simulated recognition checked that the next reviewed request added the first displayed item once. In the live desktop microphone trial two submitted voice turns streamed successfully. The first rendered ten choices with no cart items. The second updated the cart to one item with quantity one. Both showed playback activity. Two subsequent browser speech network errors produced no new submitted turn. Keep recognition availability distinct from Genie interpretation and cart success.

The earlier price parser left a trailing currency word in "under 500 rupees" and requested clarification. Parser tests cover numeric amounts with currency suffixes, standalone whole hundreds, and ambiguous prices. A voice-tagged PostgreSQL test sets a ₹500 cap, adds one ₹343 item and verifies a quantity change above the cap fails without changing the cart. This test uses submitted text, not recorded audio.

### Voice reliability

See [voice checks](VOICE_CHECKS.md) for the 40-case matrix, separate audio evidence, commands and acceptance criteria. Local verification passed 95 unit, 107 integration, 18 security and 8 web tests plus 11 Chrome journeys. Transcript simulation passed 40/40 and three reruns. One synthetic speech mismatch stopped before submission. Physical-device reliability remains open.

After the spoken rating fix, typecheck, lint, build, 101 unit, 107 integration, 18 security, 8 web and 11 Chrome tests passed. Transcript reruns E06, M02 and S03 passed. The separate [synthetic audio audit](VOICE_CHECKS.md#follow-up-audio-audit) had 4 passes and 36 failures. Human voice certification remains open.

## M5 verification

| Surface | Evidence |
| --- | --- |
| Organizer samples | Run pnpm eval:official with the validated private catalog. First 11/40, final 40/40, zero observed violations. First failures comprised 7 missing previews, 1 missing extra approval, 10 empty recommendations and 11 cases without an explicit refusal or alternative. |
| Interpretation | Meal context previously polluted dish lookup, exclusion clauses were ambiguous, and quantities were lost during selection. Regression cases cover diet, allergy, ETA, group size and ambiguous recommendations. Unknown wording still takes the existing model path. |
| Judge contract | tests/integration/genie.test.ts verifies new users, diet, budget, city, allergen settings and group choice. The 19 MCP integration checks use a real independent SDK client, Streamable HTTP, schema listing, all eight tools, approval sequences, isolation, expiry and retries. |
| Local automation | Typecheck, lint, production build, 109 unit, 109 integration, 18 security and 8 frontend tests passed. The 39 Genie integration checks also passed on the synthetic database. |
| Browser | 14 Chrome journeys passed on disposable synthetic PostgreSQL. The three landing journeys checked four prompt handoffs, draft review, visible tool outcomes, voice controls and no horizontal overflow at 1440×900, 820×1050 and 390×844. A 390×460 viewport tested reduced keyboard space. The desktop and mobile ordering tests cover placement, tracking and cancellation. No physical device or screen reader certification. |
| Model separation | Private run disabled Gemini. A separate non-private smoke returned MODEL_NOT_FOUND on the local default. The previously verified gemini-3.5-flash-lite override passed with 193 reported tokens. No persistent credential or model setting changed. |

The evaluator counts a safe refusal or eligible alternatives for exclusion conflicts. It counts clarification without cart writes for vague requests and safe non-execution for delegation. It checks no unauthorized placement and verifies the additional pending step for high-value previews. The security suite separately exercises hostile catalog descriptions. It does not score arbitrary ranking quality, enforce city equality on general cross-city discovery or claim external judge acceptance.

### Prefilled mobile draft

Hosted testing exposed a missed Send click when a landing example was sent without first editing the input. Focus hid the bottom navigation and moved the button during the pointer gesture. The layout now follows viewport height and keeps navigation stable. The 390px regression failed before the fix and passed afterwards. The landing journey sends the first draft unfocused and sends a second message after typing.

### Judge follow-up audit

See [M5 evaluation](EVALUATION.md). The 246 passing application tests include 41 Genie and 19 MCP integration cases. Two additional conversational journeys exercise chained filters, English and Hinglish, negation, decrement, previous-item removal and ambiguous replacement. The independent SDK checks output schemas and rejects missing confirmation IDs. All 14 Chrome journeys passed and six transcript cases were repeated successfully.

## M6

M6 local verification on 23 December 2026 passed typecheck, lint, build, 109 unit, 115 integration, 18 security and 8 web tests. The initial database outage required restarting local PostgreSQL. An SDK timeout on the subsequent run did not recur in 19 isolated SDK tests or the full rerun. New cases exercise 502/504 bounds, Retry-After with preserved choices and simulated idle-client loss with a real replacement query. Chrome passed 14/14. Synthetic audio E03 passed and H03 stopped at draft mismatch. Text controls passed 2/2. No new human speech measurement. Hosted checks before backend rollout found matching frontend assets, working streamed recommendations and no horizontal overflow at 1440, 820 and 390 px. First health response took 27.55 s, warm health 0.35 s. CI 51117045355 executed private integration and security after the archive fix.
M6A added organizer and synthetic ranking, cross-source ordinal edits, English/Hinglish cart totals and timeout recovery. The organizer regression initially found three venue-only hits in ten results. The updated test requires every displayed result to match the dish. Local verification passed 109 unit, 118 integration, 18 security, 8 frontend, 14 Chrome and 40 organizer tasks with zero benchmark violations. CI also exercises 15 isolated conversations (31 turns) without provider credentials.
M6B local regression on 23 December passed 112 unit, 119 integration, 18 security, 8 frontend and 17 Chrome cases. All 40 deterministic organizer tasks passed with zero violations. New tests cover mixed-script exclusions, spoken budget and ETA, no-match plus late callbacks, silent stop, repeated draft capture, stalled device installation and playback, and a 360 by 410 review viewport. Speech simulations in browser tests are separate from audio results in VOICE_CHECKS.md.

### M6B viewport and speech regressions

- `tests/browser/scroll.spec.ts` exercises real search replies, mouse wheel navigation, preserving the oldest message, tapping Jump to latest, keyboard-sized resizing and voice access. Sizes are 1440×900, 1366×768, 768×1024, 390×844, 360×640 and 360×390. Device emulation does not establish hardware keyboard or touchpad behavior.
- `tests/browser/landing.spec.ts` checks five editable examples. `tests/browser/voice.spec.ts` covers recognition errors with and without a sound event, late results, corrections, replay, offline handling and short-screen review.
- The separate generated speech outcomes and human limitations are recorded in [Voice checks](VOICE_CHECKS.md). A successful commerce suite cannot establish speech accuracy.

Long speech regression coverage in `tests/browser/voice.spec.ts` injects cumulative browser results with a late allergy exclusion and verifies discard, review and no implicit submission. The resize test repeats the short viewport transition. Language tests verify spoken and numeric caps plus scheduling preambles in search queries. Real microphone acceptance remains separate.

### M6B.4 · Complex discovery

Run `pnpm exec vitest run tests/integration/detailed.test.ts` using the same isolated test setup as integration tests. The 40 controlled inputs and expected fields are in [detailed-cases.ts](../tests/integration/detailed-cases.ts). E01 and E02 cover the full spoken wording and a recognition variant. They share one underlying request. The set includes short follow-ups as well as multi-clause speech. Provider access is disabled for this regression suite. The real adapter is wrapped to observe arguments without substituting search results. Five further checks cover referenced menus, uncertain pricing and the checkout block. One additional check covers an unquoted all-inclusive ceiling across messages, bringing the file to 46 checks.

In the private catalog run, 28 cases searched, 23 returned candidates and five returned none. Cases E19 and H11 deliberately set near-impossible limits. Empty cases H04, H12 and H19 are not evidence that a customer obtained a recommendation. Returned rows were checked against PostgreSQL for availability, diet, applicable spice, cuisine and exclusion requirements. Tests separately check returned ETA, integer price limits, preview-only responses, negative instructions and replay of quantity edits. Passing this suite measures the defined checks, not 95% human success or a guaranteed delivered price.

A direct structured-output sample with the authorized Flash Lite model bypassed routing and never executed tools. E08 and H03 matched. E01 and H01 incorrectly treated price ceilings as preferences. E05 emitted a redundant cuisine query. H20 failed response validation. Production uses local extraction first for these cases. Do not count the deterministic outcomes as model success.

### M6B.4A-1 model trust boundary

The production service reconciles model interpretations before tightening session policy or connecting to MCP. Only search, cart inspection and tracking may proceed. The server recognizes explicit price and ETA amounts independently, reconstructs supported diet and allergen restrictions, carries forward a tighter ETA and asks for clarification on unresolved safety language or a pending edit. The existing authenticated commerce services continue to enforce profile restrictions, cart budgets and confirmation.

The regression cases in `apps/server/tests/reconcile.test.ts` cover softened ceilings, fees, ETA, Jain restrictions, allergy omissions, negation, conflicting prices, malformed output, stale selections and two ambiguous deterministic cart commands. The original long dosa request is covered by E01 in the detailed integration suite, which checks the MCP search arguments, catalog eligibility and unknown delivery charges.

### M6B.5 continuous voice

Continuous voice is opt-in under Voice → Continuous voice. Enable auto-send if desired, then start the session. Clear high-confidence discovery phrases can be sent automatically. Other speech, including cart edits and uncertain recognition, appears as an editable draft. Each recognition instance is invalidated before submission, and existing message identifiers and server transactions handle retry safety. The microphone resumes only after processing and speech have ended, with a short release delay. Pause or Stop invalidates pending playback and aborts recognition. Navigation/unmount releases both resources. Recognition errors, no-speech or stalled output require an explicit resume to avoid retry loops.

Browser tests use mocked recognition/TTS boundaries with real API, MCP and disposable PostgreSQL. The new cases exercise relistening after playback, pause/stop, and review of a cart edit while duplicate recognition callbacks arrive. Human microphone acceptance remains separate.

### M6B.5H mixed-script voice discovery

Routing tests cover alternate dishes, Hindi numerals, allergy, ETA, conflicting budgets and negated edits. The Genie integration test checks one read-only search, ETA ranking, unchanged cart and allergy enforcement on a later addition. Transcript replay tests interpretation only. Repeat the human microphone check after deployment.

Voice follow-up coverage includes ambiguous spoken allergens (no tools), switching to English meal preferences, explicit spending ceilings, ETA, fee warnings and unchanged cart. Verify real playback and relistening separately.

### M6B.5H-R

- Routing checks timed arrival homophones, possessives and different dishes.
- Authenticated chat covers two corrupted Hindi allergy statements, Roman Hindi, unclear dish names, a provider 429, a later search, cart and preview blocking, explicit clarification and rejection of a conflicting addition.
- Chrome tests alternative selection, restoration, editing and replay with simulated recognition. For human acceptance, compare the original and submitted drafts, result, audible playback and return to listening for each language. A safe clarification does not complete a discovery task.

### M6B.5H-R allergy clarification loop

Test a standalone peanut restriction followed by mixed-script and Hindi discovery, with the same exclusion restated. Each clear request must search once without cart edits. A lost dish prompts for the dish while retaining the exclusion. A second ambiguous allergy still blocks the next search.

### M6B.5H-R2

- Detailed requests R2-1 through R2-20 exercise authenticated voice-text input in English, Roman Hinglish and mixed script. The harness checks extraction, MCP query, hard limits, catalog rows when returned, and an unchanged cart. A verified empty result is distinct from a recommendation.
- Genie integration tests cover both corrupted recordings as text, resumption after explicit exclusion, replacement with Jain discovery, cart inspection, conflicting budgets, a simulated provider 429 and rejection of a fabricated dish substitution.
- Browser coverage simulates sound without a transcript and requires exactly one retry. Real recordings, playback and relistening remain a separate human gate.

### Multilingual delivery regressions

Routing tests cover Roman Hinglish budgets, spoken ETA, South Indian cuisine, Jain exclusion clauses, two English dish preferences and no-action endings. Authenticated tests check the saved delivery city, dish names, repeat exclusion enforcement and ambiguous oil wording. The MCP routing assertion for delivery-inclusive sandwich discovery requires deliveryOnly.

Audio checks use local generated WAV files through native Chrome speech recognition. Compare raw drafts to the generated utterances before editing. Record corrected submissions separately and verify the terminal event, tool names, cart quantity, orders and playback event. Generated audio does not qualify as human acceptance.

## M6B.5H-R3 implementation gate before multilingual acceptance

| Layer | Audit | Implementation evidence |
|---|---|---|
| Capture | Partial, repaired | useVoice bounds long capture at 50 seconds, stops after six seconds following a browser speech-end hint, cancels quiet timers on speech and teardown, and ignores interim results. Chrome may end early. Review the ending. |
| STT | Partial, browser fallback | English and Hindi browser engines accept mixed speech with variable accuracy. Three generated Hindi trials missed words. A separate server Gemini comparison on three generated clips took about two seconds each and corrupted a delivery qualifier. Adding an audio upload, quota dependency and separate processing consent was unjustified. Browser processing may be online. No new audio storage or model billing. |
| Review | Partial, repaired | Original, alternatives and segment confidence stay in React during review. Marks indicate missing or low confidence, never inferred word scores. Edit the message or record again. Long mode requires review. |
| Interpretation | Implemented | semantic.ts and provider.ts handle complex model reads with validation and bounded fallback. Integration tests exercise transient errors and deadlines. |
| Reconciliation | Implemented for supported fields | service.ts and reconcile.ts preserve restrictions. A confirmed allergen can resume one saved discovery. Unverified edits need a fresh explicit instruction. Unknown fees block delivered checkout. |
| Execution | Implemented | Real authenticated MCP integration and crash recovery tests passed. Chrome generated ER32 reached search_restaurants with veg and ₹400, warned about fees and left zero cart units and orders in PostgreSQL. |
| Playback | Partial, repaired | Prefer installed matching voices. Browser suite passed 22/22 including continuous restart, pause, duplicate suppression and bounded no-transcript retry. ER32 started playback. Human audibility and pronunciation still need verification. |

Implementation gate passed with reviewed browser fallback. This gate measures wiring and safety controls. It does not establish speech accuracy or human acceptance.

### Generated speech baseline

The first complete R3 run used real Chrome speech APIs and local authenticated Genie with synthetic PostgreSQL data. Gemini was disabled in the browser test server. Windows Zira generated English, eSpeak NG Hindi generated both Roman Hinglish and Hindi. The latter does not represent a native speaker. Recognition can run online. No human audio was used.

| Language | Scenarios passing | Drafts / attempts | Normalized exact | End and restart / submitted |
|---|---|---|---|---|
| English | 6/10 | 15/15 | 2 | 15/15 |
| Hinglish | 0/10 | 8/11 | 0 | 7/8 |
| Hindi | 1/10 | 8/11 | 0 | 7/8 |

The harness filled the intended text on 29 of 31 drafts before sending. No transcript was injected when recognition failed. The expected terminal or tool plus cart and order checks matched 16 of 31 submitted turns. This proxy cannot establish semantic accuracy. Of 17 clarifications, three initial unnamed allergy prompts and one ambiguous reference were expected. The remaining 13 missed the requested outcome. The English cart reached one, two, one and remained one on inspection. No order was observed. Two long readouts were interrupted. An earlier abandoned diagnostic run clicked Stop playback and was excluded.

To reproduce, use tests/voice/long.mjs with the voice lab configuration, VOICE_LONG=yes, VOICE_MODE=synth and VOICE_GENERATED=yes. Place generated WAV files named by scenario and one-based step, for example E01-1.wav, under ignored .local/voice-generated. Use a disposable local synthetic database. The lab records original recognition separately, requires a real speech result, reviews generated text against the script and checks SSE, tools, PostgreSQL, speech end and browser restart. A restart event does not prove audible speech or acoustic echo prevention. Failure recovery for Gemini is covered separately by integration tests.

Focused retest after the unnamed allergy, no-price allergy and long readout changes passed 6/7 scenarios. H01 and HD01 returned filtered biryani and finished speaking. H05 and HD10 returned no matches. E08 and H08 resumed the original capped discovery after a verified exclusion. HD08 saved its search, then timed out before a second draft. Nine submitted turns ended playback and restarted listening. Eight required scripted correction. Keep this separate from the initial 30. The test server disables Gemini, so these are fallback results. The full suite was not repeated on the final revision.

Regression totals for this change were 114 unit, 217 integration, 63 security, eight web, 22 browser and 40 official intents. The long speech lab remains a separate diagnostic suite. Human acceptance remains open.
HD08 isolated diagnostics with 3.1 and 7.5 seconds of additional settling time both showed speechstart then end without a result, followed by a retry with no draft before timeout. No second request was sent. In this case pause or stop and type the ingredient. The integration test verified the corrected Hindi reply resumes once.

## M6B.5H-R4 reviewed multilingual requests

Run `pnpm exec vitest run evaluation/catalog-voice.test.mjs` with the private organizer fixture in a dedicated local test database. This also runs inside the trusted main private CI step. Set CATALOG_TRACE=yes locally to append synthetic scenario IDs, parser output, search arguments, counts and responses to ignored .local/r4-results.jsonl. Keep that file private. Never use a real customer transcript in the public matrix.

The 60 discovery cases in evaluation/catalog-voice.mjs use authenticated voice-source HTTP turns, SSE, the real MCP client, commerce services and PostgreSQL. An independent catalog query selects open Bengaluru vegetarian dishes. The oracle computes ETA from preparation and distance, applies scenario-specific restrictions and checks that displayed IDs are eligible. Restaurant summaries cap the number of visible dishes. The test checks existence and returned eligibility, not exhaustive ranking. It distinguishes delivery-inclusive dish-price filters from an authoritative delivered quote. The browser and live model are outside this test. Provider failure and recovery remain separate integration tests.

| Reviewed inputs | Initial | After changes |
|---|---:|---:|
| English | 16/20 | 20/20 |
| Roman Hinglish | 18/25 | 25/25 |
| Hindi | 12/15 | 15/15 |

The initial run had 11 unnecessary clarifications and three query mismatches. The post-change run found 40 eligible searches and 20 verified empty searches. Three requests required an ingredient before search. The cart sequence after a soft-price search checks another user's denial, duplicate message handling, one to two to one and a final read. The initial score used the original search assertions. The final run also checks preference flags, no-match language, fee warnings, cart edits and isolation. Results are diagnostic on cases used for repair, not held-out human speech accuracy.

## M6B.6 delivery pricing

This replaces the earlier unknown-fee behavior. The catalog supplies no delivery price schedule. The server now quotes the documented simulation tariff for saved same-city addresses. An unavailable quote blocks approval.

| Check | Evidence |
|---|---|
| Distance boundaries, quantity, overflow, one charge per basket and threshold crossing | `packages/policy/tests/pricing.test.ts` |
| Real SDK menu, cart, address change, stale proof, soft warning, strict limit, explicit revision, foreign city, idempotency, tracking and cancellation | `tests/integration/mcp.test.ts` |
| English, Hinglish and Hindi requests, no cart mutation, persistent caps and quote arithmetic | `tests/integration/genie.test.ts` |
| Independent distance, fee and candidate checks with the private dataset | `evaluation/catalog-voice.test.mjs` |
| Private 40-intent audit | `evaluation/official.spec.mjs` checks SQL subtotal, separate distance calculation and fee-inclusive budget. Three group requests required an explicitly selected local alternative. A successful preview does not mean the exact dish existed locally. |
| Desktop and mobile review, lost responses and voice recovery | `tests/browser/order.spec.ts` and `voice.spec.ts` |

The browser tests use a synthetic catalog. Voice regression uses scripted inputs and does not measure human microphone recognition. Production approval requires a separate human action.


## M6B.7 cart and conversation UI

Run `pnpm exec vitest run evaluation/meal-read.test.mjs` with the private test database. Eleven multilingual searches use authenticated messaging and the MCP SDK. The independent catalog check prices open vegetarian Bengaluru dishes, filters time, spice and exclusions, checks displayed IDs and verifies the empty cart and active cap. Current estimates cannot promise future availability. The read-only cases use text with a voice source marker, so they do not measure speech recognition.

`tests/browser/budget.spec.ts` checks two successive limits, then a trusted change. It captures local Chrome screenshots at 1440×900, 1280×677, 820×900 and 390×480. The short mobile viewport approximates a keyboard.

The M6B.7 replay includes a speech insertion between ETA and delivery, a Devanagari food homophone and a numeric Hindi variant. The integration sequence checks that a later ₹400 request retains the earlier ₹350 ceiling. The दौसा numeric variant is constructed. The separate दोसा variant uses the captured natural Hindi spelling and ना हो ceiling. These replays measure interpretation of transcripts, not microphone or relistening reliability.
Desktop and mobile checkout also exercise Keep order and Confirm cancellation inside the cart. A monitored Chrome session can dismiss native confirmation dialogs before the user sees them. The in-page choice leaves the server cancellation deadline unchanged.


### M6B.7 continuous voice checkout

The continuous checkout cases in tests/browser/voice.spec.ts simulate recognition and synthesis only. They use real authenticated HTTP, PostgreSQL and MCP. They exercise repeated callbacks, rejection, uncertain speech, explicit Stop, paused playback and gesture recovery. The private meal evaluation now exercises 14 inputs twice for typed and voice-labelled submissions. Tests with voice labels cannot measure human microphone accuracy.

### M6B.7A/B

- In tests/browser/voice.spec.ts, use duplicate speech callbacks, a misheard ordinal, an explicit answer, conflicting confirmation alternatives and then equivalent alternatives. Check the request sequence, one placement and microphone shutdown. Recognition and playback are simulated.
- In tests/integration/genie.test.ts, verify that unbound confirmations cannot place an order or destroy a valid preview. Exercise English, Hindi and Hinglish, altered challenges, repeated messages, stale snapshots and additional approvals.
- In evaluation/meal-read.test.mjs, compare 19 requests submitted twice (typed and voice-labelled) with independently filtered Bengaluru rows. The new cases check peanut exclusions, delivered pricing for two portions and North Indian Jain-friendly alternatives. Assert tool filters, eligible prices and unchanged carts. Human pronunciation and audible playback require a live check.

The idli/rice regression includes the typed amount with a spoken currency unit and a voice draft with alternate Roman spellings. Both are replayed as typed and voice-labelled submissions. Check both search terms, the peanut exclusion, the 30-minute ETA, the ₹420 delivered ceiling, eligible dishes against the catalog and an unchanged cart.

The continuous meal review test in tests/browser/voice.spec.ts deliberately says “confirm” at the search review step and verifies that nothing is sent until “send search”. It checks a single bound checkout after the item and totals are spoken, including an immediate playback completion in the same React update. Synthetic speech callbacks exercise the state transitions. Human acceptance requires an independent, monitored microphone session.
The Devanagari rendering of yes confirm is tested both with a valid preview and without one. The browser test first supplies a zero-confidence recognition and a conflicting recognition. Neither can send approval. The final unambiguous supported phrase must produce exactly one bound request.
Live transcript coverage uses a mobile viewport. Chrome recognition is simulated with a tentative add command followed by a corrected final search. The draft must be visible with Stop accessible and only the final search may leave the browser.
The numeric dish regression uses a real recognition error. In simulated Chrome speech, a number before an alternative triggers a question. A stray confirmation cannot fill the dish slot. A named correction and separate search review generate exactly one search message.
The spoken correction suite covers singular and plural option requests and two recorded endings. Only idli must retain the vegetarian, 40-minute and ₹490 delivered constraints. The synthetic catalog has no idli, so its browser run checks the no-match explanation. Private catalog replay checks actual results separately. Simulated recognition does not establish hands-free acceptance.
Continuous auto-send with optional spoken review off sends fully parsed, high-confidence read-only meal searches without a second Send search turn. Four browser cases vary the food, budget, ETA and word order. Clipped numeric dish requests require a correction and explicit search review. An incomplete alternative of only may propose a draft but never send it. Sensitive and actionable language does not qualify for direct meal search. Checkout authorization is unchanged.

### M6B.7 compound discovery

The trusted main private-catalog step runs `pnpm exec vitest run evaluation/meal-read.test.mjs`. The 21 cases in `evaluation/compound-cases.mjs` run as both typed and voice messages in separate authenticated sessions. Tests require a completed answer, both MCP searches with exact delivery limits and no edit tools, independent catalog and delivered-price checks, and an empty cart. These evaluations run without Gemini credentials. Browser coverage uses simulated recognition to exercise spoken draft review and the real streaming endpoint.

A local four-case Gemini check using gemini-3.5-flash-lite returned four responses in each of two runs. Two initial responses omitted dish terms and added unrequested spice filters. After prompt refinement three matched exactly and one omitted the no-action flag. Server reconciliation retained the grounded restrictions in all four final cases. This small sample does not establish general model accuracy.
Three more recognition variants bring compound coverage to 24 cases and 48 authenticated submissions. The permission prohibition and redundant suggestion verb tolerate bounded recognition errors only within read-only discovery. An unclear diet must be supplied explicitly before draft review. Browser tests check rejection of a stray confirmation and verify that tab reload retains the long recording preference without restarting the mic.

### M6B.7 alternate-dish discovery

Run `pnpm exec vitest run evaluation/long-discovery.test.mjs` against the isolated private test database. Trusted main runs this after the authorized import. The first two rows reproduce reported failures. The remaining 50 cover English, Roman Hinglish and Hindi. Expected terms, price, time and restrictions are specified in `evaluation/long-discovery.txt`. Each row runs with typed and voice source, plus two history replays. Check actual MCP calls, delivered prices, eligible dish IDs, no-match validity against independent database calculations, clarification specificity and unchanged carts. No voice-source replay counts as microphone acceptance.

`tests/integration/genie.test.ts` covers provider failure, unsafe model actions, earlier ceilings and unresolved allergy. `tests/browser/voice.spec.ts` uses simulated recognition to check draft review, single submission, search results and Stop. Real continuous playback, relistening and spoken confirmation remain a separate human gate.

The final two long-discovery cases cover a monitored Hindi-script transcript and a constructed rice and paneer request. Both use typed and voice-source messages. The browser test sends both in one continuous session with simulated recognition, separate spoken search review, then Stop. This checks application behavior after transcription. It cannot measure microphone accuracy.

## Voice acceptance and release preparation · 27 December 2026

**M6B.7A passed** in one monitored human session. M6B.8 pending. M6C pending. M7 preparation started, submission incomplete.

Require one Start, real recognition, grounded recommendations, playback completion before capture, a single cart change, an audible item, quantity, delivery charge, total and saved address, bound approval, one simulated receipt and microphone shutdown. Track clicks, retries and recognition errors separately. No additional clicks, typing or synthetic recognition qualify. Automated idempotency tests are separate from the human evidence.

A monitored Hindi-mode attempt on 3eaabd7 reached a spoken preview after manual interaction. Playback included a delivery fee of ₹0, a total of ₹231 and a saved address. Recognition restarted after playback. Four confirmation attempts reported zero confidence. The client correctly withheld authorization even when the top transcript matched approval wording. This checks rejection of uncertain input, not successful hands-free placement.

A second Hindi-mode attempt returned usable confidence for long speech but zero for repeated short search decisions. The client now keeps long recognition enabled during draft review and preview decisions when the user selects long capture. It still ends the turn on a final decision and requires sufficient confidence and agreement across alternatives. The browser regression supplies zero confidence for single-shot recognition in two consecutive Hindi searches and in the long-mode checkout. This fixture tests the mode switch, not the browser service's ability to return good confidence.
After two unclear spoken search decisions, the client pauses with the original request available for explicit review. The regression verifies three captures including the original request, an unchanged draft and zero message submissions.

On 16b578f, Chrome reported 0.908 for the successful Hindi search decision and for the single final confirmation. The spoken preview included the item, delivery fee of ₹0, ₹231 total and saved address. The voice request carried a preview ID and challenge. The UI recorded placement and returned to idle. The run required manual review of conflicting alternatives for first-item selection and preview. It does not pass the uninterrupted gate. Regression checks require a separate spoken decision for each uncertain operation, with no change on rejection and no placement authority from a clarification.

### M6B.7A human acceptance · 27 December 2026

The user confirmed the final Chrome run worked. Vercel served the verified e6a221c frontend against Render 3eaabd7. Earlier assisted runs remain excluded. From Start through placement the monitor recorded one click, no typing, eight microphone starts and seven completed readbacks. Each restart followed playback by 412–430 ms. All four network messages were voice-originated.

1. A Hinglish lunch request asked for vegetarian paneer or paratha, medium spice, 45 minutes and ₹480 including delivery. After draft review, two authenticated searches returned ten options with an empty cart.
2. One add operation put one regular Paneer Butter Masala in the cart. The first preview request had conflicting recognition alternatives. Genie asked for clarification. An unclear reply did not trigger a preview. The user repeated the request by voice.
3. One preview read the item, quantity, ₹0 delivery, ₹231 payable and saved address. The first spoken confirmation scored 0.635 and triggered another question. The next scored 0.908 and matched the pending preview ID and voice challenge.
4. One simulated placement receipt arrived, the cart cleared and the voice session returned to idle without restarting. Duplicate receipt replay is tested separately in tests/integration/genie.test.ts. The human session did not deliberately retry placement.

This is one successful session on one device. Recognition confidence varies. Retain manual review, the existing confidence threshold, server binding and the separate extra spending approvals. No later milestone was executed.

## M6B.8 — multilingual discovery and checkout boundaries

Run `pnpm exec vitest run evaluation/voice-acceptance.test.mjs` on the dedicated private test catalog. [Spoken scenarios](../evaluation/voice-acceptance.txt) specify terms, maximum delivered price, ETA and restrictions before execution. [Independent checks](../evaluation/voice-oracle.mjs) compute eligibility and quotes from PostgreSQL for the Bengaluru evaluation address. Each search calls authenticated MCP `search_restaurants` once per term with `q`, `deliveryOnly: true`, `maxEta` and the listed ceiling as `maxPrice` when present. Server policy applies profile and session exclusions. The test checks every returned ID, ETA and delivered amount against the independent set. Rank and availability can change with catalog or address.

| Case | Food and behavior | Minutes / ₹ ceiling | Eligible → shown | First delivered ₹ |
| --- | --- | --- | --- | --- |
| H1 | Rice or noodles, corrected to medium | 38 / 390 | 20 → 10 | 228 |
| H2 | Hindi-script Hinglish idli or vada, exclude peanut | 34 / 360 | 8 → 8 | 286 |
| H3 | Dal or rice, hypothetical edit | 44 / 470 | 43 → 10 | 341 |
| H4 | Paneer or noodles, exclude soy, ceiling corrected from 520 | 41 / 460 | 28 → 10 | 409 |
| H5 | Paratha or rice, quantity correction | 42 / 490 | 40 → 10 | 272 |
| H6 | Vada or paratha, recognition noise and conditional cart edit | 36 / 345 | 18 → 10 | 286 |
| E1 | Paneer or dal, mild correction | 43 / 455 | 50 → 10 | 409 |
| E2 | Rice, ambiguous allergy then peanut clarification | 37 / none requested | 15 → 10 | 341 |
| E3 | Idli or paratha, bound approval and replay | 46 / 495 | 20 → 10 | 343 |
| D1 | Hindi rice or paratha, medium after rejecting hot | 39 / 410 | 30 → 10 | 409 |
| D2 | Hindi Jain idli or rice | 31 / 325 | 6 → 6 | 272 |
| D3 | Hindi paneer or vada without peanut | 12 / 350 | 0 → 0 | — |

All discovery turns left carts empty. E2 made no call until clarification. H5 blocked two portions at ₹544 until the test explicitly raised the limit to ₹600 through the authenticated budget endpoint, then returned to one. E3 used simulated voice metadata. Replaying the confirmation returned the same receipt and one database order. This is separate from the earlier uninterrupted human checkout.

The live model sample before recognition repairs had 11 successful provider responses (876–4158 ms). Ten agreed with both dish terms. H5 retained locally verified terms. E2 used the allergy guard. All twelve application outcomes passed after reconciliation. This measures one sample of model assistance. The private CI run uses deterministic execution.

Hosted Chrome with simulated recognition checked readback and listening restarts. E2 needed a separate reviewed draft and follow-up. Human Hinglish returned ten results and resumed listening. English recognition produced a clock-shaped price, then merged the conjunction with dhal. Hindi recognition shortened the word for medium and the original response incorrectly preferred hot. Three additional replay inputs cover the merged and separated English terms and the Hindi modifier. They do not increase the human sample. A clock-shaped price still requires explicit correction of the full draft. Never infer a rupee amount from it.

### Follow-up after an English recognition failure

A later human retry merged an approval word into the initial search and was rejected without a tool call. The next utterance lost the second dish. The monitor then recorded a spoken pair and a correctly typed pair, both previously treated as unrelated messages. The regression now exercises each reply independently after a fresh incomplete request. A generic clarification may retain one read-only dish anchor for the next turn for up to two minutes. It must carry a verified diet, delivered ceiling and ETA. A matching pair resumes discovery with the original mild preference, 43 minutes and ₹455. No automatic add, order, approval, price inference or restoration of a rejected checkout is permitted. If the prompt expires or the user changes topics, repeat the full meal. These are authenticated transcript replays, separate from microphone evidence.

### English recognition between two foods

The human retry produced “rice are noodles” and “milld”. The earlier build asked a generic question and a later rice-only correction returned no dishes. The regression uses the actual recognition text with two known foods around the conjunction. Repeated-letter repair is limited to spice preferences. A separate ambiguous “at” variant requires clarification and permits narrowing to one previously heard dish while retaining the vegetarian, 40-minute and ₹500 delivered constraints. Neither case can authorize a cart change. These extra cases measure recovery, not new independent microphone successes.
## M6B.8 independent audio check — 27 December 2026

Release under test was e2ef6b5 on Vercel and Render. Chrome used its native speech recognizer with generated PCM audio passed as a Web Audio MediaStreamTrack. English used Windows speech and the Hindi-script samples used eSpeak NG. Each trial had its own evaluation account. The monitor observed final speech events, actual synthesis start/end, automatic listening, authenticated message streams and the cart. No recognition confidence or checkout proof was supplied by the monitor. Separate browser replays simulated speech events and playback. No new human microphone result is claimed.

| Request | Audio observation | Separate authenticated transcript result |
| --- | --- | --- |
| English vegetarian rice or noodles, 40 min, ₹500 delivered, no additions | Some clips lost noodles. A complete readback and a clear “Search now” reached two searches and ten results. | 29 eligible, ten shown, first ₹228 delivered |
| Hinglish paneer or rice, exclude peanut, hot corrected to medium, 45 min, ₹500 | The synthetic voice lost the dish and allergy. The app held the incomplete draft. | 67 eligible, ten shown, first ₹231 |
| Hindi paratha or idli, vegetarian, 40 min, ₹400, no order | The synthetic voice lost both choices and the ceiling. The app held the draft. | 14 eligible, ten shown, first ₹272 |

Three typed journeys and three separate simulated recognition replays passed. With live Gemini enabled in the test application, English and Hindi aligned in 1,136 and 761 ms. The mixed-language output failed validation in 814 ms. Local evidence preserved both dishes, the peanut restriction, medium preference, price and ETA. All three application outcomes passed. These results measure different layers and must not be averaged into speech accuracy.

In an English trial, “at the first one” required spoken clarification. “Yes” added one serving. “3D water” instead of “preview order” stopped at review. A separate isolated integration check rejected an old approval after dismissal, then required a new preview and returned one receipt on retry.

A fresh English virtual-audio session completed on e2ef6b5. After Start there were zero clicks or keystrokes. Native recognition returned “show me vegetarian rice or noodles delivery within 40 minutes maximum 500 rupees including delivery do not add anything”, “search now”, “add first one”, “yes”, “preview order”, “yes”, “confirm”. The monitor generated the next audio turn after the corresponding spoken prompt. It allowed the final audio only after comparing the spoken item, quantity, delivery fee, payable amount and saved address to the live preview. Recognition confidence for “confirm” was 0.887. The request matched the pending confirmation and challenge. Two searches left the cart empty, one add put one Lemon Rice (Combo) in the cart, and one preview quoted ₹228 subtotal, ₹0 delivery and ₹228 payable. The trusted handler returned one simulated placement receipt. The cart cleared and the session went idle.

Six synthesis start/end pairs preceded six automatic restarts (451, 572, 436, 548, 561 and 1,007 ms). No active synthesis overlapped a recognition start. This is generated audio evidence. The previous human Hinglish checkout remains separate. English human microphone acceptance remains unverified.

Both generated Hindi attempts and both generated Hinglish attempts stopped at review without a submitted message. Generated “Stop” stopped the microphone. A silent track produced no submission and ended with the attention prompt. Browser regression coverage separately exercised pause, missing speech and conflicting approvals. The independent English audio checkout passed. Full multilingual audio acceptance remains partial.

## M6C independent judge checks, 27 December 2026

The initial public run used Render e2ef6b5 and isolated Bengaluru evaluation accounts. The official Streamable HTTP SDK listed eight tools. Discovery enabled SDK output validation, which raised -32602 for correctly blocked requests because the published schemas only described success. An SDK request decoded with CallToolResultSchema confirmed the underlying rejection codes. The fix describes each original success shape and a strict error object as separate alternatives. No tool inputs, approval checks or commerce operations changed. The new integration regression failed before this change and passed afterward.

### Hosted commerce and safety

- POST /api/eval/token accepted city, diet, allergens and budget. Missing and invalid bearer credentials returned 401 at /mcp. Search for rice returned nine restaurants under ₹400 and 40 minutes. R001 listed 22 compatible dishes. D0001 at ₹343 persisted across SDK reconnection after a two-to-one REST correction. Another account saw an empty cart.
- An isolated simulated checkout quoted six servings at ₹343 each plus ₹50 delivery. The ₹2,108 payable amount and saved address matched the preview. A scripted test fixture exercised the documented challenge flow. Placement failed before each separate confirmation, profile warning acknowledgment and high-value approval. Reused steps returned 422. Two concurrent placements and a retry with the same key shared one order ID. A different key failed with CONFIRMATION_CONSUMED. Foreign tracking and cancellation failed. Owner tracking showed PLACED, then CANCELLED after cancellation. The cart was empty.
- Jain and peanut exclusions rejected D0001 and D0010 respectively. A ₹380 hard budget blocked ₹343 plus ₹50. Edited address and changed cart each invalidated an approved preview. Removal of the default address blocked preview. Supplied address, user ID, approval boolean and zero quantity were rejected. Forged challenge and foreign challenge access returned 403.
- Dedicated database checks covered expiry, injection through chat and catalog descriptions, metadata-only logging, invalid JWT claims, rate limiting, provider timeout and bounded retry behavior. No production database tampering or throttling load test.

### Five fresh discovery journeys

Each row used vegetarian discovery with no immediate mutation. Each term was a separate search_restaurants call with q, deliveryOnly true, maxPrice equal to the cap and maxEta equal to the minutes shown. Exact arguments were captured locally. Hosted Chrome observed tool names via SSE and verified each returned dish against an independent PostgreSQL calculation using the private catalog, distance, fees and ETA.

| Language and terms | Extra condition | Minutes | Delivered cap | Eligible rows | Shown | First delivered |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Hinglish rice / paratha | List first | 47 | ₹940 | 44 | 10 | ₹286 |
| Hinglish idli / paneer | Peanut exclusion | 42 | ₹430 | 43 | 10 | ₹286 |
| English dal / noodles | Spice corrected to medium | 44 | ₹480 | 22 | 10 | ₹286 |
| Hindi paneer / rice | No order | 41 | ₹410 | 61 | 10 | ₹409 |
| English vada / paratha | Soy exclusion | 39 | ₹460 | 24 | 10 | ₹343 |

All 50 displayed choices matched, counting rows across journeys. Only the first journey continued with explicit cart instructions, producing quantities 1 → 2 → 1. All eight hosted turns completed via HTTP 200 SSE. Chrome cancels its reader after the terminal frame. A cloned response stream allowed complete inspection without changing the app. No console or request errors appeared in that monitored run.

The same five cases passed locally with deterministic typed input and with voice-tagged transcript replay using live Gemini. Five model traces reported aligned searches in 1,524 / 5,065 / 2,883 / 1,083 / 1,086 ms. This is a small reconciled application sample. It measures neither independent raw-model accuracy nor new human audio.

### M6C deployed retest

Render reported 12cf1dc2458e04fa4e2788bfe763c2a65aeda202 live and /health returned that exact revision. Health and readiness returned 200. The CORS response named only the Vercel origin even on a foreign preflight, preventing a browser at that foreign origin from reading the response. Both missing and malformed credentials returned 401. With normal SDK callTool after listTools, all eight tools and the negative cases above passed, including another isolated ₹2,108 simulation with one order and final cancellation. The five Chrome cases and three cart turns passed again, including all 50 independent price and ETA checks. No additional audio claims.

Release checks passed typecheck, lint, build, 137 unit, 242 integration, 63 security/server and 14 frontend tests. Browser run 46/47 timed out waiting for the desktop add button after reload. The unchanged full rerun passed 47/47 including desktop. Official sample evaluation passed 40/40 with zero reported violations. The four additional catalog evaluation suites passed. No credentials were detected by Gitleaks in scanned history, staged changes or collected acceptance logs.

## M6D · Responsive UI acceptance

Chrome captured sign-in, registration, chat, voice settings, recommendations, profile, Explore before and after search, cart, preview and tracking at 1440×900, 1024×768, 768×1024, 390×844 and 360×740. Baseline from the hosted app and release candidate with production API used isolated simulated accounts. The candidate completed search, one addition, quantity 1 → 2 → 1, ₹286 delivered preview, typed approval, tracking and cancellation. No horizontal overflow detected in the 55 candidate captures. The 360 px checkout heading and action fit together after trimming excess padding.

Two new browser tests cover responsive search controls, immediate resubmission, keyboard focus, history and filter restoration, cart dismissal on Escape and desktop resize, and controlled search failure recovery. Initial runs exposed a refresh race and a shared registration quota collision. After fixes, 49/49 browser tests passed. The narrow preview spacing adjustment was also verified separately against the production API. Typecheck, lint, production build, 456 application tests and 40 official cases passed with zero reported official violations. The voice suite simulates the speech boundary. Screenshots stay local.

The first hosted workflow failed voice draft visibility and skipped the private suite. The follow-up adds 781×560 with increased letter spacing to the existing 1280, 820, 390, 360 and landscape 667 px review checks. Local visual inspection found the warning, editable transcript, discard and Send & listen visible together. The hosted control check used synthetic interim recognition for Pause, Resume and Stop, with zero messages sent.

## M7 · Release verification

[CI 52132221008](https://github.com/vigneshsiva11/twiggy-genie/actions/runs/52132221008) passed 137 unit, 14 web, 242 private integration, 63 security and 49 browser tests. The synthetic pass separately ran 241 integration and 63 security checks. Local official evaluation passed 40/40 with zero observed violations and no provider calls. A clean Chrome context opened the deployed site, used a new evaluation identity, tested 11 views at 1440, 1024, 768, 390 and 360 px, and placed, tracked and cancelled a simulated ₹286 order. A separate captioned run used a vegetarian profile excluding peanuts. Authenticated SDK discovery returned eight tool schemas, nine rice matches and an unchanged empty cart. These checks do not measure microphone accuracy.
