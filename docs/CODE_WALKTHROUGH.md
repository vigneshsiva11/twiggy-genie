# From a menu search to a simulated delivery

Imagine asking for a vegetarian dosa under ₹400. The client sends a search, adds D0001 for ₹343 and asks for a preview. The server reads the saved address, current dish price and restrictions. A person reviews the proposed purchase through the client or a separate terminal. Only after the server records all required approvals can an external client submit a placement request. The server creates the order once and returns a receipt.

## 1. Start and authenticate

- [Server entry](../apps/server/src/index.ts) starts the Express [application](../apps/server/src/app.ts). It applies headers, request-size limits, media-type checks and [metadata-only logs](../packages/observability/src/index.ts). Rejecting ignored bodies prevents accidental unconditional writes. The readiness query checks catalog counts and the checkout migration.
- [Accounts](../apps/server/src/controllers/accounts.ts) creates registered or evaluation users, an initial profile and one active cart. Evaluation users also get a synthetic default address. Address edits are owner-scoped. [Authentication](../apps/server/src/middleware/auth.ts) checks JWT signature, issuer, audience and expiry, looks up the user and builds an actor from their ID and signed token ID. Client arguments cannot select another owner.
- [Gateway](../apps/server/src/mcp/index.ts) calls authenticate for each HTTP request. Initialization creates an SDK transport. Later requests supply the returned session header and the same bearer credential. A stolen transport ID alone cannot reopen a session. Reinitialize after idle eviction. Durable restrictions follow the token across transport reconnections.

## 2. Choose a tool and check policy

- [Tool registry](../apps/server/src/mcp/tools.ts) builds JSON Schemas from Zod. Its tool helper validates arguments before invoking commerce functions. createToolServer exposes eight external tools. The Genie adapter uses GENIE_TOOL_NAMES and keeps credentials and approval handling outside model control. The allowlist excludes place_order.
- [Contracts](../packages/contracts/src/index.ts) define IDs, cities, budgets, coordinates and canonical allergens. [Commerce context](../packages/commerce/src/context.ts) persists tighter restrictions and serializes critical writes by locking the owner. [Policy](../packages/policy/src/index.ts) intersects diets, combines allergen exclusions and applies the strictest hard limit. evaluateCart checks the entire current cart. Default budget and high-value warnings trigger separate approval steps.
- [Search](../packages/commerce/src/restaurants/index.ts) reads open restaurants and eligible dishes using [menu filters](../packages/commerce/src/menus/index.ts) and [ETA](../packages/commerce/src/eta/index.ts). The query omits descriptions so embedded instructions never reach the client. Sort and pagination are stable.
- [Cart](../packages/commerce/src/carts/index.ts) handles reads and changes for both transports. It locks the active cart, checks version, restaurant and quantity, reloads prices and rolls back violations. A second restaurant cannot silently replace the first.

## 3. Preview, review and approve

[Checkout](../packages/commerce/src/orders/checkout.ts) contains the important boundary between an editable cart and a purchase.

1. previewOrder calls readCheckout, which requires a nonempty cart and saved default address. It computes totals from database rows, checks safety and availability and hashes the ordered inputs. The confirmation lasts five minutes.
2. A form-capable MCP host presents a fresh challenge at each step. A client without forms gets a pending preview. The [terminal helper](../scripts/approve.mjs) requests a signed 90-second challenge from the separate [approval routes](../apps/server/src/routes/approvals.ts). The signature binds the user, token session, confirmation, step and random code. Its audience differs from the authentication audience.
3. approveOrder locks the owner and confirmation, checks the fingerprint again and increments only the expected step. For ₹2,058 with a ₹500 default, the person confirms the purchase, acknowledges exceeding ₹500 and separately approves the high value. A hard limit of ₹500 would prevent this preview entirely.
4. verifyConfirmation rejects edits to address, profile, session, catalog or cart. Removing an address revokes its confirmations. A new login requires a new preview. A decline leaves outstanding steps incomplete. The server cannot independently prove that an external host displayed a prompt to a human. Use trusted clients.

## 4. Commit exactly once

placeOrder takes a confirmation ID and an idempotency key. It first locks the user and checks prior receipts. Repeating the exact request returns the original receipt. Reusing the key for different input fails. A different key cannot reuse a consumed confirmation.

