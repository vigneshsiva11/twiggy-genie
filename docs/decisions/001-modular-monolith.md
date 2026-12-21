# 001 Modular monolith

Accepted for Milestone 1. A single deployment keeps cart, profile and restriction changes within one PostgreSQL consistency boundary. Workspace packages separate transport, contracts, storage, policy, commerce and logging. Catalog filtering in memory is acceptable at 3,000 dishes. Revisit SQL filtering and indexes if the catalog grows.