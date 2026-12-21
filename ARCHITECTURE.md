# Architecture

One Express process and one PostgreSQL database. The pnpm workspaces share root dependencies and one strict TypeScript build. Relative imports across source packages keep the compiled tree runnable without a package bundler. HTTP tests live under tests plus server header checks. The SQL migration journal stays beside the database schema.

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

## Later integration and limits

The future Streamable HTTP MCP adapter must verify tokens and call search, cart and tighten with a server-derived actor and the same hours setting. Genie may call discovery, cart and preview tools. Keep placement outside its tool registry. Treat text as untrusted data throughout. No model can approve a purchase. See [confirmation design](docs/decisions/003-confirmation-security.md).

No placement, preview endpoint, confirmation consumption, simulator, order tracking or MCP transport exists yet. Transition definitions are provisional. No refresh, revocation, evaluation-account cleanup, distributed rate limiter or proxy trust configuration exists. Configure deployment-specific network controls, audit retention and cleanup before exposing the service publicly. Profile allergens are user-declared and catalog labels cannot guarantee absence of cross-contact.