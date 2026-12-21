# 003 Confirmation security

Design for Milestone 2. Only schema and domain interfaces exist today.

Preview must re-read authenticated state, reject empty or incompatible carts and bind a short-lived server-issued challenge to owner, address, cart ID, version, canonical fingerprint, current prices and total. Include address contents in the fingerprint. Obtain explicit human consent and independent evidence for default-budget and high-value acknowledgments.

External MCP placement must require a confirmation ID and idempotency key. Genie must have no placement capability. In one transaction serialize the owner, resolve any matching scoped retry, reject key reuse with changed input, lock the cart and unused confirmation, check expiry and ownership, recompute policy, availability, prices, fingerprint and required approvals. Consume once with a conditional update, insert snapshots and initial event, convert the cart, create a new one and persist the response reference atomically. Roll back on any mismatch. Never trust approval booleans from tool arguments.