import { randomUUID } from "node:crypto";
import { Router } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import { authenticate } from "../middleware/auth.js";
import { config } from "../config/index.js";
import { Failure } from "../../../../packages/contracts/src/index.js";
import type { Actor } from "../../../../packages/commerce/src/context.js";
import { createToolServer } from "./tools.js";

const idleMs = 15 * 60_000;
type Session = {
  actor: Actor;
  transport: StreamableHTTPServerTransport;
  timer: NodeJS.Timeout;
};
const sessions = new Map<string, Session>();

async function createSession(actor: Actor) {
  if (sessions.size >= 500)
    throw new Failure(429, "RATE_LIMITED", "Too many active sessions.");
  const server = createToolServer(actor);
  const id = randomUUID();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => id,
    onsessioninitialized: () => {
      const timer = setTimeout(() => {
        sessions.delete(id);
        void server.close().catch(() => undefined);
      }, idleMs).unref();
      sessions.set(id, { actor, transport, timer });
    },
  });
  transport.onclose = () => {
    clearTimeout(sessions.get(id)?.timer);
    sessions.delete(id);
  };
  await server.connect(transport);
  return transport;
}

export const gateway = Router();
gateway.all("/", authenticate, async (req, res) => {
  const origin = req.get("origin");
  if (origin !== undefined && origin !== config.CORS_ORIGIN)
    throw new Failure(403, "FORBIDDEN", "Origin not permitted.");
  const actor: Actor = res.locals.actor;
  const id = req.get("mcp-session-id");
  if (!id) {
    if (req.method !== "POST" || !isInitializeRequest(req.body))
      throw new Failure(400, "VALIDATION_ERROR", "Initialize MCP first.");
    const transport = await createSession(actor);
    await transport.handleRequest(req, res, req.body);
    if (!transport.sessionId) await transport.close();
    return;
  }
  // The opaque MCP ID routes messages. It never authenticates a client.
  const session = sessions.get(id);
  if (
    !session ||
    session.actor.user_id !== actor.user_id ||
    session.actor.session_id !== actor.session_id
  )
    throw new Failure(404, "SESSION_NOT_FOUND", "Unknown MCP session.");
  session.timer.refresh();
  await session.transport.handleRequest(req, res, req.body);
});
