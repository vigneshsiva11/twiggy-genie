# Progress · 21 December 2026

## Completed

- Reverified main at f201cea. Frozen install, typecheck, lint, build and all 75 original tests passed.
- Fixed unsupported DELETE payload handling in 11de9aa. A stale version sent as text/plain produced HTTP 200 and cleared the cart because Express skipped JSON parsing. Reject unsupported payloads before route dispatch and preserve HTTP 415. The focused regression now passes and verifies the cart is unchanged.
- Reverified 76 tests and live HTTP against PostgreSQL. See [test matrix](TEST_MATRIX.md). Organizer files were left untouched.
- Reviewed order status transitions, snapshots, ownership helper, repository interfaces and confirmation schema. Composite keys bind the cart and address to their owner. M2 implements issuance, consent, consumption and placement.


## Milestone 2 verified · 21 December

- Migrated development and test PostgreSQL. Added Streamable HTTP /mcp, eight typed external tools, scoped transports, approval prompts, interactive fallback, transactional placement and persistent lifecycle reconciliation.
- Passed frozen install, typecheck, lint, build and 99 tests. Real SDK tests exercised the full tool list and a separate compiled-server smoke check used the CLI to approve a synthetic ₹343 order, track PLACED and cancel it.
- The public origin is https://github.com/vigneshsiva11/twiggy-genie. The organizer confirmed the brief was live before local initialization on 21 December.

## Next and pending

M3 can start after review. Use the restricted Genie tool allowlist and a trusted approval handler. Never give model code raw HTTP credentials or direct placement. No Genie, UI, public deployment or evaluation run yet. The external tool argument conventions are documented in README. Validate against any additional judge schemas if supplied.
