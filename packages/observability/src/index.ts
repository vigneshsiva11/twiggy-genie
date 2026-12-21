import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
export const logging: RequestHandler = (req, res, next) => {
  const requestId = randomUUID(),
    start = Date.now();
  res.setHeader("X-Request-Id", requestId);
  res.on("finish", () =>
    console.info(
      JSON.stringify({
        requestId,
        method: req.method,
        status: res.statusCode,
        durationMs: Date.now() - start,
      }),
    ),
  );
  next();
};
