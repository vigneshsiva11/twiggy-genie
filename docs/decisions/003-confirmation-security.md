# 003 Confirmation security

Implemented in M2. Form elicitation and a trusted terminal both advance the same ordered, durable approval counter. Each step requires an exact amount-specific phrase with a fresh code. The CLI path validates a separate signed challenge. Neither a tool argument nor a boolean can set approval state. Clients with no form capability get a pending preview.

Keep the approval channel and final placement outside Genie's model registry. A bearer holder controls that identity, so external hosts must be trusted to collect real human responses. The challenge is an explicit consent protocol, not independent identity verification.

Placement locks the user and confirmation. It verifies current price, saved address, profile, session, availability, fingerprint, cart version, required steps and expiry. A single transaction consumes the confirmation, creates the order and snapshots, replaces the cart and saves the idempotency receipt. See [walkthrough](../CODE_WALKTHROUGH.md) for the data flow.