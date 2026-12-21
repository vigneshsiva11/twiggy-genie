import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { Failure } from "../../../../packages/contracts/src/index.js";
export const errors: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) return _next(err);
  let failure = new Failure(
    500,
    "INTERNAL_ERROR",
    "Unable to complete request.",
  );
  if (err instanceof Failure) failure = err;
  else if (
    err instanceof z.ZodError ||
    err instanceof URIError ||
    [400, 413, 415].includes(err.status)
  ) {
    const field = err instanceof z.ZodError ? err.issues[0]?.path[0] : null;
    failure = new Failure(
      [413, 415].includes(err.status) ? err.status : 400,
      field === "city"
        ? "UNSUPPORTED_CITY"
        : field === "quantity"
          ? "INVALID_QUANTITY"
          : "VALIDATION_ERROR",
      "Invalid request.",
    );
  }
  const { code, message, details, status } = failure;
  res.status(status).json({ error: { code, message, details } });
};
