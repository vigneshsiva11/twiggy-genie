import { gunzipSync } from "node:zlib";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Import compiled modules only. The runtime never serves the secret directory.
async function start() {
  const origin = new URL(process.env.CORS_ORIGIN);
  if (origin.protocol !== "https:" || origin.origin !== process.env.CORS_ORIGIN)
    throw Error();
  const dbUrl = new URL(process.env.DATABASE_URL);
  if (
    !["require", "verify-full"].includes(dbUrl.searchParams.get("sslmode")) &&
    !["localhost", "127.0.0.1"].includes(dbUrl.hostname)
  )
    throw Error();
  await import("../dist/apps/server/src/config/index.js");
  const { db, pool } = await import("../dist/packages/database/src/client.js");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const lock = await pool.connect();
  try {
    await lock.query("SELECT pg_advisory_lock(452081)");
    await migrate(db, { migrationsFolder: "packages/database/src/migrations" });
    const {
      rows: [counts],
    } = await lock.query(
      "select (select count(*)::int from restaurants) as r,(select count(*)::int from dishes) as d",
    );
    if (counts.r === 0 && counts.d === 0) {
      const encoded = readFileSync(
        process.env.CATALOG_BUNDLE_PATH || "/etc/secrets/twiggy-catalog.b64",
        "utf8",
      ).trim();
      const parts = JSON.parse(
        gunzipSync(Buffer.from(encoded, "base64"), {
          maxOutputLength: 2000000,
        }).toString(),
      );
      if (!Array.isArray(parts) || parts.length !== 3) throw Error();
      const temp = mkdtempSync(join(tmpdir(), "twiggy-"));
      try {
        for (const [index, name] of [
          "restaurants",
          "dishes",
          "intents",
        ].entries())
          writeFileSync(
            join(temp, name + ".json"),
            Buffer.from(parts[index], "base64"),
            { mode: 0o600 },
          );
        const { seed } =
          await import("../dist/packages/database/src/seeds/load.js");
        await seed(temp);
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    } else if (counts.r !== 120 || counts.d !== 3000) throw Error();
  } finally {
    lock.release(true);
  }
  await import("../dist/apps/server/src/index.js");
}
start().catch(() => {
  console.error(
    "Startup failed. Check runtime settings, direct PostgreSQL access, migrations and private catalog integrity.",
  );
  process.exit(1);
});
