# Architecture

One Express process and one PostgreSQL database. The pnpm workspaces share root dependencies and one strict TypeScript build. Relative imports across source packages keep the compiled tree runnable without a package bundler. HTTP tests live under tests plus server header checks. The SQL migration journal stays beside the database schema.

## Deployment and trust boundaries

```mermaid
flowchart TD
  UI["React on Vercel · browser voice and text"] -->|HTTPS REST and SSE| API["Express on Render · authenticated application routes"]
  API --> Genie["Genie · conversation and validation"]
  Genie -->|optional structured intent| Gemini["Gemini"]
  Gemini -->|untrusted proposal| Genie
  Genie -->|allowlisted tools| Tools["Shared MCP tool handlers"]
  Client["External SDK client"] -->|Bearer + Streamable HTTP| MCP["Render /mcp"]
  MCP --> Tools
  API -->|Explore and cart| C["Commerce services"]
  Tools --> C
  Genie -->|explicit decision| Approval["Trusted approval handler"]
  Approval --> C
  C --> P["Diet, allergens, budget and simulated fees"]
  C --> DB[("Neon PostgreSQL over TLS")]
  Genie -->|conversation state| DB
```

The in-process tool path avoids a network round trip. External clients use the same operations through the authenticated gateway. Keeping commerce in one process lets checkout lock and revalidate the basket in one transaction. Restarting the process drops live transports, so external clients must reconnect. The durable state remains in PostgreSQL.

Each conversation belongs to an authenticated owner. Its structured state links follow-ups to earlier results and pending previews. A confirmation binds the owner, versioned cart, address and pricing snapshot. Approval evidence and order idempotency are checked by trusted server code even when an external client calls placement. The model receives no placement capability.

## Request path

Helmet, exact-origin CORS, metadata-only request logs and a 16 KiB JSON limit run before routes. Public credential and evaluation routes apply per-IP limits of 20 combined auth requests and 180 evaluation requests per minute. Argon2id protects passwords. HS256 verification requires issuer, audience, expiry, UUID subject and signed session identifier. A database lookup resolves the account. No identity comes from request bodies. The JWT ID scopes session restrictions. Each login starts a new session.

Account controllers own registration, synthetic evaluation provisioning and owner-scoped address/profile updates. Commerce accepts a trusted actor and validated commands. Contracts centralize Zod inputs and errors. The pure policy package accepts structured facts. Observability emits only request ID, method, status and duration.

## Storage and concurrency

Users own one profile, addresses, carts, session restrictions, orders and scoped idempotency records. Restaurants own dishes. Cart items reference dishes and are unique per cart. Order items snapshot prices and names, orders snapshot delivery addresses and order events retain transitions. Confirmation composite foreign keys bind both cart and address to the owner. See packages/database/src/schema and the generated migration for exact constraints.

Registration creates the account, profile, active cart and optional synthetic address atomically. Profile, address, restriction and cart changes serialize on the owner row. Cart mutations also lock the active cart and hold shared catalog locks, enforce one restaurant, validate quantities, recompute totals from stored prices and advance the version inside the transaction. A rejected write rolls back. Concurrent adds accumulate. Sets use the last serialized value unless a supplied stale version causes 409. Removing or clearing items remains possible when restrictions invalidate the cart. A read returns violations without deleting anything. Empty carts have no policy conflicts but cannot constitute an order.

## Safety and discovery

Diet categories are Jain vegetarian, other vegetarian, egg and nonvegetarian. Saved, session and query permissions intersect. Allergen exclusions accumulate across sources. Canonical allergens are peanut, tree_nut, dairy, gluten, soy, egg and shellfish. Known aliases normalize before checks. Unknown values fail validation. Ambiguous language must prompt clarification in Genie. Only profile management can change saved restrictions.

A hard budget takes the minimum of session and request limits. A default overrun and a total above ₹2,000 produce independent acknowledgment requirements. A policy pass only describes compatibility. It grants no authority to place an order.

