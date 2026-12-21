import { Router } from "express";
import { z } from "zod";
import { rateLimit } from "express-rate-limit";
import {
  createConversation,
  getConversation,
  messageSchema,
} from "../genie/conversations.js";
import { runTurn } from "../genie/service.js";

export const genie = Router();
const path = "/genie/conversations";
genie.use(
  path,
  rateLimit({
    windowMs: 60000,
    limit: 120,
    keyGenerator: (_, res) => res.locals.user.id,
    message: { error: { code: "RATE_LIMITED", message: "Try again later." } },
  }),
);
genie.post(path, async (req, res) => {
  z.strictObject({}).parse(req.body ?? {});
  res.status(201).json(await createConversation(res.locals.actor));
});
genie.get(path + "/:id", async (req, res) => {
  res.json(
    await getConversation(res.locals.actor, z.uuid().parse(req.params.id)),
  );
});
genie.post(path + "/:id/messages", async (req, res) => {
  const message = messageSchema.parse(req.body);
  const id = z.uuid().parse(req.params.id);
  const stop = new AbortController();
  res.once("close", () => {
    if (!res.writableEnded) stop.abort();
  });
  res.set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "X-Accel-Buffering": "no",
  });
  try {
    await runTurn(res.locals.actor, id, message, stop.signal, (event) => {
      if (!res.destroyed)
        res.write(
          "event: " + event.type + "\ndata: " + JSON.stringify(event) + "\n\n",
        );
    });
  } catch (error) {
    if (!res.headersSent) {
      res.removeHeader("Content-Type");
      throw error;
    }
    if (!res.destroyed)
      res.write(
        'event: error\ndata: {"type":"error","text":"Refresh state before retrying.","data":{"code":"STATE_UNAVAILABLE"}}\n\n',
      );
  }
  res.end();
});
