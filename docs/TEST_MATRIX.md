# Test matrix · 21 December 2026

Original baseline 18 unit + 40 integration + 17 security = 75 passed. After the fix 18 + 40 + 18 = **76 passed, 0 failed, 0 skipped**. Counts below partition the final run.

| Requirement | Automated evidence | Live evidence |
|---|---|---|
| Diet, allergens, session, hours and budgets | packages/policy/tests/rules.test.ts · 13 passed | Live profile preserved veg and peanut |
| ETA, snapshots, status and ownership | packages/commerce/tests/domain.test.ts · 5 passed | Placement deferred |
| Catalog, seed, authentication, profiles, addresses, search, cart and limits | tests/integration/api.test.ts · 30 passed | PostgreSQL twiggy reported 120 restaurants, 3,000 dishes and one migration. Compiled server returned 200 for health and readiness |
| Ten root-cause cases including simultaneous writes and stale versions | tests/integration/regressions.test.ts · 10 passed | Real PostgreSQL test database |
| JWT, isolation, injection, rate limits, logs and unsupported body rejection | tests/security/security.test.ts · 17 passed | Two POST /api/eval/token calls returned token-only objects and distinct users. Both tokens accessed profile, synthetic address and Bengaluru search over loopback HTTP |
| CORS and headers | apps/server/tests/headers.test.ts · 1 passed | HTTP integration only |
| MCP, approvals, tracking | Pending M2 | Real client required |
| Genie, browser, public deployment and evaluation | Pending M3–M7 | No browser or public verification yet |

Reproduce with pnpm install --frozen-lockfile, pnpm typecheck, pnpm lint, pnpm build and pnpm test. Tests migrate and seed the dedicated PostgreSQL test database. For HTTP checks use the README examples twice and compare profile owner IDs without logging credentials.