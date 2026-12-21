import { eq } from "drizzle-orm";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { expect, it } from "vitest";
import { call, fresh } from "../helpers.js";
import { db } from "../../packages/database/src/client.js";
import { events, orders } from "../../packages/database/src/schema/index.js";
import {
  trackOrder,
  cancelOrder,
} from "../../packages/commerce/src/orders/lifecycle.js";

async function fixture(seconds: number) {
  const me = await call(await fresh(), "auth/me").expect(200);
  const actor = { user_id: me.body.id as string, session_id: randomUUID() };
  const created_at = new Date(Date.now() - seconds * 1000);
  const [order] = await db
    .insert(orders)
    .values({
      user_id: actor.user_id,
      restaurant_id: "R001",
      delivery_address_snapshot: { city: "Bengaluru" },
      subtotal_rupees: 343,
      total_rupees: 343,
      status: "PLACED",
      created_at,
    })
    .returning();
  await db
    .insert(events)
    .values({
      order_id: order.id,
      new_status: "PLACED",
      occurred_at: created_at,
    });
  return { actor, id: order.id, created_at };
}

it("a fresh Node process reconstructs missed transitions and the parent reads the same timeline", async () => {
  const { actor, id, created_at } = await fixture(350);
  const script = `
    import {trackOrder} from "./packages/commerce/src/orders/lifecycle.ts";
    import {pool} from "./packages/database/src/client.ts";
    try {
      const order=await trackOrder(JSON.parse(process.argv[1]), process.argv[2]);
      console.log(order.status,order.events.length);
    } finally {await pool.end()}
  `;
  const { stdout } = await promisify(execFile)(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      script,
      JSON.stringify(actor),
      id,
    ],
    { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL } },
  );
  expect(stdout).toContain("DELIVERED 5");
  const tracked = await trackOrder(actor, id);
  expect(tracked.events.map((event) => event.new_status)).toEqual([
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ]);
  expect(
    tracked.events.map(
      (event) => event.occurred_at.getTime() - created_at.getTime(),
    ),
  ).toEqual([0, 30000, 90000, 180000, 300000]);
  await expect(cancelOrder(actor, id)).rejects.toMatchObject({
    code: "ORDER_NOT_CANCELLABLE",
  });
});
it("concurrent cancellations append a single terminal event", async () => {
  const { actor, id } = await fixture(45);
  const results = await Promise.all([
    cancelOrder(actor, id),
    cancelOrder(actor, id),
    trackOrder(actor, id),
  ]);
  expect(results.slice(0, 2).map((r) => r.status)).toEqual([
    "CANCELLED",
    "CANCELLED",
  ]);
  expect(
    (await trackOrder(actor, id)).events.map((event) => event.new_status),
  ).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
});
it("late cancellation commits overdue progress before rejection", async () => {
  const { actor, id } = await fixture(120);
  await expect(cancelOrder(actor, id)).rejects.toMatchObject({
    code: "ORDER_NOT_CANCELLABLE",
  });
  const stored = await db.select().from(orders).where(eq(orders.id, id));
  expect(stored[0].status).toBe("PREPARING");
});
it("foreign order IDs cannot be tracked or cancelled", async () => {
  const { id, actor } = await fixture(0);
  const other = (await fixture(0)).actor;
  await expect(trackOrder(other, id)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(cancelOrder(other, id)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  expect((await trackOrder(actor, id)).status).toBe("PLACED");
});