After revalidation, a conditional database update consumes the proof only if still unused and unexpired. createOrder writes the address snapshot, line prices, first event, converted cart and new active cart. The receipt is recorded in the same transaction. If any write fails, PostgreSQL rolls back the entire operation. The original receipt says PLACED even after delivery. Use track_order for current state.

[Drizzle schema](../packages/database/src/schema/index.ts) enforces ownership links and unique keys. [Migrations](../packages/database/src/migrations) make the same schema reproducible. [Seed validation](../packages/database/src/seeds/load.ts) checks original JSON hashes, counts and relationships. The [database client](../packages/database/src/client.ts) supplies the shared connection pool.

## 5. Track or cancel

[Order definitions](../packages/commerce/src/orders/index.ts) define snapshots, ownership and legal transitions. The [lifecycle service](../packages/commerce/src/orders/lifecycle.ts) locks the owner's order and compares its creation timestamp to PostgreSQL time. On each track or cancellation request it records every transition already due. No in-memory timer needs to survive a restart. An overdue cancellation still persists progress before returning an error. Repeating a successful cancellation adds no event.

## 6. Verify the path

Run pnpm test from the repository root after setup. [MCP tests](../tests/integration/mcp.test.ts) start a real loopback HTTP listener, connect the official SDK client and test both consent paths, malicious input and races. The test client simulates the human answers for fixtures only. [Lifecycle tests](../tests/integration/lifecycle.test.ts) use a separate Node process to check recovery. See the [test matrix](TEST_MATRIX.md) for evidence.

## 7. Follow one Genie conversation

1. **Receive.** [Chat routes](../apps/server/src/routes/genie.ts) take the authenticated actor and validate a message. The [repository](../apps/server/src/genie/conversations.ts) reserves its UUID. If the same completed request arrives twice, the saved stream is replayed without adding food again.
2. **Understand.** [Language parsing](../apps/server/src/genie/language.ts) recognizes “Show vegetarian biryani” and “500 ke andar veg food dikhao”. A later “Under ₹300” retains the previous search. The optional [Gemini adapter](../apps/server/src/genie/provider.ts) interprets unfamiliar positive language. The [service](../apps/server/src/genie/service.ts) checks model output and limits model-directed actions to reading or clarification.
3. **Resolve.** The [orchestrator](../apps/server/src/genie/orchestrator.ts) stores a short list of real dish IDs. “Add two dosa” with several matches asks which one. “First” resolves against that list. Mentioning an ID in a question cannot complete a pending addition.
4. **Execute.** The [adapter](../apps/server/src/genie/adapter.ts) uses the official MCP client and the same tool server as external clients. The seven permitted tools exclude placement. Commerce applies saved and session restrictions, prices and restaurant availability. An explicit replacement is validated as one transaction. The original cart survives a rejected replacement.
5. **Confirm.** Preview creates a five-minute confirmation. The [trusted handler](../apps/server/src/genie/confirmation.ts) sees only real incoming confirmation messages. It requires the current preview ID and a typed response. Additional spending approvals require separate challenges. It independently calls the guarded order service and stores the receipt ID for tracking.
6. **Deliver.** The [event contract](../apps/server/src/genie/contracts.ts) names safe progress events for React. The service streams tool names and timings, then saves state and the final response before sending it. A disconnect aborts further work where possible. Never retry a mutation blindly.

[Language tests](../packages/commerce/tests/language.test.ts) cover interpretation. [Chat integration tests](../tests/integration/genie.test.ts) cover PostgreSQL state, SSE, tool execution, checkout and interruption. Synthetic provider responses test the adapter boundary. Only the separate live smoke script verifies a configured Gemini model.

## Recovery after a lost response

Reuse the original message UUID and payload on reconnect. The [conversation repository](../apps/server/src/genie/conversations.ts) checks ownership and the payload fingerprint before replay. An active request can return 409. After two minutes an unfinished reservation without a receipt becomes TURN_INTERRUPTED. Inspect the cart and order history before issuing a fresh command.

