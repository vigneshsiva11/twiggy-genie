# Deployment checklist · competition demo

Use a personal, non-commercial Vercel Hobby project, a single Render Free Node web service and a dedicated Neon Free PostgreSQL database (18 on the hosted service, 17 in CI). Check available quota and billing settings before provisioning. Do not enable paid upgrades or overages. For observed results see the [hosted verification record](TEST_MATRIX.md).

### Deployed configuration

The Vercel Hobby project twiggy-genie-web serves https://twiggy-genie-web-nine.vercel.app with VITE_API_ORIGIN set to https://twiggy-genie-api-o9nn.onrender.com. Use that exact Vercel origin for CORS_ORIGIN on the Render Free service twiggy-genie-api. The assigned frontend name has a suffix. The Render service uses the public Git repository on main. The Neon Free project twiggy-genie uses its production branch. The service was configured for gemini-3.5-flash-lite.

## 1. Database and catalog

Create a dedicated **twiggy-genie** project in [Neon](https://console.neon.tech/) near the Render region. Keep the direct, unpooled connection string with TLS in Render's DATABASE_URL secret. The startup migrator needs schema privileges and a session-level advisory lock. Use an isolated database role with no access to unrelated projects. Monitor storage and compute in [Neon pricing and limits](https://neon.com/pricing). The original files total less than 1 MB before import. Database indexes, accounts, sessions and chat history consume additional space.

From the trusted checkout with the three unchanged organizer JSON files, run `node scripts/catalog-bundle.mjs`. It writes a private, compressed, Base64-encoded file under .local. Encoding is reversible. Never put this file in Git, screenshots, logs, Vercel or a public bucket. Keep the original local files intact. Create a [Render Secret File](https://render.com/docs/configure-environment-variables) named twiggy-catalog.b64 with its exact contents. Render's combined secret file limit is 1 MB. No archive URL or CI secret is needed for this workflow.

## 2. Backend first

In [Render](https://dashboard.render.com/) connect the existing GitHub repository and create **twiggy-genie-api** from main. Select Free, Node 22, repository root, one instance and manual deployments. Use the following settings.

| Setting | Value or source |
|---|---|
| Build | `pnpm install --frozen-lockfile --prod=false && pnpm exec tsc` |
| Start | `node scripts/render-start.mjs` |
| Health check | /ready |
| NODE_ENV | production |
| PORT | Assigned by Render |
| DATABASE_URL | Neon direct TLS secret |
| JWT_SECRET | Independently generated high-entropy signing secret |
| JWT_ISSUER and JWT_AUDIENCE | Stable, distinct identifiers for this environment |
| CORS_ORIGIN | Exact planned production Vercel HTTPS origin without a trailing slash. Update after assignment if needed |
| GEMINI_API_KEY and GEMINI_MODEL | Existing authorized key and tested structured-output model, server only |
| ENFORCE_OPEN_HOURS | Optional additional IST hours check. is_open always applies |

On first boot the compiled migration runner takes a lock, migrates the database and loads the secret only when both catalog tables are empty. The importer checks hashes, shapes and relationships. Temporary files are removed after import. A partial catalog fails startup. On later boots a populated catalog is count-checked, not reseeded. After a successful first boot remove the secret file and verify restart before exposing the UI. Keep a private recovery copy for database replacement.

Verify the assigned Render HTTPS origin directly. GET /health and /ready must return 200. Anonymous GET /api/cart and /mcp must return 401. Check the deployed SHA, certificate and CORS preflight. Render [Free services](https://render.com/docs/free) can sleep after 15 idle minutes and take about a minute to wake up. A restart discards in-memory MCP sessions. Reinitialize with the bearer credential. Confirm incremental chat delivery through the real proxy. Do not assume that local streaming proves hosted behavior. Check trusted proxy boundaries and throttling before heavy traffic.

## 3. Frontend second

Sign into Vercel via `vercel login` or its dashboard. Import **twiggy-genie-web** from this repo using the root folder and [Hobby](https://vercel.com/pricing) only if eligible. Set VITE_API_ORIGIN to the assigned Render HTTPS origin, with no path or trailing slash. This is public build information. Never set database, model key or JWT credentials on Vercel. vercel.json builds with pnpm web:build and publishes only dist/web. Rebuild after any API origin change. The CSP permits Render subdomains for connections. Review it before using a custom API domain. Set the final Vercel production origin on Render and restart if it differs from the planned name. Preview origins are deliberately excluded.

## 4. Hosted acceptance

- Use a fresh test account and synthetic contact details. Verify registration, logout/login, profile, address, suggestions, edits, refresh, interrupted stream recovery, explicit typed approvals, placement, tracking and cancellation on desktop and mobile. Inspect timing of SSE progress before the terminal event. Confirm public access without a Vercel login.
- Use the README SDK example and the actual Render /mcp endpoint with an evaluation identity. Verify all eight names and invoke search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order and cancel_order. Require human review and challenge answers for checkout. Check ownership, response and timeline. Never auto-approve a public challenge.
- Record actual URLs, SHA, status codes, streaming behavior, catalog readiness, independent client results and gaps. No public success should be inferred from the local Playwright suite. Keep all credentials, identities and raw transcripts private.
