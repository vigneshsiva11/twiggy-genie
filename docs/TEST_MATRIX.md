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