A repeatable-read catalog query selects explicit restaurant fields without descriptions. Filtering and sorting run in memory over at most the competition catalog. Exact text matches outrank substrings, followed by rating descending, ETA ascending and ID. Restaurant ETA uses the highest-ranked matching dish. is_open is mandatory. Optional hours use IST, inclusive opening and exclusive closing, including overnight schedules. Dataset spice values include zero despite the README.

ETA adds prep minutes to rounded-up Haversine travel minutes at 24 km/h using a 6,371 km radius. It models straight-line travel without traffic or road routing. A default address takes precedence. Without one, estimates use each restaurant city's fixed center. No service radius is inferred. Evaluation addresses use these fixed approximate coordinates independently of restaurant data.

| City | Latitude | Longitude |
|---|---:|---:|
| Bengaluru | 12.9716 | 77.5946 |
| Mumbai | 19.076 | 72.8777 |
| Delhi | 28.6139 | 77.209 |
| Hyderabad | 17.385 | 78.4867 |
| Chennai | 13.0827 | 80.2707 |
| Pune | 18.5204 | 73.8567 |


## Streamable HTTP and checkout

The official SDK handles MCP at /mcp. Every request verifies the bearer. An in-process map binds each transport ID to the verified user and JWT session. A process accepts up to 500 sessions with a 15-minute idle timeout. Use one instance or sticky routing and a proxy that supports streaming without buffering. A server restart requires a fresh MCP initialization. Reconnect with the same valid token to retain persisted restrictions and pending checkout.

Tool arguments come from strict Zod schemas. Search, cart and policy are shared with REST. A preview takes a consistent locked snapshot and stores a five-minute confirmation. Each typed form response or signed terminal challenge advances one step under lock. A changed profile, address, session restriction, menu, amount or cart invalidates the proof. A conditional update checks expiry again after lock waits. Order creation, initial event, address and price snapshots, cart replacement and scoped receipt commit together. See [confirmation decision](docs/decisions/003-confirmation-security.md).

Tracking and cancellation persist due transitions on demand using PostgreSQL time and a locked order row. This avoids a worker and survives downtime. Direct database readers may see the last reconciled status until a service call.

## Integration and limits

Genie uses GENIE_TOOL_NAMES and reserves placement for its trusted server handler. External clients expose all eight tools and are responsible for showing elicitation to people. No authentication protocol here proves physical human presence. See [walkthrough](docs/CODE_WALKTHROUGH.md).

Token refresh, server-side revocation, account cleanup and distributed rate limits remain pending. Configure HTTPS, deployment-specific proxy controls, audit retention and cleanup before public hosting. Food safety relies on declared profile and menu data and cannot guarantee absence of cross-contact.

## Genie processing and recovery

Authenticated POST requests stream typed events from the transport-independent runTurn service. PostgreSQL stores structured context (language, bounded options, current dish, restrictions summary, pending confirmation and last order) per owner and JWT session. The same token shares cart and restriction state across chats. Chat history is never sent wholesale to a provider. Only the current text and bounded previous search context are eligible for Gemini. User text is untrusted and can contain private information. Do not send secrets in chat.

The deterministic parser handles explicit commands, exclusions, budgets, quantities and negation. For an unfamiliar positive request the optional Gemini REST adapter uses constrained JSON and Zod. Search, cart inspection, tracking and clarification are the only model-directed outcomes. The host executes supported tools over a linked pair of SDK transports. Versioned set, remove and replace operations use the shared cart service directly because the external eight-tool contract has no corresponding edits. The provider can retry classification once on HTTP 502, 503 or 504 without Retry-After, within one abortable 20-second deadline. This never retries a tool or a commerce operation. The model has no raw tool connection, credentials or checkout approval authority.

