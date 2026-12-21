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
