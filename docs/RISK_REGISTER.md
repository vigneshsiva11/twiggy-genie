# Risk register · 21 December 2026

| Priority | Risk and status | Mitigation and gate |
|---|---|---|
| Critical | Unverified eight-tool contract · open | Obtain organizer schemas before freezing M2 tool names and payloads. Verify using a real client |
| Critical | Approval bypass or duplicate orders · open | Keep placement disabled until consent is server-verifiable, owner and version bound, expiring and consumed atomically. Test races, changed addresses and replay in M2 |
| High | Session constraints lost when tokens change · open | Define conversation binding and revalidate policy at preview and placement before M3 |
| High | Publication eligibility and remote ownership · blocked | Confirm unlock, authenticated rights and name availability, rescan history and obtain explicit approval |
| High | Hosting and deadline · open | Arrange TLS, secrets, least-privilege database access and public smoke tests by M4. Reserve M6 for recovery |
| High | Local throttling and evaluation account growth · open | Define trusted proxy handling, deployment-wide quotas and cleanup before public exposure |
| Medium | Native database verified, Compose untested · open | Exercise fresh Compose initialization in a Docker-enabled environment before release |
| Medium | Unsupported body silently bypassed DELETE version · resolved | HTTP 415 and unchanged-cart regression in security suite |
| Medium | Evaluation reproducibility · open | Record model version, fixtures, run conditions, usage, timings and failures for M5 |