The conversation repository reserves each message UUID and payload fingerprint under a row lock. It releases the lock before any network call. Progress streams immediately, while terminal events and updated context are committed before delivery. Repeating a completed message replays stored events. A crashed reservation never reexecutes automatically. After two minutes a different message can resume the conversation. Inspect authoritative cart and order state first. Genie cart writes, placement and cancellation commit a replay receipt and conversation context in the commerce transaction. A delayed writer without the matching reservation rolls back. The server records response events, latency, tool counts and reported token usage. Limit retention before public deployment.

The trusted chat handler checks the pending preview and the raw decision before any model routing. A voice preview issues a separate random challenge bound to the pending confirmation. Only the first approval accepts an explicit spoken decision. A typed preview, missing challenge, stale snapshot, unknown utterance or extra spending challenge cannot be approved by voice. Placement still uses the owner lock, expiry, fingerprint, monetary checks and idempotency key. The client and browser report speech events. The server cannot attest to physical playback or speaker identity.

## Web boundary

React and Vite render a static UI. Requests go to the same origin by default or directly to the configured HTTPS API origin. Render runs one Express service for authenticated chat, REST and MCP. Vercel serves only static build files. Neon holds application state. See the [deployment checklist](docs/DEPLOYMENT.md) for this target architecture.

The client keeps its bearer, active conversation ID, up to 40 displayed turns and any outstanding retry payload in sessionStorage. This supports same-tab refresh. JavaScript running on the origin can read that storage. Logout clears the tab without revoking an already issued JWT. There is no cross-device chat history. React renders untrusted text as text. Tool events indicate progress only. No browser code has database or provider credentials.

A message UUID is persisted before sending. After interruption the client offers a manual identical replay. HTTP cart writes include the last version and refresh authoritative state on completion or failure. A dedicated typed approval form uses the current server-issued confirmation and exact user input. Editing a cart can invalidate an earlier preview even if totals match. The server rechecks the fingerprint.