The server passes a transaction callback through the authenticated adapter or trusted confirmation handler. Cart edits, placement and cancellation write a minimal response and updated context in the same PostgreSQL transaction as the commerce change. The callback checks the active message and clears pending approval. Losing that reservation rolls back the write. No model or network call runs inside the callback. Normal completion enriches only the old message with full events and metrics. A crash can leave just the minimal receipt and incomplete telemetry. A disconnect cannot undo a committed transaction.

Gemini classification has a 20-second deadline across both attempts. Only HTTP 502, 503 or 504 without Retry-After gets a second attempt, after 500 ms. Cancellation stops the wait and tool execution remains outside the retry. A missing model, quota exhaustion and service failure yield safe error codes. Deterministic commands still run independently. Search removes leading texture and temperature words for discovery. Saved restrictions remain authoritative.

## 8. Follow the browser

[main.tsx](../apps/web/src/main.tsx) connects registration and login to a new conversation. Workspace refreshes the cart, profile, addresses and conversation together. [Settings](../apps/web/src/settings.tsx) manages exclusions and saved addresses. Explore renders authenticated restaurant results. Chat uses the [stream decoder](../apps/web/src/api.ts) to reassemble split UTF-8 frames, check the message ID and stop on the first terminal response. An unfinished stream offers the original request for replay. Provider errors offer supported local commands. Only the typed review form sends a confirmation ID.

[Playwright](../tests/browser/order.spec.ts) exercises the built client against the real server using a synthetic database. The separate interruption case discards an actual committed response before replay. Its provider-rate-limit frame is simulated. The [deployment checklist](DEPLOYMENT.md) describes how to test public services separately.

### Tracing a reviewed speech turn

1. In apps/web/src/voice.tsx, start at listen. Each callback checks it still owns the microphone. Recognition fills the editor. It never calls the ordering API. The voice controls let the user discard the result or switch input mode.
2. Workspace in apps/web/src/main.tsx sends a corrected draft with source voice. The separate approval form still supplies the bound confirmation ID and requires typed input.
3. parseMessage in apps/server/src/genie/language.ts normalizes supported scripts. conversational in natural.ts extracts read filters and interprets complete edit clauses. provider.ts rejects model attempts to supply local control fields. service.ts limits Gemini results to read-only operations.
4. discover and orchestrate in apps/server/src/genie/orchestrator.ts resolve the current candidate list, selected dish and versioned cart. For “isse sasta” a known reference supplies the upper price bound. Multiple options without a selection require clarification. A different restaurant search matches the dish name and excludes the previous restaurant.
5. apps/server/src/mcp/tools.ts validates search inputs. packages/commerce/src/restaurants/index.ts checks actual catalog fields, distance and policy. packages/commerce/src/carts/index.ts locks the cart, checks version and writes the recovery receipt within the transaction. The frontend refreshes from the authenticated backend.

### Complex requests and delivery fees

`apps/server/src/genie/detailed.ts` handles read-only modifiers before the ordinary command grammar. It distinguishes a stated ceiling from an approximate ranking target. The authenticated session keeps the tighter hard budget. A preferred dish may be omitted in a second search, disclosed in the reply, with the other filters preserved. A menu follow-up resolves only against displayed candidates. A combined no-match message describes the filters applied. It does not claim a unique cause without evidence.

The session flag in migration 0003 records delivery-inclusive requests. Search and checkout now use the same delivery tariff. See the pricing section below.

### M6B.5H-R voice recovery

Chrome can return several alternatives for each part of a recording. The review panel keeps the original draft and offers up to five alternatives, each varying a single segment. Selecting one replaces the draft. Review edits before sending. Browser support and candidate quality vary by device and language. No audio or alternative list goes to the Genie backend.

The conversation stores an unresolved allergy flag in its existing JSON state. Ambiguous allergy speech clears pending selections and checkout intent. Genie waits for a standalone explicit restriction before accepting another request. The commerce service applies the restriction before the flag clears. This guard is conversation scoped. It cannot recover an allergy omitted entirely by speech recognition or change independent sessions. Delivery pricing requires a saved same-city address.

### M6B.5H-R2 investigation before repair

