import "dotenv/config";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
if (!process.env.DATABASE_URL) throw Error("Missing DATABASE_URL");
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
});
// pg removes disconnected idle clients before emitting this event.
// Allow a later checkout to reconnect. Never replay an interrupted transaction.
pool.on("error", () => {
  console.warn(JSON.stringify({ event: "database_idle_disconnect" }));
});
export const db = drizzle(pool);
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
