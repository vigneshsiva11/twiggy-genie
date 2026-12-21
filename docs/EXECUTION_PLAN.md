# Execution plan

Targets are in December 2026, IST. The fixed deadline is **27 December at 11:59 PM IST**. Each row depends on verification and a local commit of the preceding milestone. Advance early when authorized. This run stops after M2 verification.

| Milestone | Target | Dependencies and deliverables | Acceptance evidence |
|---|---|---|---|
| 1 Foundation | Verified 21 Dec | Node 22, PostgreSQL, immutable catalog, auth, policies, search, cart, order interfaces | Clean build and full suite, correct counts, working live evaluation tokens and isolation |
| 2 MCP and ordering | Verified 21 Dec (target 22 Dec) | Eight specified tool names and documented local argument contracts, authenticated Streamable HTTP /mcp, typed inputs, preview, confirmations, approval, placement, simulator, tracking and cancellation | Real client exercises all eight tools, rejects bad tokens, ownership violations, stale, expired and replayed proofs. Concurrent retries produce one order. Test elicitation and fallback |
| 3 Genie | 23 Dec | Gemini credentials, shared tools, conversation state, clarification, edits, persisted restrictions, preview and trusted approval handler | Multi-turn tests preserve constraints and resist injection. Model cannot invoke placement |
| 4 UI and deployment | 24 Dec | Hosting, TLS and secrets, auth and profile UI, streaming chat, tool trace, cart, approval and tracking | Desktop and mobile browser journeys, reload persistence, error handling and remote HTTP/MCP checks |
| 5 Evaluations | 25 Dec | Running agent and deterministic fixtures, all 40 intents and adversarial cases | Reproducible run with constraint violations, success, mean tool calls, latency and measured cost |
| 6 Hardening | 26 Dec | Evaluation findings, interoperability, deployment recovery, performance, security and docs | Retest defects and verify mandatory gates before considering Hinglish or voice |
| 7 Submission readiness | 27 Dec | Approved public repository, live frontend and MCP, docs and results | Fresh-token end-to-end order walkthrough and independent reproduction. User submits form |

At every gate run typecheck, lint, build and all suites. Record evidence and unresolved risks in the companion documents.
After every successfully verified milestone, create a descriptive Git commit and push it to GitHub. Never push failing code, credentials, or incomplete work presented as complete.