The voice client supplies one reviewed transcript. It retains alternatives locally. The original turn is stored by conversation reservation. Previously service.interpret returned parseMessage immediately when routing excluded a partial reviewDiscovery. spokenDiscovery discarded the entire read on residual words. The first observed failure preserved peanut but discarded the food search. The second returned before parsing price or diet. Only unresolvedAllergy survived finish, so the next turn was treated exclusively as a restriction answer. No normalized discovery survived to resume. In continuous mode an empty recognition end after sound immediately entered error, even after playback released the microphone.

The repair in semantic.ts routes long or uncertain discovery speech to the configured structured interpreter. Local evidence and reconciliation still determine which fields may reach commerce. The remote schema separates hard budget from preferredPrice and records uncertainty separately from action. A new code-switched dish proposal must occupy a literal food slot with the rest of the request independently parsed. An unavailable model falls back to verified local fields or clarification.

Conversation state stores a normalized pendingDiscovery projection separately from the original message. An unanswered allergy blocks recommendations. A new supported search can replace the pending one, a cart read can inspect the existing cart and an edit cannot be queued. Only an explicit ingredient answer applies the restriction through tighten and resumes one read. No confirmation, operation or dish selection is part of the projection. An ambiguous delivery phrase beside a cap is treated conservatively as fee-inclusive.

A continuous voice session retries one empty recognition after sound. The existing session effect manages restart and cancellation. A second failure requires manual recovery. The browser still owns transcript quality.

### Delivery discovery after voice review

Roman Hinglish and Devanagari budgeted discovery share the same constraint parser. Parse the diet, timing, cuisine, allergy, price and negative edit clauses separately before building the food query. A spoken oil restriction needs clarification because the catalog cannot verify oil-free preparation. For supported English preference pairs, try the second dish only when the first has no results and retain all hard filters.

Delivery-inclusive and expedited searches set deliveryOnly so the authenticated default address constrains the search city. A restaurant brand on its own does not count as a dish match for these queries. Empty responses identify the food and limits and preserve checkout blocking while charges are unknown.

### Long speech and review

In apps/web/src/voice.tsx, the current recognition object owns callbacks. Replaced objects cannot submit results. Long mode consumes cumulative final results, waits up to six seconds after a speech-end hint for speech to resume and stops at 50 seconds. Some engines supply no pause hints. Press Stop on the recording when finished. Stop session cancels listening and playback. Segment confidence describes the browser candidate, never an individual word or a verified allergy. The original is separate from the editable draft. Long mode always requires review.

The browser can process audio online. Twiggy sends the reviewed text to Genie. No new upload endpoint was added. The language setting requests an installed matching speech voice where possible. Chrome may substitute another voice. Long replies retain the full server text and speak just the first suggestion when the reply exceeds 160 characters. The full list stays on screen.

In apps/server/src/genie/language.ts a standalone unnamed allergy attached to a supported search becomes a pending read. service.ts binds the confirmed ingredient to the authenticated session, consumes the read once and never resumes an edit. spoken-discovery.ts handles punctuation and explicit Hindi amounts. detailed.ts separates English meal and meeting clauses from the dish query. All paths still use the original MCP authorization and checkout checks.

### Reading the voice search evidence

A voice turn can contain a complete sentence with a missing article, a spoken number, a negative instruction or a code-switched exclusion. detailed.ts normalizes read-only countdown clauses. spoken-discovery.ts consumes explicit constraints and common food spellings. semantic.ts still attempts the configured model for complex discovery and requires trusted reconciliation. service.ts suspends the read when an unclear phrase sounds like an allergy binding. Only a confirmed ingredient may resume it. Words suggesting an ingredient alone are not consent to change a cart.

An explicit requested ceiling and the effective hard session ceiling can differ. The commerce transaction in context.ts intersects restrictions. service.ts explains the earlier limit when it is lower, while orchestrator.ts sends the stricter price to search_restaurants. The profile's usual budget remains a preference. No fee quote or permission to increase a hard limit is implied.

The health response includes X-Twiggy-Revision only if Render supplies a valid 40-character lowercase commit identifier. Health status alone cannot establish the deployed revision.

## Delivery pricing and trusted approval

Start with `packages/policy/src/pricing.ts`. The server prices integer rupee line items and adds a single simulated distance fee per basket. `packages/commerce/src/pricing.ts` checks the saved address city and uses the ETA distance. See README for the tariff. Search prices each candidate independently. An absent quote cannot establish delivered affordability. The cart exposes a nullable payable amount and a separate subtotal.

