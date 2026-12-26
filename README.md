# Twiggy Genie

India AI Open Round 2 commerce foundation. Milestone 1 implements authenticated catalog search, profile and address management, deterministic restrictions and versioned carts. Milestone 2 adds authenticated Streamable HTTP MCP, confirmation, simulated placement, tracking and cancellation. Milestone 3 adds persistent English and Hinglish chat, streaming and optional Gemini interpretation. Milestone 4A adds a responsive React ordering client. The competition demo is live. Browser voice input is experimental. Live audio verification and official evaluations remain pending. See the [code walkthrough](docs/CODE_WALKTHROUGH.md).

## Hosted competition demo

- [Open Twiggy Genie](https://twiggy-genie-web-nine.vercel.app/) on Vercel
- [Backend health](https://twiggy-genie-api-o9nn.onrender.com/health) and [catalog readiness](https://twiggy-genie-api-o9nn.onrender.com/ready) on Render
- [Authenticated MCP endpoint](https://twiggy-genie-api-o9nn.onrender.com/mcp) for Streamable HTTP clients. A browser without a bearer credential receives HTTP 401.

Orders are simulated. Use synthetic test details. The free backend can take time to wake after inactivity. Check readiness before submitting a new message. See the [verification matrix](docs/TEST_MATRIX.md) for current evidence and limitations.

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
| JWT_ISSUER, JWT_AUDIENCE | Required signing and verification values shared with MCP |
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

## Milestone 3 · Genie

Run `pnpm migrate` and restart the server after upgrading. Use the same bearer token throughout a conversation. Common commands work without a remote model. For optional Gemini interpretation of unfamiliar language, set GEMINI_API_KEY and GEMINI_MODEL in the ignored .env file. Use a bare structured-output model ID available to your account. A model listing alone does not prove that generation works. Check the actual intent response before relying on the model. MODEL_NOT_FOUND indicates HTTP 404. Check quota for MODEL_RATE_LIMITED. A transient HTTP 502, 503 or 504 without Retry-After permits one retry before any tool runs. Run `pnpm exec tsx scripts/gemini-smoke.ts` to make one live request. This can incur usage charges. No Gemini credential is needed by CI or local deterministic tests. Without configuration, unrecognized requests prompt clarification.

| Endpoint | Body | Response |
|---|---|---|
| POST /api/genie/conversations | {} | 201 with conversationId |
| GET /api/genie/conversations/:id | none | Current structured state and busy flag |
| POST /api/genie/conversations/:id/messages | messageId UUID, text (1–600 characters), optional source and confirmationId | Server-sent events over POST |

Example using the existing PowerShell $api and $headers above with a fresh token:

~~~powershell
$chat = Invoke-RestMethod "$api/genie/conversations" -Headers $headers -Method Post -ContentType application/json -Body '{}'
$path = "$api/genie/conversations/$($chat.conversationId)"
$body = @{ messageId = [guid]::NewGuid(); text = 'Show vegetarian biryani' } | ConvertTo-Json
(Invoke-WebRequest "$path/messages" -Headers $headers -Method Post -ContentType application/json -Body $body).Content
Invoke-RestMethod $path -Headers $headers
~~~

Repeat with a new UUID per turn. Try “Under ₹300”, “Add the first one”, “Show my cart” or “Preview my order”. Try “500 ke andar veg food dikhao”, “2” and “Do plate add karo” to select the second option and request two plates. The server may reject the total. A session budget can only tighten. Use explicit IDs for edits such as “replace D0001 with D0003”. The cart service rechecks the complete proposed change before committing.

Read the POST response using fetch and a streaming UTF-8 decoder. Split complete events on a blank line, then parse the data line as JSON. A single network chunk can contain partial or multiple events. The stream starts with message_started, reports tool_started and tool_completed, and may emit cart_updated. Terminal events are message_completed, confirmation_required, clarification_required or error. Before streaming starts, request errors use the usual HTTP JSON envelope.

On confirmation_required, show the preview and preserve its confirmationId. For typed checkout, after the user types the requested response, send a **new** message with that ID, source "typed" and the exact text, such as "Yes, confirm." or "Order confirm karo". Never auto-echo instructions. Budget and high-value steps require their own displayed amount and code. A generic yes or an unrelated turn cannot complete checkout. The continuous voice flow below requires a separate preview challenge. Use “Track my order” or “Mera order kaha hai?” after placement.

Use the same messageId and identical fields only when retrieving a previous result. A changed payload conflicts. A busy conversation returns HTTP 409. After disconnect, inspect the cart and conversation before starting a new mutation. A database write already in flight can finish even after the connection closes.

### Continuous integration

The [workflow](.github/workflows/verify.yml) installs the locked dependencies, checks types, lints, builds, runs unit tests and migrates an isolated PostgreSQL 17 service. Every run exercises synthetic integration and security suites without private data. Trusted main can also run the complete suites in a separate database using TWIGGY_DATASET_URL, an authorized HTTPS archive secret. Without it the summary marks private verification blocked. Pull requests never receive that URL. Run the complete suite locally before publishing.

For an opt-in live check, use a disposable seeded development database with evaluation access enabled and run `pnpm exec tsx scripts/verify-live.ts`. This creates evaluation users and carts, sends 14 paid synthetic requests and exits unsuccessfully on a provider or application failure. Local commands use independent comparison probes that cannot execute tools.

## React ordering client

Run `pnpm build` and `pnpm start` after database setup, then open the server root. For hot reload run `pnpm dev` and `pnpm web:dev` in separate terminals. See [web setup and browser tests](apps/web/README.md) and [Render, Neon and Vercel deployment](docs/DEPLOYMENT.md).

Register with a test email and a password of at least 12 characters. Set dietary preferences and a default delivery address in Profile. Use Explore or type “Dosa dikhao” in Chat. The cart uses current server prices. Preview and type each displayed approval yourself. Orders are simulated. Open the cart to track or cancel before preparation. Sign out to clear this tab's session. Avoid shared devices and never put credentials into chat.

Chat shows each tool by name with Running, Completed or Completion unconfirmed. Check the refreshed cart for the committed quantities and total before retrying a turn.

### Voice ordering in Chat

Choose the speech language and **Start continuous voice**. The microphone closes while Genie speaks and restarts after playback in an active session. Say “Show dosa”, “Add the first one”, then “Preview order”. The simulation reads your items, delivery charge, total and saved address aloud. Use headphones in a private space. Browser speech services may process audio online. **Voice settings** contains one-shot recording, device options, draft review controls and the automatic submission preference.

After the complete review say “confirm”, “haan order confirm kar do” or “हाँ ऑर्डर कन्फर्म करो”. Say “no” or “नहीं” to dismiss. Unclear decisions never approve. Extra spending acknowledgements require the separate displayed challenges. Successful placement stops the session. Say “Stop” while listening or use Stop session at any time. If browser permission or playback fails, use Resume session after correcting the problem. Request a fresh spoken preview if needed. Long recordings and uncertain edits require draft review.


On HTTPS or localhost, select English (India) or Hinglish, open **Voice settings** and choose **Start recording**. Allow the microphone only if you want to use speech. Your browser may send audio to its speech service. Avoid private details. Stop speaking or press **Stop**, then review the draft. Check dish, quantity, negation, allergies and budget before sending. Edit mistakes or discard and record again. Choose **Send & listen** in the green Voice draft panel. With speech output off, choose **Send voice draft**. A Hindi recognizer may use Devanagari. Try English (India) for mixed speech if needed.

The reply can play aloud, including up to three choices. Use **Stop playback** or turn off **Read replies aloud** for privacy. If speech is blocked or unavailable, type in the same conversation. After a connection interruption, check the cart and use **Retry same message** instead of recording a second order. One-shot recordings do not approve checkout.

### Hinglish voice selection

For a menu, say “Mujhe dosa ka menu dikhao” or “मुझे डोसा का मेन्यू दिखाओ”. After Genie shows numbered options, “pehla wala add karo” adds the first displayed dish. Without an active list, Genie shows eligible options and waits for a new request. Review the new list before choosing. A retry of the original request only replays its response.

### Recognition and recovery

If the speech service fails, Genie leaves the cart and conversation alone. Try **Start recording** again, switch language, or type. Where Chrome offers **Download offline language**, choosing it downloads the selected language pack. Wait for the ready message, check **On-device recognition**, then start a new recording. Installation is optional and never triggers a command. Local recognition still needs connectivity to send a reviewed message to the ordering service.

Read the entire draft, especially quantities and words such as “not” or “mat”. Correct mistakes before sending. A low-confidence notice is a prompt to double-check the draft. To stop a reply, use **Stop playback** or disable **Read replies aloud**. See [voice testing and evidence](docs/VOICE_CHECKS.md) for repeatable checks and limitations.

## Organizer sample evaluation

Run `pnpm eval:official` after the private catalog setup above. Use a dedicated local TEST_DATABASE_URL with a distinct database name ending in _test. Leave TEST_CATALOG unset. This command migrates and seeds the disposable database, creates 40 separate accounts and stores timestamped reports under ignored .local/evaluations/. Keep the reports private.

The [runner](evaluation/official.spec.mjs) submits every original request with its supplied profile. It checks saved profile and default city, streamed tool events, official expectations, catalog restrictions, REST cart and PostgreSQL state. For tasks requiring a preview it chooses the first displayed option and requests a preview. It checks for a pending confirmation and any required extra high-value approval, then stops without granting consent. The independent SDK integration suite covers actual simulated placement and cancellation.

| Local measurement | First run | After fixes |
| --- | ---: | ---: |
| Samples passing the local rubric | 11/40 | 40/40 |
| Observed constraint violations | 0 | 0 |
| Required clarifications | 6/6 | 6/6 |
| Preview tasks including high value | 0/8 | 8/8 |
| Mean tool calls per task | 0.375 | 1.55 |
| Mean / median / P95 milliseconds | 39.5 / 27.5 / 98 | 47.875 / 40 / 105 |

Latency sums the local HTTP message turns per task, including server work and streaming. It excludes fixture creation, assertions and public network time. All eight final multi-turn journeys succeeded. The first run reached no follow-ups. The final run used 56 message turns and 62 tools. The judge samples repeat patterns. This score measures the supplied expectation fields under a local rubric, without a hidden judge or independent semantic ranking assessment.

Gemini is disabled in this private run. All 40 final tasks were locally interpreted with zero provider requests, zero tokens and estimated model cost of $0. No fallback was counted as inference. This does not measure provider availability or model accuracy. See [test evidence](docs/TEST_MATRIX.md).

### M5 judge contract rerun

The [public evaluation report](docs/EVALUATION.md) describes the latest repeat of the 40-sample run above. The baseline missed 7 previews, 1 high-value gate, 10 recommendation sets and 11 refusals or alternatives. Separating meal wording, dietary exclusions and group quantities from dish lookup resolved those failures. Follow-up filtering now preserves conversational context and the eight SDK tools advertise typed outputs. The rerun passed 40/40 with zero observed violations and 1.55 calls per task. Mean, median and P95 message latency were 68.25, 41.5 and 105 ms. Reproduce using `pnpm eval:official`. Independent SDK checks use `pnpm exec vitest run tests/integration/mcp.test.ts`. A separate opt-in live model probe completed 1/2 synthetic searches with one timeout. See the report for prerequisites and coverage limits.

Trusted main CI requires the TWIGGY_DATASET_URL Actions secret. The downloader checks HTTPS, size, expected members and pinned hashes before extraction. Keep the URL and archive private. See [evaluation evidence](docs/EVALUATION.md).
See [controlled Genie checks](docs/EVALUATION.md) for isolated conversations, optional live Gemini probes and separate task and interpretation metrics.
See [voice verification](docs/VOICE_CHECKS.md) for offline language availability, reviewed transcripts, repeatable synthetic audio and manual microphone checks.

### Chat and speech review

Choose Start Ordering or select an example and sign in. Examples open as editable drafts. Scroll up to read older results while Genie works, then use Jump to latest to resume following replies. Open Voice and choose the language before recording. Check the dish, quantity, restrictions and price limit before sending. If the browser hears sound without returning words, check the language or type the request. Checkout still requires separate typed approval.

### Delivery pricing and limits

The catalog specifies item prices and preparation times. It supplies no delivery tariff, tax or discount schedule. The simulation uses the same straight-line distance as ETA, rounded once to metres. Within the saved address city, the first 10 km are free. Each additional started km costs ₹5 with a ₹50 maximum per order. This keeps short trips free and bounds the distance surcharge. No other charges apply.

Discovery quotes cover the indicated quantity ordered alone. The cart charges delivery once for the whole basket. Check quote_status and payable_rupees before relying on a total. Without a usable address, the displayed item subtotal cannot authorize checkout. A preview lasts up to five minutes. Address, price, restrictions, availability and cart changes can invalidate it sooner.

The lowest active hard limit applies to the final INR total. Use the cart’s Change hard limit form to explicitly revise it. PATCH /api/session/budget accepts previous, next and the exact instruction SET LIMIT followed by the new amount or CLEAR LIMIT with null next. This invalidates approvals. The server still requires explicit order confirmation, separate acknowledgment above the usual budget and additional approval above ₹2,000.
