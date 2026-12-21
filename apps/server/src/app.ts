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
export const app = express();
app.use(
  logging,
  helmet(),
  cors({ origin: config.CORS_ORIGIN }),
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
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!/^\/api\/(restaurants|dishes)(\/|$)/.test(req.path))
    z.strictObject({}).parse(req.query);
  if (req.method === "GET") z.strictObject({}).parse(req.body ?? {});
  next();
});
app.get("/health", (_, res) => res.json({ ok: true }));
app.get("/ready", async (_, res) => {
  try {
    const result = await db.execute(
      sql`select (select count(*) from restaurants)=120 and (select count(*) from dishes)=3000 and to_regclass('public.users') is not null as ok`,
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
app.use("/api", routes, commerce);
app.use(() => {
  throw new Failure(404, "NOT_FOUND", "Unknown endpoint.");
});
app.use(errors);
