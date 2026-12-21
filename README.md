# Twiggy Genie

India AI Open Round 2 commerce foundation. Milestone 1 implements authenticated catalog search, profile and address management, deterministic restrictions and versioned carts. Milestone 2 adds authenticated Streamable HTTP MCP, confirmation, simulated placement, tracking and cancellation. Genie, frontend, public hosting and evaluations remain pending. See the [code walkthrough](docs/CODE_WALKTHROUGH.md).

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

## Milestone 2 · MCP client guide

For an existing M1 workspace, run `pnpm install --frozen-lockfile`, `pnpm migrate` and restart the server. A fresh installation uses the same setup above. Use the evaluation token example above with a fresh user. Configure a Streamable HTTP client for `http://127.0.0.1:3000/mcp` with the Authorization bearer header on **every** request. Use HTTPS outside local development. Browser origins must match CORS_ORIGIN. Use the SDK handshake, preserve Mcp-Session-Id and terminate the session when done.

Example using the installed TypeScript SDK from a Node ES module with TWIGGY_TOKEN privately set in the environment:

~~~js
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
const client = new Client({ name: "example", version: "1.0" })
const transport = new StreamableHTTPClientTransport(new URL("http://127.0.0.1:3000/mcp"), {
  requestInit: { headers: { Authorization: "Bearer " + process.env.TWIGGY_TOKEN } }
})
await client.connect(transport)
try {
  console.log((await client.listTools()).tools.map(tool => tool.name))
  const result = await client.callTool({ name: "get_menu", arguments: { restaurantId: "R001" } })
  console.log(result.structuredContent)
} finally {
  await transport.terminateSession()
  await client.close()
}
~~~

### Tool examples

Use the objects below as arguments. Replace angle-bracket placeholders with values from earlier results. Search and menu accept the REST filter names using JSON numbers, booleans and an array of allergens. Results include structuredContent and equivalent JSON text. Check isError and error.code before proceeding.

| Tool | Arguments | Result |
|---|---|---|
| search_restaurants | {"city":"Bengaluru","diet":"veg","maxPrice":400,"allergens":["peanut"]} | Ranked restaurant summaries with matching dishes |
| get_menu | {"restaurantId":"R001","limit":10} | Eligible menu page |
| add_to_cart | {"dishId":"D0001","quantity":1,"version":0,"budget":400} | Incremented cart with server total |
| view_cart | {} | Current contents, version and violations |
| preview_order | {"budget":400} | Five-minute confirmation, summary, approval status and required steps |
| place_order | {"confirmationId":"<preview UUID>","idempotencyKey":"<unique request UUID>"} | Original placement receipt with orderId |
| track_order | {"orderId":"<order UUID>"} | Current status, items and event history |
| cancel_order | {"orderId":"<order UUID>"} | Cancelled status or ORDER_NOT_CANCELLABLE |

Use the same idempotency key for network retries of a placement. Use a new key for a new purchase. It must be 1–128 non-whitespace characters. Cart addition increments, so supply the expected version for stale-write protection. A budget on add applies to that request. Supply the hard budget at preview to bind it to checkout or persist it via PATCH /api/session/restrictions for the token. Tools never take a user ID, arbitrary address, price or approval flag.

### Human approval

A client advertising form elicitation must present each server challenge to the user. Review the summary and type the displayed phrase including its random code. Above the default budget, acknowledge the overrun. Above ₹2,000, separately approve the high value. Both apply when both thresholds are exceeded. A decline or incomplete response leaves placement blocked.

Without forms, preview returns pending. In a trusted PowerShell terminal with the same evaluation token in $token, run the following from the project root. Use the actual confirmation ID and your trusted server origin. Never paste credentials into chat or tool inputs.

~~~powershell
$env:TWIGGY_TOKEN = $token
$env:TWIGGY_ORIGIN = "http://127.0.0.1:3000"
$confirmationId = Read-Host "Preview confirmation UUID"
try { pnpm approve $confirmationId } finally { Remove-Item Env:TWIGGY_TOKEN }
~~~

The CLI requests an authenticated POST /api/confirmations/:id/challenge and sends the signed challenge and typed phrase to POST /api/confirmations/:id/approve. Challenges expire in 90 seconds. After approval return to the MCP client for place_order. Re-preview if the cart, profile, address, catalog or restrictions changed. Only use clients you trust to keep the credential private and display prompts faithfully.

The simulator reconciles progress on track or cancel. At 30, 90, 180 and 300 seconds from placement it reaches ACCEPTED, PREPARING, OUT_FOR_DELIVERY and DELIVERED respectively. Only PLACED or ACCEPTED may be cancelled. Repeated cancellation reports the same terminal state. No real food is ordered.

Run `pnpm exec vitest run tests/integration/mcp.test.ts tests/integration/lifecycle.test.ts --no-file-parallelism` for the real-client and lifecycle checks. See [architecture](ARCHITECTURE.md) for hosting constraints.
