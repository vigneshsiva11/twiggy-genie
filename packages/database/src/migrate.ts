import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./client.js";
try {
  await migrate(db, { migrationsFolder: "packages/database/src/migrations" });
} finally {
  await pool.end();
}
