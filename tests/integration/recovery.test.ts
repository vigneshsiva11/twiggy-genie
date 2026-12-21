import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { it, expect } from "vitest";
import { fresh, call } from "../helpers.js";
import { pool } from "../../packages/database/src/client.js";
import { cart } from "../../packages/commerce/src/carts/index.js";
import {
  checkpointFor,
  reserve,
} from "../../apps/server/src/genie/conversations.js";
import { eventSchema } from "../../apps/server/src/genie/contracts.js";
import { z } from "zod";

async function setup() {
  const token = await fresh();
  const { conversationId: id } = (
    await call(token, "genie/conversations", "post", {})
  ).body;
  const actor = (
    await pool.query(
      "select user_id,session_id from genie_conversations where id=$1",
      [id],
    )
  ).rows[0];
  const path = "genie/conversations/" + id;
  const send = async (body: object) => {
    const stream = await call(token, path + "/messages", "post", body).expect(
      200,
    );
    return stream.text
      .split("\n")
      .filter((s) => s.startsWith("data: "))
      .map((s) => eventSchema.parse(JSON.parse(s.slice(6))));
  };
  const state = async () => (await call(token, path).expect(200)).body;
  const read = async () => (await call(token, "cart").expect(200)).body;
  return { actor, id, send, read, state };
}
function message(text: string) {
  return { messageId: randomUUID(), text, source: "typed" as const };
}
// Simulate the previous failure window in a real second process. Exit without
// closing its pool or calling finish(), immediately after a committed operation.
async function interrupt(actor: object, id: string, body: object) {
  const worker = `
 import {runTurn} from './apps/server/src/genie/service.ts'
 import {reserve,checkpointFor} from './apps/server/src/genie/conversations.ts'
 import {confirm} from './apps/server/src/genie/confirmation.ts'
 const {actor,id,body}=JSON.parse(process.argv[1])
 const signal=new AbortController().signal
 if(body.confirmationId){
   const {state}=await reserve(actor,id,body)
   const result=await confirm(actor,body,state,signal,checkpointFor(actor,id,body.messageId,state))
   if(result.data?.status==='PLACED') process.exit(73)
 }else{
   await runTurn(actor,id,body,signal,event=>{
     if(event.type==='tool_completed'&&event.data.name==='add_to_cart')process.exit(73)
   })
 }
 process.exit(1)`;
  await expect(
    promisify(execFile)(
      process.execPath,
      [
        "--import",
        "tsx",
        "--input-type=module",
        "-e",
        worker,
        JSON.stringify({ actor, id, body }),
      ],
      { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL } },
    ),
  ).rejects.toMatchObject({ code: 73 });
}
it("crash after MCP cart commit restores focus and replays the receipt without redispatch", async () => {
  const { actor, id, send, state, read } = await setup();
  const body = message("add D0001");
  await interrupt(actor, id, body);
  expect(await state()).toMatchObject({
    busy: false,
    state: { focus: "D0001" },
  });
  const replay = await send(body);
  expect(replay.at(-1)).toMatchObject({
    type: "message_completed",
    data: { version: 1, total_rupees: 343 },
  });
  expect((await read()).items[0].quantity).toBe(1);
  await send(message("make it two"));
  expect((await read()).version).toBe(2);
});
it("crash after placement survives concurrent receipt retries and repeated confirmation", async () => {
  const { actor, id, send, state } = await setup();
  await send(message("add D0001"));
  const preview = (await send(message("preview"))).at(-1)!;
  const { confirmationId } = z
    .object({ confirmationId: z.uuid() })
    .parse(preview.data);
  const body = { ...message("Yes, confirm."), confirmationId };
  await interrupt(actor, id, body);
  const orderId = (await state()).state.orderId;
  expect(orderId).toBeTruthy();
  const replies = await Promise.all([send(body), send(body)]);
  for (const reply of replies)
    expect(reply.at(-1)?.data).toMatchObject({ orderId, status: "PLACED" });
  expect((await send({ ...body, messageId: randomUUID() })).at(-1)?.type).toBe(
    "clarification_required",
  );
  expect((await send(message("track my order"))).at(-1)?.data).toMatchObject({
    orderId,
  });
  expect(
    (
      await pool.query("select id from orders where user_id=$1", [
        actor.user_id,
      ])
    ).rows,
  ).toEqual([{ id: orderId }]);
});
it("lost response after a committed write returns the same receipt on network retry", async () => {
  const { actor, id, send, read } = await setup();
  const body = message("add D0001");
  const { state } = await reserve(actor, id, body);
  await cart(
    actor,
    { action: "add", dishId: "D0001", quantity: 1 },
    false,
    checkpointFor(actor, id, body.messageId, state!),
  );
  const first = await send(body);
  expect(await send(body)).toEqual(first);
  expect((await read()).version).toBe(1);
});
it("uncommitted expired reservation becomes a terminal error and late writes roll back", async () => {
  const { actor, id, send, read } = await setup();
  const body = message("add D0001");
  const { state } = await reserve(actor, id, body);
  await pool.query(
    "update genie_conversations set updated_at=now()-interval '3 minutes' where id=$1",
    [id],
  );
  expect((await send(body)).at(-1)?.data).toMatchObject({
    code: "TURN_INTERRUPTED",
  });
  await expect(
    cart(
      actor,
      { action: "add", dishId: "D0001", quantity: 1 },
      false,
      checkpointFor(actor, id, body.messageId, state!),
    ),
  ).rejects.toMatchObject({ code: "MESSAGE_IN_PROGRESS" });
  expect((await read()).items).toEqual([]);
  expect((await send(body)).at(-1)?.type).toBe("error");
});
it("portion phrasing keeps the exact quantity", async () => {
  const { send, read } = await setup();
  await send(message("Please add two portions of D0001"));
  expect((await read()).items[0].quantity).toBe(2);
});
it.each(["crispy dosa", "garam biryani"])(
  "descriptive search %s matches the core food name",
  async (query) => {
    const { send } = await setup();
    const result = (await send(message("show " + query))).at(-1)!;
    expect(
      z.object({ choices: z.array(z.unknown()).min(1) }).safeParse(result.data)
        .success,
    ).toBe(true);
  },
);
