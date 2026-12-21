import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { eq } from "drizzle-orm";
import type { RequestHandler } from "express";
import { db } from "../../../../packages/database/src/client.js";
import { users } from "../../../../packages/database/src/schema/index.js";
import { Failure } from "../../../../packages/contracts/src/index.js";
import { config as c } from "../config/index.js";
const claims = { issuer: c.JWT_ISSUER, audience: c.JWT_AUDIENCE };
export const token = (subject: string) =>
  jwt.sign({}, c.JWT_SECRET, {
    ...claims,
    subject,
    jwtid: randomUUID(),
    algorithm: "HS256",
    expiresIn: "2h",
  });
export const denied = () =>
  new Failure(401, "UNAUTHENTICATED", "Valid credentials required.");
export const authenticate: RequestHandler = async (req, res, next) => {
  const bearer = /^Bearer ([^\s]+)$/i.exec(req.headers.authorization ?? "");
  if (!bearer) throw denied();
  let identity;
  try {
    identity = z.object({ sub: z.uuid(), jti: z.uuid(), exp: z.int() }).parse(
      jwt.verify(bearer[1], c.JWT_SECRET, {
        ...claims,
        algorithms: ["HS256"],
      }),
    );
  } catch {
    throw denied();
  }
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      account_type: users.account_type,
    })
    .from(users)
    .where(eq(users.id, identity.sub));
  if (!user) throw new Failure(401, "USER_NOT_FOUND", "Account unavailable.");
  res.locals.user = user;
  res.locals.actor = { user_id: user.id, session_id: identity.jti };
  next();
};
