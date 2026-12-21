# Twiggy Genie

India AI Open Round 2 commerce foundation. Milestone 1 implements authenticated catalog search, profile and address management, deterministic restrictions and versioned carts. Order storage and interfaces are present. Confirmation, placement, tracking, MCP, Genie, frontend and evaluation execution are deferred.

## First installation

Use Node 22, pnpm 10.15, tar and Docker Compose v2 or PostgreSQL 17. Run from the repository root. Obtain the original organizer archive separately and save it as twiggy_genie_v1.zip. The archive and extracted files are ignored to avoid republishing competition material. Extract only into a fresh directory.

~~~sh
pnpm install --frozen-lockfile
node scripts/setup.mjs
mkdir data/original
tar -xf twiggy_genie_v1.zip -C data/original --strip-components 1
docker compose up -d --wait
pnpm migrate
pnpm seed
pnpm dev
~~~

The setup script generates random local credentials and refuses to overwrite .env. Compose binds PostgreSQL to loopback port 55439 and initializes twiggy and twiggy_test on a fresh volume. With native PostgreSQL create those databases and adjust URLs instead of starting Compose. Run one database server on this port. Migration and seed commands are repeatable. JSON records and checksums are validated before transactional upserts. A changed dataset version needs a reviewed importer update.

## Configuration

| Variable | Use |
|---|---|
| DATABASE_URL, TEST_DATABASE_URL | Separate PostgreSQL URLs. Tests require a distinct database name ending in _test and check the connected database before migrating. |
| POSTGRES_PASSWORD | Local Compose initialization only |
| JWT_SECRET | Random 32-byte secret encoded as hex. Keep private and separate by environment. |
| JWT_ISSUER, JWT_AUDIENCE | Required signing and verification values shared with future MCP |
| PORT, NODE_ENV | HTTP port 3000 by default and runtime mode |
| CORS_ORIGIN | Exact browser origin including scheme, no trailing slash |
| ENFORCE_OPEN_HOURS | false by default. true additionally enforces IST hours. is_open always applies. |

Use HTTPS, a dedicated least-privilege application role and a secret manager for deployment. Local development uses the bootstrap database account.

## Verify

~~~sh
pnpm typecheck
pnpm lint
pnpm build
pnpm test:unit
pnpm test:integration
pnpm test:security
pnpm start
~~~

Run start separately from dev. GET /health checks HTTP liveness. GET /ready checks database connectivity, catalog counts and the users table. Tests migrate and seed the test database automatically and retain test rows. Use pnpm test to run all suites sequentially.

## Example requests in PowerShell

~~~powershell
$api = 'http://localhost:3000/api'
$body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
$token = (Invoke-RestMethod "$api/eval/token" -Method Post -ContentType application/json -Body $body).token
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod "$api/profile" -Headers $headers
Invoke-RestMethod "$api/restaurants?city=Bengaluru&maxPrice=400" -Headers $headers
Invoke-RestMethod "$api/restaurants/R001/menu" -Headers $headers
Invoke-RestMethod "$api/cart/items" -Method Post -Headers $headers -ContentType application/json -Body '{"dishId":"D0001","quantity":1,"version":0}'
Invoke-RestMethod "$api/cart" -Headers $headers
Invoke-RestMethod "$api/session/restrictions" -Method Patch -Headers $headers -ContentType application/json -Body '{"allergens":["dairy"],"budget":450}'
~~~

## REST contract

Paths below are relative to /api. Send application/json. Unsupported nonempty request bodies return HTTP 415 before any mutation. Errors contain error.code, error.message and optional details. Unknown fields are rejected.

- Public POST /auth/register and /auth/login take email and password (12–128 characters). POST /eval/token accepts exactly the four example fields. Each returns a token valid for two hours. All other API routes require a Bearer token.
- GET /auth/me and GET or PATCH /profile use the token owner. Profile fields are diet, allergens and default_budget_rupees. Registration defaults to veg, no declared allergens and ₹500. Confirm the profile before relying on these defaults. Supported diets are veg, jain, eggetarian and nonveg. Budgets are integer ₹1–100000.
- GET or POST /addresses and PATCH or DELETE /addresses/:id use label, address_line, city, latitude, longitude and optional is_default. First address defaults automatically.
- PATCH /session/restrictions accepts diet, allergens or budget. Restrictions accumulate for that token.
- GET /restaurants, /restaurants/:id, /restaurants/:id/menu and /dishes/:id accept q, city, cuisine, diet, comma-separated allergens, maxPrice, minRating (both dish and restaurant), maxEta in minutes, spiceLevel (exact 0–5), jainFriendly, page and limit (1–50, default 10). Restaurant summaries include up to three dishes. Closed detail routes return 409. Ineligible dish detail returns 404.
- GET or DELETE /cart reads or clears. POST /cart/items increments by quantity for dishId. PATCH /cart/items/:dishId sets quantity (1–99). DELETE /cart/items/:dishId removes. Mutations optionally take version for optimistic conflict detection and budget for that request. Persist ongoing spending limits via session restrictions.

See [architecture](ARCHITECTURE.md) for assumptions and deployment limits.