In `packages/commerce/src/orders/checkout.ts`, preview and placement re-read the locked basket and pricing inputs. A changed fingerprint invalidates consent even at the same total. Orders already store both subtotal and total, so tracking derives the historical delivery fee by subtraction without a migration. Changing a session ceiling in `packages/commerce/src/context.ts` checks the previous value under the owner lock and expires existing approvals. This action is available only through the authenticated settings endpoint. Ordinary chat and tools can never raise a session limit.


## M6B.7 cart and conversation UI

The cart in `apps/web/src/main.tsx` reads the quote from commerce and compares its payable amount with the session limit or profile preference. The server saves the most recent accepted request limit separately in conversation state. A trusted limit revision clears that request label and invalidates approvals. Preview expiry is also checked server-side. The browser countdown is informational.

`packages/contracts/src/meal-read.ts` is shared with the voice UI and re-exported by `apps/server/src/genie/meal-read.ts`. It consumes supported read-only clauses. A future instruction about quantities does not grant permission to add an item. Unknown clauses fall back to the existing interpretation path. For two alternatives the orchestrator searches both with the same restrictions and interleaves unique results before assigning selection numbers. The catalog cannot verify oil content or schedule tomorrow’s delivery.


### M6B.7 continuous voice checkout

The browser builds the readout from the authenticated preview in `apps/web/src/voice-order.ts`. The active recognition instance sends a bound decision once. `packages/contracts/src/voice.ts` recognizes whole decisions only. `apps/server/src/genie/confirmation.ts` checks both references against the pending first step before calling checkout. No approval goes to Gemini. The browser can report playback completion but cannot authenticate the speaker.

### Conditional voice requests

`packages/contracts/src/compound-discovery.ts` separates a future quantity request from the current discovery before validating the remaining meal fields. Unknown restrictions in that future clause prevent detachment. The web app can read back the original draft without executing hypothetical edits. The server independently derives the same evidence in `apps/server/src/genie/semantic.ts`. The provider can return two search terms, but the reconciliation step accepts only independently grounded alternatives. Missing fields, unsupported actions and provider outages cannot turn this request into a cart edit. The existing allergy gate runs before interpretation. The commerce layer keeps an earlier tighter ceiling while the conversation records the new request.

### M6B.7 multilingual alternatives

A generic clarification can happen before the catalog is queried. In `apps/server/src/genie/semantic.ts`, `interpret` checks the shared `packages/contracts/src/alternative-frame.ts` before accepting an incomplete legacy parse. The browser also uses this read-only frame to decide when to offer a spoken draft for review. It never grants checkout authority. A user must explicitly send the reviewed search.

The frame recognizes a bounded vocabulary of two alternatives, a time limit and a delivery-inclusive price. It separates prohibited and conditional edits from current requests, checks exclusions and units, retains the latest recognized spice preference and distinguishes price preferences from ceilings. Unrecognized requests outside that domain continue into the existing routes. A previous hard session cap is enforced by commerce even when the new request has a different ETA or price.

`provider.ts` compares model terms with the two independently identified dishes after script and descriptor normalization. `resolveAlternative` accepts only a matching read for response language. Local evidence owns constraints and ranking even when Gemini is available. Missing or invalid model output cannot introduce an edit. `orchestrator.ts` searches each alternative separately, then ranks eligible candidates by cuisine, spice and speed. Preferences do not guarantee an exact match.

For diagnostics, filter server logs by `genie_turn` and message UUID. Stages record source, normalized length, session flags, grounded catalog terms, decision, provider outcome and allowed search arguments. Raw text, audio, addresses and approval credentials are excluded. Browser recognition confidence is not sent to this endpoint. Voice source alone is insufficient evidence of human speech.

The shared discovery vocabulary normalizes Hindi-script renderings of English units, cuisine and delivery terms before extracting fields. A complete single-dish Hindi read can be offered for review if the recognizer omitted the other dish. The missing dish is never guessed. In continuous mode, eligibility for short follow-up commands is independent of long capture. A search readback accepts Hindi search instructions only for an active search draft. It cannot approve a pending checkout.
