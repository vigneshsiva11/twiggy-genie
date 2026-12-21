# Risk register · 21 December 2026

| Priority | Risk and status | Mitigation and gate |
|---|---|---|
| Critical | Judge interoperability · residual | All eight specified names passed SDK tests. Check any additional judge argument schemas before submission |
| Critical | Approval or duplicate orders · tested | M2 passes race, expiry, changed state and replay tests. Keep bearer and human channels inaccessible to Genie |
| High | Session constraints lost when tokens change · open | Define conversation binding and revalidate policy at preview and placement before M3 |
| High | Remote ownership · published | Unlock timing, authenticated account and name checked. Rescan history before each push |
| High | Hosting and deadline · open | Arrange TLS, secrets, least-privilege database access and public smoke tests by M4. Reserve M6 for recovery |
| High | Local throttling and evaluation account growth · open | Define trusted proxy handling, deployment-wide quotas and cleanup before public exposure |
| Medium | Native database verified, Compose untested · open | Exercise fresh Compose initialization in a Docker-enabled environment before release |
| Medium | Unsupported body silently bypassed DELETE version · resolved | HTTP 415 and unchanged-cart regression in security suite |
| Medium | Evaluation reproducibility · open | Record model version, fixtures, run conditions, usage, timings and failures for M5 |
## M2 residual risks

- High · A malicious bearer holder can automate challenge answers. Restrict the Genie host to trusted approval UI and keep tokens outside prompts. Consider independent identity verification before real payments.
- High · Process-local MCP sessions require sticky routing, an unbuffered streaming proxy and client reconnection after restart. Verify on the M4 host.
- Medium · Expired confirmations and evaluation rows need retention limits. Rate limits are per process.
- Medium · Order progress is reconciled on reads and cancellation. Use the lifecycle service for live status. No delivery worker is running.
