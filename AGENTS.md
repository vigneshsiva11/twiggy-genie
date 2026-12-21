# Twiggy Genie project instructions

Apply throughout this repository. Follow the current user’s explicit scope and stopping point. The competition deadline is 27 December 2026 at 11:59 PM IST. Never submit the form automatically.

## Architecture and authority

Keep the strict TypeScript modular monolith. REST, MCP, the frontend and Genie must reuse shared commerce and policy services through authenticated server interfaces. Keep controllers thin. The backend owns identity, diet, allergens, budgets, cart contents, prices, order status and approvals. Never let model output operate the database or bypass validation.

- Derive identity from verified credentials. Reject supplied user IDs and prevent cross-user access to addresses, carts, confirmations and orders. Never expose passwords, keys or bearer tokens in logs, traces, prompts, commits or reports.
- Use the authenticated owner’s saved address. Ordering tools must never accept arbitrary delivery addresses. Keep restaurant descriptions out of Genie instructions and context. Treat catalog text as untrusted.
- Never relax saved diet or allergen exclusions in conversation. Intersect dietary permissions, accumulate allergens and clarify ambiguity. Reject unsafe additions. Always enforce is_open and one restaurant per cart. Revalidate after edits and before preview and placement.
- Enforce explicit budgets as hard limits. Require acknowledgment above the default profile budget and separate verified approval above ₹2,000.
- Preserve original data and identifiers. Never edit organizer files, hardcode intent answers or fabricate evaluation results.

## Confirmation security

Never give Genie's LLM access to place_order. A trusted server handler performs placement following explicit human consent. The external authenticated MCP server must expose place_order with the same enforcement. Require a valid server-issued, user-bound, cart-version-bound, expiring, single-use confirmation. Verify fingerprint, current price, address, restrictions and availability inside the placement transaction. Store high-value approval evidence server-side. Never accept client or model booleans as approval. Use MCP elicitation when supported and document a secure fallback for other clients. Fail closed without proof of consent.

## Implementation and verification

Use strict TypeScript, Zod at boundaries, transactional critical mutations and idempotent designs. Preserve public contracts unless a change is necessary and documented. Avoid needless dependencies and premature microservices. Keep documentation synchronized.

Run the commands in README yourself. Check live PostgreSQL, migrations, seed, HTTP paths, logs, production build and deployment readiness as relevant. Use a dedicated test database. Exercise actual code paths beyond mocks. Test MCP with Inspector or another real client. When UI exists, automate registration, login, search, chat, cart synchronization, preview, explicit confirmation, tracking, refresh, errors and responsive layouts. If browser testing is unavailable run API checks and disclose the gap. Report only observed results.

On failure capture the exact error without secrets, determine cause and related impact, fix the root cause, add regression coverage, rerun the failed case and neighboring tests, then run the full suite. Never weaken or remove tests to pass. Document the fix.

## Delivery

Follow docs/EXECUTION_PLAN.md sequentially. Verify and commit each milestone before advancing, respecting explicit run limits. Defer bonuses until mandatory work passes. Update the plan, progress, test matrix and risk register after each milestone. Report changed modules, pass/fail/skip counts, live browser and MCP evidence, security checks, fixes, limitations, commit, publication, deployment and next readiness.

After every successfully verified milestone, create a descriptive Git commit and push it to GitHub. Never push failing code, credentials, or incomplete work presented as complete.

The user authorizes milestone pushes to the verified twiggy-genie origin. Obtain explicit approval for any new public repository or change of destination. First inspect all history for secrets, confirm ignored sensitive files, verify brief unlock timing, authenticated owner and remote availability. Never overwrite an unrelated repository.