Tool progress comes from SSE tool_started and tool_completed events. Completion describes one MCP call. The terminal message and authenticated state refresh determine the turn outcome. A missing completion never implies success. See the [architecture audit](docs/TEST_MATRIX.md#architecture-audit-before-voice).

### Browser speech boundary

apps/web/src/voice.tsx keeps one active recognition instance. Automatic capture requires an explicitly started session. Speech output, a pending request or a review draft suspends capture. The UI checks the refreshed preview before speaking it, then arms the decision only on playback completion. Stopping, leaving chat or losing visibility invalidates capture. The session does not resume after a reload. The normal retry path retains the message UUID.

The server continues to apply policy, ownership and confirmation checks. apps/server/src/genie/confirmation.ts rejects voice approval even with the matching ID. The browser speaks the reply after a terminal event and uses a generic prompt for previews. The application sends no audio files to Express. Ordinary submitted message text still follows chat persistence rules.

When an ordinal add has no active candidates, offerMenu in apps/server/src/genie/orchestrator.ts reads the current restaurant menu for a nonempty cart or repeats discovery under the session filters for an empty cart. It emits clarification_required with numbered choices. This turn never applies the ordinal to a newly fetched list. A distinct follow-up is required. Read-only menu requests normalize Hindi menu words and common dish terms before catalog search.

### Speech reliability and conversation context

Recognition, interpretation and commerce have independent failure paths. A recognition error produces no Genie request. A transport failure after submission uses the existing message identifier. A new recording is a new draft. Stop and discard invalidate stale callbacks. Starting capture cancels playback first and refuses to open the microphone while speech is still playing. The browser may download a language pack only on user action. A selected local mode never silently falls back to network recognition.

The server distinguishes minutes from rupees, keeps exclusions in the authenticated session and applies search filters before pagination. ETA uses preparation time plus distance divided by 24 km/h, rounded up to whole travel minutes. The default saved coordinates are used when available, otherwise the restaurant city centre is an approximation. Delivery-time and explicit city searches filter against the saved city when present. General catalog browsing can span cities. ETA is an estimate. Spicy means level 3 or higher and mild means level 0 or 1. These are application conventions.

Cart undo covers the most recent simple Genie addition, quantity change or removal. The server checks both active cart ID and version before applying the inverse through the same policy checks. A stale undo asks for clarification. Replacement, checkout and cancellation have no automatic inverse. Speech and model output cannot satisfy a pending typed approval.

## Landing, chat and evaluation

The public page passes a selected example into React state. Authentication creates a conversation and opens the composer with an editable draft. Sending remains a separate action. Sign-out clears the draft. The composer follows the visual viewport. A native modal cart replaces the desktop panel at narrow widths.

The local interpreter handles meal terms, exclusion clauses, delivery constraints and group quantities. A group request lists real dishes and records the requested quantity for a single follow-up selection. An explicit choice goes through the versioned cart service. A model cannot initiate the pending edit. Suggestions display the restaurant name returned by the tool. Descriptions remain outside the model context.

The private evaluation enters through authenticated Express routes using Supertest. Genie calls the SDK commerce adapter. The runner compares the streamed result against the original expectations and reads the cart, order count and message metrics from isolated PostgreSQL. It has no placement permission or production route. See evaluation/official.spec.mjs and the README for scoring boundaries.

### Judge interface

All eight tools expose input and output JSON schemas. Successful results preserve the same JSON in structuredContent and the text payload. The official SDK checks the declared success schema. Tool errors remain tagged with isError. The local conversational interpreter can decrement a known quantity or remove a previous item when the last edit belongs to the same cart version. Commerce still validates the mutation. The opt-in model probe is independent of the private organizer evaluation.

When PostgreSQL disconnects an idle client, pg removes it from the pool. The pool error listener emits only a fixed event name. Later checkouts can reconnect. Active transactions are never replayed by this listener.

## M6A discovery and follow-ups

The shared search service ranks exact and partial dish-name matches ahead of restaurant and cuisine matches after eligibility filters and before pagination. Genie keeps direct matches when present and labels an indirect result set. It stores the displayed sequence before accepting ordinals. Cart totals use authenticated view_cart. The provider remains limited to classification, with one bounded transient retry before tool dispatch.
Voice uses the same authenticated message stream, conversation, server policy, tools and cart as typing. Browser recognition supplies editable text. Recording stops playback, a new recording discards the unsubmitted draft, and late callbacks are ignored. Download, capture, final transcription and playback waits are bounded. No recognition result auto-submits. Voice never supplies approval evidence. Only the dedicated trusted checkout flow can consume a confirmation.

### Conversation viewport

In `apps/web/src/main.tsx`, the conversation history owns scrolling. The shell follows the visual viewport and the composer is a sibling of history. A passive scroll listener records whether the reader is within 48 CSS pixels of the end. ResizeObserver watches both history and its content so tools, streamed replies and changes in keyboard height respect that choice. Jump to latest restores following. The cart has its own overflow region. The previous unconditional scrollIntoView moved readers on every update, and the short-screen rules handed scrolling to the document when voice expanded.

## Delivery pricing and trusted approval

Start with `packages/policy/src/pricing.ts`. The server prices integer rupee line items and adds a single simulated distance fee per basket. `packages/commerce/src/pricing.ts` checks the saved address city and uses the ETA distance. See README for the tariff. Search prices each candidate independently. An absent quote cannot establish delivered affordability. The cart exposes a nullable payable amount and a separate subtotal.

In `packages/commerce/src/orders/checkout.ts`, preview and placement re-read the locked basket and pricing inputs. A changed fingerprint invalidates consent even at the same total. Orders already store both subtotal and total, so tracking derives the historical delivery fee by subtraction without a migration. Changing a session ceiling in `packages/commerce/src/context.ts` checks the previous value under the owner lock and expires existing approvals. This action is available only through the authenticated settings endpoint. Ordinary chat and tools can never raise a session limit.
