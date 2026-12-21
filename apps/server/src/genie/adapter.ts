import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import { cart } from "../../../../packages/commerce/src/carts/index.js";
import type {
  Actor,
  Checkpoint,
} from "../../../../packages/commerce/src/context.js";
import { Failure } from "../../../../packages/contracts/src/index.js";
import { config } from "../config/index.js";
import { GENIE_TOOL_NAMES, createToolServer } from "../mcp/tools.js";

const allowed = new Set<string>(GENIE_TOOL_NAMES);
const edits = new Map([
  ["set_quantity", "set"],
  ["remove_item", "remove"],
  ["replace_item", "replace"],
]);
const toolFailure = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

// The linked transports reuse the real MCP contracts without sending a bearer
// token to a second HTTP listener. The client never advertises elicitation.
export async function connectTools(
  actor: Actor,
  signal: AbortSignal,
  checkpoint?: Checkpoint,
) {
  const client = new Client({ name: "genie", version: "1" });
  const server = createToolServer(actor, checkpoint);
  const [local, remote] = InMemoryTransport.createLinkedPair();
  const close = async () => {
    await Promise.allSettled([client.close(), server.close()]);
  };
  try {
    signal.throwIfAborted();
    await server.connect(remote);
    await client.connect(local, { signal, timeout: 5000 });
  } catch {
    await close();
    throw new Failure(
      503,
      "TOOL_UNAVAILABLE",
      "Could not connect to commerce.",
    );
  }
  async function call(
    name: string,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const action = edits.get(name);
    if (!action && !allowed.has(name))
      throw new Failure(403, "FORBIDDEN", "Tool unavailable to Genie.");
    const timeout = AbortSignal.timeout(10000);
    const stop = AbortSignal.any([signal, timeout]);
    try {
      stop.throwIfAborted();
      if (action) {
        // These versioned edits have no external MCP equivalent. Call the same
        // transactional cart service directly. Never replay an uncertain write.
        if (!Number.isInteger(args.version))
          throw new Failure(400, "VALIDATION_ERROR", "Cart version required.");
        const interrupted = new Promise<never>((_, reject) =>
          stop.addEventListener("abort", () => reject(stop.reason), {
            once: true,
          }),
        );
        return await Promise.race([
          cart(
            actor,
            { ...args, action },
            config.ENFORCE_OPEN_HOURS,
            checkpoint,
          ),
          interrupted,
        ]);
      }
      const result = await client.callTool(
        { name, arguments: args },
        undefined,
        { signal: stop, timeout: 11000 },
      );
      if (result.isError) {
        const { error } = toolFailure.parse(result.structuredContent);
        throw new Failure(422, error.code, error.message);
      }
      return z.record(z.string(), z.unknown()).parse(result.structuredContent);
    } catch (error) {
      if (signal.aborted)
        throw new Failure(499, "CANCELLED", "Message cancelled.");
      if (timeout.aborted)
        throw new Failure(
          504,
          "TOOL_TIMEOUT",
          "Check the current state before retrying.",
        );
      if (error instanceof Failure) throw error;
      if (error instanceof z.ZodError)
        throw new Failure(400, "VALIDATION_ERROR", "Invalid tool data.");
      throw new Failure(
        502,
        "TOOL_UNAVAILABLE",
        "Check the current state before retrying.",
      );
    }
  }
  return { call, close };
}
