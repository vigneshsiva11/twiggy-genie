# Twiggy Genie

**What if ordering food were as simple as describing what you want?**

[Watch the 3-minute walkthrough](https://raw.githubusercontent.com/vigneshsiva11/twiggy-genie/main/docs/demo/twiggy-genie.mp4) · [Try the live demo](https://twiggy-genie-web-nine.vercel.app/) · [GitHub](https://github.com/vigneshsiva11/twiggy-genie) · [Evaluation evidence](docs/EVALUATION.md) · [Developer guide](docs/DEVELOPER_GUIDE.md)

A customer has 45 minutes before a meeting. They want something spicy, change their mind halfway through the sentence, and have ₹550 to spend **including delivery**. They want to see options before making a decision. Which parts should a food ordering app remember when they say “the first one”?

Twiggy Genie is our India AI Open Round 2 answer. It turns English, Hinglish and Hindi requests into searches against a real catalog. The user can compare dishes, edit a cart and approve a simulated order without restating every constraint.

## One lunch, from conversation to checkout

> Mujhe kuch spicy North Indian khana chahiye, shayad paneer curry ya paratha. Actually, medium spicy chalega. Delivery 45 minutes ke andar chahiye. Maximum 550 rupees including delivery. Pehle options batao, phir main decide karunga.

This is a condensed version of a monitored request. Here is what survived the trip from speech to search.

| What the customer meant | What Genie did |
| --- | --- |
| Paneer curry **or** paratha | Searched for each dish separately and merged the results |
| North Indian, actually medium spicy | Used cuisine and the corrected spice level for ranking |
| Within 45 minutes, ₹550 delivered | Checked ETA and quoted totals against the ceilings |
| Show options first | Left the cart untouched |

A hosted replay returned ten options. One was **Aloo Paratha at ₹272 delivered for one, estimated at 27 minutes**. That quote applied to the test address and that search. The catalog and address determine what the next customer sees.

“Pehla wala add karo” selects the first displayed dish. “Do plate kar do” changes its quantity. The cart recalculates the subtotal, one delivery fee for the basket and the final payable amount. **Preview order** reads back the items, quantities, fee, total and saved address in continuous voice mode. Only an explicit approval of the current preview can place the simulation. The customer can then track it or cancel before preparation begins.

## Behind the magic

A short command like “show my cart” has a clear meaning. Genie can handle it locally. For complex requests, it extracts evidence for dishes, exclusions, prices, timing and intent, and can ask Gemini for a structured interpretation. The server checks model suggestions against that evidence. A hypothetical future change does not edit the cart.

This distinction mattered in testing. Chrome heard “including delivery” as “इंक्लूडिंग डिलीवरी”. The original server asked whether delivery was included. The shared vocabulary now normalizes those words before validating the budget. If recognition loses a dish, Genie cannot assume what the missing words were. It can offer a supported draft for review or ask for clarification.

## MCP as the bridge

Genie calls authenticated Model Context Protocol tools to find dishes and update the cart. The same commerce services serve the web API and external MCP clients. A restaurant name, price or receipt must come from those services. A language model cannot issue a database query or approve its own purchase.

~~~mermaid
flowchart TD
    UI[React client] --> Input[Voice transcript or typed message]
    Input --> Genie[Genie conversation and session]
    Genie --> Parse[Local interpretation and optional Gemini]
    Parse --> Check[Reconcile fields and policy]
    Check --> MCP[Authenticated MCP tools]
    MCP --> Commerce[Commerce services and policy checks]
    Genie -->|Bound preview and human approval| Trust[Trusted confirmation handler]
    Trust --> Commerce
    Commerce --> PG[(PostgreSQL)]
    Commerce -->|Catalog, quote or receipt| Stream[Genie event stream]
    Stream --> UI
~~~

React and TypeScript run on Vercel. Node.js and Express on Render host Genie and the MCP SDK endpoint. Neon PostgreSQL stores the catalog, conversation state, carts and orders. [Architecture](ARCHITECTURE.md) · [Code walkthrough](docs/CODE_WALKTHROUGH.md)

## Safety is not optional

- **Identity and food restrictions.** Verified credentials determine the owner. Saved dietary limits and declared allergens remain in force. An unresolved allergy blocks ordering until clarified. The cart holds items from one open restaurant.
- **Money.** The lowest active hard ceiling applies to the delivered total. Changing it requires an explicit action. Exceeding a usual profile budget requires acknowledgment. Orders above ₹2,000 require separate high-value approval.
- **Consent.** A preview is user-bound, tied to the cart version and valid for at most five minutes. The server rechecks price, address, availability and restrictions inside placement. Changed details can invalidate approval earlier.
- **Recovery.** Reuse the original message ID for an identical retry and the original placement idempotency key for a purchase retry. After a disconnect, inspect the cart before attempting another increment.

## Continuous voice

Choose a language in Chat and select **Start continuous voice**. For longer speech, enable **Long request** in Voice settings. After speaking, leave about six seconds of silence for a supported search. Let the readback finish before responding. Pressing Pause interrupts it. Listen to the draft. Say “Search karo” if accurate or discard it if a number, allergy or negation changed. The microphone closes during playback and can restart when speech ends in an active session. Pause or Stop at any time. Successful placement ends listening.

A pending checkout follows a separate approval path. Unclear speech, a stale preview or missing extra approval cannot authorize placement. Typed approval is available. Use headphones in a private space because the preview includes the address. Browser speech services may process audio online.

## What we measured

Application release [1792f45](https://github.com/vigneshsiva11/twiggy-genie/commit/1792f4531ce4f21dfe77dd008085ec0d435ff1e0) · [Verification after CI key masking](https://github.com/vigneshsiva11/twiggy-genie/actions/runs/52132221008). The multilingual, Gemini and human speech rows describe earlier, separate checks.

| Evidence | Observed result | Scope |
| --- | --- | --- |
| Application tests | 456 passed | 137 unit, 242 integration, 63 security, 14 frontend |
| Organizer samples | 40/40, zero observed violations | Local rubric with external inference disabled. Preview tasks stop before consent. |
| Multilingual discovery | 110 submissions across 54 cases | 86 menus, 18 independently checked empty results, 6 allergy clarifications. Typed and voice-source replays use PostgreSQL and MCP. |
| Live Gemini | Two aligned searches in two probes | Local authenticated execution with the live provider. Too small to estimate general accuracy. |
| Browser automation | 49 passed | Includes simulated speech, rejection, relistening and trusted checkout |
| Human microphone | One uninterrupted simulated checkout on [frontend e6a221c](https://github.com/vigneshsiva11/twiggy-genie/commit/e6a221c419afeb8103b14ba000467ee025b7446c) with backend 3eaabd7 | One Start, seven automatic restarts, one serving, ₹231 payable, one bound spoken approval and one receipt. No further clicks or typing. |

The first “confirm” in that run scored 0.635, below the 0.75 confidence threshold. Genie asked again. Only the second, at 0.908, reached trusted checkout. This is evidence for one Chrome session, not a microphone accuracy estimate.

[Verification matrix](docs/TEST_MATRIX.md) · [Voice checks](docs/VOICE_CHECKS.md) · [Organizer evaluation method](evaluation/official.spec.mjs)

## What works today

| Status | Customer experience |
| --- | --- |
| Working | Chat and Explore share dietary rules, basket pricing, preview, explicit approval, tracking and cancellation. All eight MCP tools are available. |
| Limited | Chrome voice depends on speech services, confidence and language. English microphone reliability remains unverified. Free hosting can take time to wake. |
| Pending | A real courier tariff, dispatch and payment integration are outside this simulation. |

## Try the demo

The [captioned recording](docs/demo/twiggy-genie.mp4) follows a fresh evaluation account through a typed Hinglish search, Explore, one serving → two → one, a ₹341 preview, scripted approval, tracking and cancellation. The synthetic account excludes peanuts. The film uses a slower playback speed for readability. No microphone or live Gemini claim is inferred from this recording.

Open [Twiggy Genie](https://twiggy-genie-web-nine.vercel.app/), register with synthetic details and set a default delivery address and preferences in Profile. Try the request above in Chat or browse Explore. **All orders are simulated.** No payment or dispatch occurs. After inactivity the free backend may need time to wake. Check [health](https://twiggy-genie-api-o9nn.onrender.com/health) and [catalog readiness](https://twiggy-genie-api-o9nn.onrender.com/ready).

## Developer quick start

Use Node.js 22, pnpm 10.15, tar and Docker Compose v2 or PostgreSQL 17. Place the authorized organizer ZIP in the repository root. Keep it private and extract only into a fresh directory.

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

Run `pnpm web:dev` in a second terminal. For a production-style local run, stop development servers and use `pnpm build` followed by `pnpm start`.

Setup reads [the environment template](.env.example), generates local secrets, creates a private `.env` and refuses to overwrite one. Check `DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_PASSWORD`, `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `PORT`, `NODE_ENV`, `CORS_ORIGIN` and `ENFORCE_OPEN_HOURS`. Optional server inference uses `GEMINI_API_KEY` and `GEMINI_MODEL`. Only the public `VITE_API_ORIGIN` belongs in the split frontend build.

~~~sh
pnpm typecheck
pnpm lint
pnpm build
pnpm test
pnpm eval:official
pnpm exec vitest run evaluation/long-discovery.test.mjs
~~~

Use a separate disposable PostgreSQL database ending in `_test`. For `pnpm test:e2e` use a separate loopback database ending in `_synthetic_test` and follow the [browser setup](apps/web/README.md). See the [developer reference](docs/DEVELOPER_GUIDE.md) for native PostgreSQL, REST examples, streaming, approvals and retry behavior, and the [deployment guide](docs/DEPLOYMENT.md) for hosting.

## MCP integration

For an isolated two-hour test identity, run this in PowerShell. It stores the bearer in memory without printing it. Use a fresh identity for each independent scenario. Never publish the result.

~~~powershell
$api = 'https://twiggy-genie-api-o9nn.onrender.com/api'
$body = @{ city='Bengaluru'; diet='veg'; allergens=@('peanut'); budget=950 } | ConvertTo-Json
$token = (Invoke-RestMethod "$api/eval/token" -Method Post -ContentType application/json -Body $body).token
$headers = @{ Authorization = "Bearer $token" }
Invoke-RestMethod "$api/cart" -Headers $headers
~~~

[Input and output schemas captured from production](docs/demo/mcp-tools.json) · [REST methods and paths](docs/DEVELOPER_GUIDE.md#rest-contract)

Connect a Streamable HTTP client to [the hosted MCP endpoint](https://twiggy-genie-api-o9nn.onrender.com/mcp). Obtain a test token from `POST /api/eval/token` with `city`, `diet`, `allergens` and `budget`. Send `Authorization: Bearer <token>` on every request and preserve the SDK session ID. Keep the token out of chat, logs and source control.

| Step | Tools |
| --- | --- |
| Discover | `search_restaurants`, `get_menu` |
| Build a basket | `add_to_cart`, `view_cart` |
| Review and authorize | `preview_order`, `place_order` |
| Follow up | `track_order`, `cancel_order` |

Start with a read-only SDK call using an authenticated client.

~~~js
const result = await client.callTool({
  name: "search_restaurants",
  arguments: { city: "Bengaluru", diet: "veg", allergens: ["peanut"], maxEta: 40 }
})
~~~

Inspect `result.isError` and `result.structuredContent`. External clients must obtain human approval through server elicitation or the trusted fallback before placement. [SDK setup, all eight argument examples and approval flow](docs/DEVELOPER_GUIDE.md#mcp-client-guide)

## AI usage log

| Where | Contribution | Review and limits |
| --- | --- | --- |
| Development | OpenAI Codex assisted with implementation, troubleshooting, test design, browser checks, documentation and demo editing. | The developer set requirements, tested real microphone journeys, reported failures and approved milestone changes. Automated tests checked regressions and authorization. |
| During a conversation | Deterministic logic handles clear commands. Gemini can propose structured interpretations when needed. | The server validates constraints and can request clarification. Only trusted code can place an order. Provider availability varies. |
| Speech | Browser services transcribe requests and speak replies. | Recognition may run online. Users can correct drafts. Scripted browser tests cannot establish human recognition accuracy. |

## Limits and next steps

Speech recognition varies by device, language and browser. A correct typed test cannot establish that the microphone preserved every word. Additional human sessions should cover corrections, interruptions and complete checkout. The catalog has no organizer tariff. The simulation charges ₹0 for the first 10 km, then ₹5 per started kilometre up to ₹50 per order. No real courier quote is implied.

The lunch request began with a change of mind. The useful part of the conversation is that the customer can change the spice preference, keep the deadline and still decide whether to buy. The final decision stays with them.
