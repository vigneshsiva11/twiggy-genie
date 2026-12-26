import express from "express";
import helmet from "helmet";
import cors from "cors";
import { sql } from "drizzle-orm";
import { db } from "../../../packages/database/src/client.js";
import { logging } from "../../../packages/observability/src/index.js";
import { config } from "./config/index.js";
import { routes } from "./routes/accounts.js";
import { commerce } from "./routes/commerce.js";
import { errors } from "./errors/index.js";
import { Failure } from "../../../packages/contracts/src/index.js";
import { z } from "zod";
import { genie } from "./routes/genie.js";
import { gateway } from "./mcp/index.js";
import { approvals } from "./routes/approvals.js";
export const app = express();
app.use(
  logging,
  helmet(),
  cors({
    origin: config.CORS_ORIGIN,
    exposedHeaders: ["Mcp-Session-Id", "Mcp-Protocol-Version"],
  }),
  (req, _res, next) => {
    // Reject ignored payloads before DELETE can interpret them as unconditional.
    const hasBody =
      Number(req.headers["content-length"]) > 0 ||
      req.headers["transfer-encoding"] !== undefined;
    if (hasBody && !req.is("application/json"))
      throw new Failure(415, "VALIDATION_ERROR", "Use application/json.");
    next();
  },
  express.json({ limit: "16kb" }),
);
app.use(express.static("dist/web", { redirect: false }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!/^\/api\/(restaurants|dishes)(\/|$)/.test(req.path))
    z.strictObject({}).parse(req.query);
  if (req.method === "GET") z.strictObject({}).parse(req.body ?? {});
  next();
});
app.get("/health", (_, res) => {
  const revision = process.env.RENDER_GIT_COMMIT;
  if (revision && /^[a-f0-9]{40}$/.test(revision))
    res.set("X-Twiggy-Revision", revision);
  res.json({ ok: true });
});
app.get("/ready", async (_, res) => {
  try {
    const result = await db.execute(
      sql`select (select count(*) from restaurants)=120 and (select count(*) from dishes)=3000 and to_regclass('public.users') is not null and to_regclass('public.genie_messages') is not null and exists (select 1 from information_schema.columns where table_schema='public' and table_name='order_confirmations' and column_name='approvals_received') as ok`,
    );
    if (result.rows[0].ok) {
      res.json({ ok: true });
      return;
    }
  } catch {
    /* dependency unavailable */
  }
  throw new Failure(503, "NOT_READY", "Database unavailable or unseeded.");
});
app.use("/mcp", gateway);
app.use("/api", routes, commerce, approvals, genie);
app.use(() => {
  throw new Failure(404, "NOT_FOUND", "Unknown endpoint.");
});
app.use(errors);
