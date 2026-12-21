import "dotenv/config";
import { randomBytes } from "node:crypto";
import { migrate } from "drizzle-orm/node-postgres/migrator";
const url = new URL(process.env.TEST_DATABASE_URL ?? "");
if (
  !url.pathname.endsWith("_synthetic_test") ||
  url.pathname === new URL(process.env.DATABASE_URL!).pathname ||
  !["localhost", "127.0.0.1"].includes(url.hostname)
)
  throw Error("Local disposable *_synthetic_test database required");
process.env.DATABASE_URL = url.href;
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.CORS_ORIGIN = "http://127.0.0.1:3188";
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_MODEL;
const { db, pool } = await import("../../packages/database/src/client.js");
if (
  (await pool.query("select current_database() as name")).rows[0].name !==
  url.pathname.slice(1)
)
  throw Error("Database mismatch");
await migrate(db, { migrationsFolder: "packages/database/src/migrations" });
const { seedSynthetic } = await import("../synthetic.js");
await seedSynthetic();
const { app } = await import("../../apps/server/src/app.js");
app.listen(3188, "127.0.0.1");
