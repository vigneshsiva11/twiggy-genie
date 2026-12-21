# Twiggy Genie web

From the repository root run pnpm dev and pnpm web:dev in separate terminals. Vite proxies /api to the local Express server on port 3000. For a same-origin production build run pnpm build then pnpm start. Configure only the public VITE_API_ORIGIN for split hosting. See [deployment](../../docs/DEPLOYMENT.md).

Use pnpm test:web for stream decoding and error handling tests. Run pnpm test:e2e after building with a disposable loopback TEST_DATABASE_URL ending in _synthetic_test and a separate DATABASE_URL. Playwright starts its own loopback server and seeds synthetic fixtures. Set BROWSER_CHANNEL to chrome for installed Chrome or install Playwright Chromium with pnpm exec playwright install chromium.
