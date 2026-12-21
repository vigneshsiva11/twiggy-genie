import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID, randomInt } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { Failure } from "../../../../packages/contracts/src/index.js";
import {
  approveOrder,
  reviewOrder,
} from "../../../../packages/commerce/src/orders/checkout.js";
import type { Actor } from "../../../../packages/commerce/src/context.js";
import { config } from "../config/index.js";

// This human-facing channel is deliberately absent from the MCP tool registry.
export const approvals = Router();
const audience = config.JWT_AUDIENCE + "/human-approval";
const hours = config.ENFORCE_OPEN_HOURS;
const response = z.strictObject({
  challenge: z.string().max(2048),
  phrase: z.string().max(160),
});
const invalid = () =>
  new Failure(403, "INVALID_CHALLENGE", "Request a new approval challenge.");
approvals.use(
  "/confirmations",
  rateLimit({
    windowMs: 60000,
    limit: 90,
    message: { error: { code: "RATE_LIMITED", message: "Try again later." } },
  }),
);
approvals.post("/confirmations/:id/challenge", async (req, res) => {
  z.strictObject({}).parse(req.body ?? {});
  const actor: Actor = res.locals.actor;
  const id = z.uuid().parse(req.params.id);
  const summary = await reviewOrder(actor, id, hours);
  const step = summary.approvalsReceived;
  const instruction = summary.requiredApprovals[step];
  if (!instruction)
    throw new Failure(409, "ALREADY_APPROVED", "All steps completed.");
  const code = randomInt(100000, 1000000).toString();
  // Bind each response to its own approval step. A second challenge for the
  // same step cannot advance the counter twice, even during concurrent POSTs.
  const challenge = jwt.sign(
    { sid: actor.session_id, id, step, code },
    config.JWT_SECRET,
    {
      algorithm: "HS256",
      issuer: config.JWT_ISSUER,
      audience,
      subject: actor.user_id,
      jwtid: randomUUID(),
      expiresIn: 90,
    },
  );
  res.json({ summary, challenge, instruction: instruction + " " + code });
});
approvals.post("/confirmations/:id/approve", async (req, res) => {
  const actor: Actor = res.locals.actor;
  const id = z.uuid().parse(req.params.id);
  const { challenge, phrase } = response.parse(req.body);
  let proof;
  try {
    const claims = jwt.verify(challenge, config.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: config.JWT_ISSUER,
      audience,
      subject: actor.user_id,
    });
    proof = z
      .object({
        id: z.literal(id),
        sid: z.literal(actor.session_id),
        step: z.int().min(0).max(2),
        code: z.string().regex(/^\d{6}$/),
        exp: z.int(),
      })
      .parse(claims);
  } catch {
    throw invalid();
  }
  const suffix = " " + proof.code;
  if (!phrase.endsWith(suffix)) throw invalid();
  res.json(
    await approveOrder(
      actor,
      id,
      phrase.slice(0, -suffix.length),
      hours,
      proof.step,
    ),
  );
});
