import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { authenticate } from "../middleware/auth.js";
import * as a from "../controllers/accounts.js";
export const routes = Router();
const limit = (limit: number) =>
  rateLimit({
    windowMs: 60000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMITED", message: "Try again later." } },
  });
const auth = limit(20);
routes.post("/auth/register", auth, async (req, res) => {
  res.status(201).json(await a.register(req.body));
});
routes.post("/auth/login", auth, async (req, res) => {
  res.json(await a.login(req.body));
});
routes.post("/eval/token", limit(180), async (req, res) => {
  res.json(await a.evaluation(req.body));
});
routes.use(authenticate);
routes.get("/auth/me", (_, res) => res.json(res.locals.user));
routes.get("/profile", async (_, res) => {
  res.json(await a.profile(res.locals.user.id));
});
routes.patch("/profile", async (req, res) => {
  res.json(await a.profile(res.locals.user.id, req.body ?? {}));
});
routes.get("/addresses", async (_, res) => {
  res.json(await a.list(res.locals.user.id));
});
routes.post("/addresses", async (req, res) => {
  res.status(201).json(await a.address(res.locals.user.id, "create", req.body));
});
routes.patch("/addresses/:id", async (req, res) => {
  res.json(
    await a.address(res.locals.user.id, "update", req.body, req.params.id),
  );
});
routes.delete("/addresses/:id", async (req, res) => {
  res.json(
    await a.address(res.locals.user.id, "delete", req.body, req.params.id),
  );
});
