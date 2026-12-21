import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../../packages/database/src/client.js";
import {
  conversations,
  messages,
} from "../../../../packages/database/src/schema/index.js";
import type { Actor } from "../../../../packages/commerce/src/context.js";
import { Failure } from "../../../../packages/contracts/src/index.js";
import {
  stateSchema,
  eventSchema,
  type State,
  type Event,
} from "./contracts.js";

export const messageSchema = z.strictObject({
  messageId: z.uuid(),
  text: z.string().trim().min(1).max(600),
  source: z.enum(["typed", "voice"]).default("typed"),
  confirmationId: z.uuid().optional(),
});
export type Message = z.infer<typeof messageSchema>;
function scope(actor: Actor, id: string) {
  return and(
    eq(conversations.id, id),
    eq(conversations.user_id, actor.user_id),
    eq(conversations.session_id, actor.session_id),
  );
}
export async function createConversation(actor: Actor) {
  const [created] = await db
    .insert(conversations)
    .values({ ...actor, state: { language: "en", candidates: [] } })
    .returning({ conversationId: conversations.id });
  return created;
}
export async function getConversation(actor: Actor, id: string) {
  const [record] = await db
    .select()
    .from(conversations)
    .where(scope(actor, id));
  if (!record) throw unavailable();
  return {
    conversationId: id,
    state: stateSchema.parse(record.state),
    busy: !!record.active_message,
  };
}
const unavailable = () =>
  new Failure(404, "CONVERSATION_NOT_FOUND", "Conversation unavailable.");
const busy = () =>
  new Failure(
    409,
    "MESSAGE_IN_PROGRESS",
    "A previous message is still processing. Refresh the cart before retrying.",
  );
// Reserve before dispatch, without holding a transaction open across network calls.
// A crashed turn is never redispatched automatically: it may have committed a mutation.
export async function reserve(actor: Actor, id: string, message: Message) {
  const digest = createHash("sha256")
    .update(JSON.stringify(message))
    .digest("hex");
  return db.transaction(async (tx) => {
    const [record] = await tx
      .select()
      .from(conversations)
      .where(scope(actor, id))
      .for("update");
    if (!record) throw unavailable();
    const [existing] = await tx
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversation_id, id),
          eq(messages.message_id, message.messageId),
        ),
      );
    if (existing) {
      if (existing.fingerprint !== digest)
        throw new Failure(409, "MESSAGE_CONFLICT", "Message ID already used.");
      if (!existing.events) throw busy();
      return { replay: eventSchema.array().parse(existing.events) };
    }
    if (
      record.active_message &&
      Date.now() - record.updated_at.getTime() < 120000
    )
      throw busy();
    const state = stateSchema.parse(record.state);
    if (record.active_message) delete state.pending;
    await tx.insert(messages).values({
      conversation_id: id,
      message_id: message.messageId,
      fingerprint: digest,
    });
    await tx
      .update(conversations)
      .set({
        active_message: message.messageId,
        updated_at: new Date(),
        state: { ...state, pending: undefined },
      })
      .where(scope(actor, id));
    return { state };
  });
}
export async function finish(
  actor: Actor,
  id: string,
  messageId: string,
  state: State,
  events: Event[],
  metrics: { duration_ms: number; tokens: number; tool_count: number },
) {
  await db.transaction(async (tx) => {
    const [saved] = await tx
      .update(conversations)
      .set({
        state: stateSchema.parse(state),
        active_message: null,
        updated_at: new Date(),
      })
      .where(and(scope(actor, id), eq(conversations.active_message, messageId)))
      .returning({ id: conversations.id });
    if (!saved) throw busy();
    await tx
      .update(messages)
      .set({ events, ...metrics })
      .where(
        and(
          eq(messages.conversation_id, id),
          eq(messages.message_id, messageId),
        ),
      );
  });
}
