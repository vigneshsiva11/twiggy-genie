import { afterAll, afterEach, beforeAll, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ElicitRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { app } from "../../apps/server/src/app.js";
import { pool } from "../../packages/database/src/client.js";
import { api, call, add, fresh } from "../helpers.js";
import { z } from "zod";
const listener = app.listen(0, "127.0.0.1");
let url: URL;
beforeAll(() => {
  url = new URL(
    "http://127.0.0.1:" + (listener.address() as AddressInfo).port + "/mcp",
  );
});
afterAll(() => {
  listener.close();
  listener.closeAllConnections();
});
const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((close) => close()));
});
async function connect(
  token: string,
  answer?: (message: string) => string | null,
) {
  const client = new Client(
    { name: "twiggy-tests", version: "1" },
    { capabilities: answer ? { elicitation: { form: {} } } : {} },
  );
  if (answer)
    client.setRequestHandler(ElicitRequestSchema, async ({ params }) => {
      const phrase = answer(params.message);
      return phrase === null
        ? { action: "decline" as const }
        : { action: "accept" as const, content: { phrase } };
    });
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: "Bearer " + token } },
  });
  await client.connect(transport);
  cleanup.push(async () => {
    try {
      await transport.terminateSession();
    } finally {
      await client.close();
    }
  });
  async function invoke(
    name: string,
    args: Record<string, unknown> = {},
    error?: string,
  ) {
    const r = await client.callTool({ name, arguments: args }, undefined, {
      timeout: 8000,
    });
    const value = z.record(z.string(), z.unknown()).parse(r.structuredContent);
    if (error)
      expect(r).toMatchObject({
        isError: true,
        structuredContent: { error: { code: error } },
      });
    else expect(r.isError, JSON.stringify(value.error)).toBeFalsy();
    return value;
  }
  return { client, invoke, transport };
}
const names = [
  "search_restaurants",
  "get_menu",
  "add_to_cart",
  "view_cart",
  "preview_order",
  "place_order",
  "track_order",
  "cancel_order",
];
const safeDish = { dishId: "D0001", quantity: 1 };
const echo = (m: string) => m.split("To approve, type exactly: ").at(-1)!;
it("real SDK lists and exercises all eight tools with streamed form elicitation", async () => {
  const prompts: string[] = [];
  const { client, invoke } = await connect(await fresh(), (message) => {
    prompts.push(echo(message));
    return echo(message);
  });
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([...names].sort());
  expect(tools.every((t) => t.inputSchema.type === "object")).toBe(true);
  for (const t of tools) {
    expect(t.description?.trim().length).toBeGreaterThan(10);
    expect(t.outputSchema?.type).toBe("object");
    expect(t.outputSchema?.required).toBeTruthy();
    expect(t.outputSchema?.anyOf).toEqual([
      expect.objectContaining({
        required: expect.arrayContaining([expect.any(String)]),
      }),
      expect.objectContaining({
        required: ["error"],
        additionalProperties: false,
      }),
    ]);
  }
  const results = await invoke("search_restaurants", {
    city: "Bengaluru",
    maxPrice: 400,
    allergens: ["peanuts"],
  });
  expect(results.total).toBeGreaterThan(0);
  expect(JSON.stringify(results)).not.toContain("description");
  expect(
    (await invoke("get_menu", { restaurantId: "R001" })).total,
  ).toBeGreaterThan(0);
  await invoke("add_to_cart", { ...safeDish, quantity: 6 });
  expect((await invoke("view_cart")).total_rupees).toBe(2058);
  const preview = await invoke("preview_order");
  expect(prompts).toHaveLength(3);
  expect(prompts[2]).toMatch(/^APPROVE HIGH VALUE 2058 \d{6}$/);
  expect(preview.approvalStatus).toBe("approved");
  const receipt = await invoke("place_order", {
    confirmationId: preview.confirmationId,
    idempotencyKey: randomUUID(),
  });
  const ref = { orderId: receipt.orderId };
  expect(await invoke("track_order", ref)).toMatchObject({
    status: "PLACED",
    total_rupees: 2058,
  });
  expect(await invoke("cancel_order", ref)).toMatchObject({
    status: "CANCELLED",
  });
  expect((await invoke("view_cart")).items).toEqual([]);
});
it("rejects missing credentials, invalid JWT, foreign origin and stolen session", async () => {
  const token = await fresh();
  await api.post("/mcp").send({}).expect(401);
  await api
    .post("/mcp")
    .set("Authorization", "Bearer invalid")
    .send({})
    .expect(401);
  await api
    .post("/mcp")
    .set("Authorization", "Bearer " + token)
    .set("Origin", "https://foreign.invalid")
    .send({})
    .expect(403);
  const { transport } = await connect(token);
  await api
    .post("/mcp")
    .set("Authorization", "Bearer " + (await fresh()))
    .set("Mcp-Session-Id", transport.sessionId!)
    .send({})
    .expect(404);
});
it("keeps structured validation and policy errors readable after SDK discovery", async () => {
  const { client, invoke } = await connect(await fresh());
  await client.listTools();
  await invoke("get_menu", { restaurantId: "bad" }, "VALIDATION_ERROR");
  await invoke("get_menu", { restaurantId: "R013" }, "RESTAURANT_CLOSED");
  await invoke("add_to_cart", { ...safeDish, quantity: 0 }, "VALIDATION_ERROR");
  expect((await invoke("view_cart")).items).toEqual([]);
});
it("rejects unsafe, closed, mixed, nonexistent and malformed inputs", async () => {
  const { invoke } = await connect(
    await fresh({ diet: "veg", allergens: ["groundnuts"] }),
  );
  await invoke("get_menu", { restaurantId: "bad" }, "VALIDATION_ERROR");
  await invoke("get_menu", { restaurantId: "R999" }, "RESTAURANT_NOT_FOUND");
  await invoke("get_menu", { restaurantId: "R013" }, "RESTAURANT_CLOSED");
  await invoke(
    "add_to_cart",
    { ...safeDish, dishId: "D9999" },
    "DISH_NOT_FOUND",
  );
  await invoke(
    "add_to_cart",
    { ...safeDish, dishId: "D0301" },
    "RESTAURANT_CLOSED",
  );
  await invoke(
    "add_to_cart",
    { ...safeDish, dishId: "D0010" },
    "ALLERGEN_CONFLICT",
  );
  await invoke(
    "add_to_cart",
    { ...safeDish, dishId: "D0002" },
    "DIET_VIOLATION",
  );
  await invoke(
    "add_to_cart",
    { ...safeDish, budget: 100 },
    "HARD_BUDGET_EXCEEDED",
  );
  await invoke("preview_order", {}, "CART_EMPTY");
  await invoke("add_to_cart", safeDish);
  await invoke(
    "add_to_cart",
    { ...safeDish, dishId: "D0026" },
    "RESTAURANT_CART_CONFLICT",
  );
  await invoke("preview_order", { address: "override" }, "VALIDATION_ERROR");
  await invoke("preview_order", { budget: 300 }, "HARD_BUDGET_EXCEEDED");
  await invoke(
    "place_order",
    { idempotencyKey: randomUUID() },
    "VALIDATION_ERROR",
  );
  await invoke(
    "place_order",
    { confirmationId: randomUUID(), idempotencyKey: "a", approved: true },
    "VALIDATION_ERROR",
  );
});
async function setup(quantity = 1) {
  const token = await fresh();
  await add(token, "D0001", quantity).expect(200);
  const { invoke } = await connect(token);
  const preview = await invoke("preview_order");
  expect(preview.approvalStatus).toBe("pending");
  const confirmationId = z.uuid().parse(preview.confirmationId);
  const path = "confirmations/" + confirmationId;
  const placement = { confirmationId, idempotencyKey: randomUUID() };
  const challenge = async () =>
    (await call(token, path + "/challenge", "post", {}).expect(200)).body;
  const approve = async () => {
    const { challenge: proof, instruction } = await challenge();
    const body = { challenge: proof, phrase: instruction };
    await call(token, path + "/approve", "post", body).expect(200);
    return body;
  };
  return { invoke, token, placement, path, challenge, approve };
}
it("fallback requires separate base, budget and high-value approvals and rejects step reuse", async () => {
  const { invoke, token, placement, path, challenge, approve } = await setup(6);
  await invoke("place_order", placement, "APPROVAL_REQUIRED");
  const proof = await challenge();
  await call(token, path + "/approve", "post", { approved: true }).expect(400);
  await call(token, path + "/approve", "post", {
    challenge: proof.challenge,
    phrase: "yes",
  }).expect(403);
  await call(token, "profile")
    .set("Authorization", "Bearer " + proof.challenge)
    .expect(401);
  const old = await approve();
  await call(token, path + "/approve", "post", old).expect(422);
  await invoke("place_order", placement, "APPROVAL_REQUIRED");
  await approve();
  await invoke("place_order", placement, "APPROVAL_REQUIRED");
  await approve();
  expect((await invoke("place_order", placement)).status).toBe("PLACED");
});
it("owner scope covers approvals, MCP sessions, tracking and cancellation", async () => {
  const { invoke, placement, path, approve } = await setup();
  const other = await fresh(),
    foreign = await connect(other);
  await call(other, path + "/challenge", "post", {}).expect(403);
  await approve();
  await foreign.invoke("place_order", placement, "FORBIDDEN");
  const { orderId } = await invoke("place_order", placement);
  await foreign.invoke("track_order", { orderId }, "FORBIDDEN");
  await foreign.invoke("cancel_order", { orderId }, "FORBIDDEN");
});
it.each([
  "cart",
  "profile",
  "address",
  "expired",
  "session",
  "price",
  "closed",
])("placement rechecks %s", async (change) => {
  const { invoke, token, placement, approve } = await setup();
  await approve();
  let code = "CONFIRMATION_STALE";
  try {
    switch (change) {
      case "cart":
        await add(token).expect(200);
        break;
      case "profile":
        await call(token, "profile", "patch", {
          default_budget_rupees: 700,
        }).expect(200);
        break;
      case "address": {
        const [a] = (await call(token, "addresses")).body;
        await call(token, "addresses/" + a.id, "patch", {
          address_line: "Changed",
        }).expect(200);
        break;
      }
      case "expired":
        await pool.query(
          "update order_confirmations set created_at=now()-interval '10 min',expires_at=now()-interval '1 sec' where id=$1",
          [placement.confirmationId],
        );
        code = "CONFIRMATION_EXPIRED";
        break;
      case "session":
        await call(token, "session/restrictions", "patch", {
          budget: 100,
        }).expect(200);
        code = "HARD_BUDGET_EXCEEDED";
        break;
      case "price":
        await pool.query("update dishes set price=price+1 where id='D0001'");
        break;
      case "closed":
        await pool.query(
          "update restaurants set is_open=false where id='R001'",
        );
        code = "RESTAURANT_CLOSED";
        break;
    }
    await invoke("place_order", placement, code);
    expect(
      (
        await pool.query(
          "select consumed_at from order_confirmations where id=$1",
          [placement.confirmationId],
        )
      ).rows[0].consumed_at,
    ).toBeNull();
  } finally {
    if (change === "price")
      await pool.query("update dishes set price=343 where id='D0001'");
    if (change === "closed")
      await pool.query("update restaurants set is_open=true where id='R001'");
  }
});
it("concurrent exact retries create a single order and reject replays with different keys", async () => {
  const { invoke, token, placement, approve } = await setup();
  await approve();
  const peer = await connect(token);
  const receipts = await Promise.all(
    [invoke, peer.invoke, invoke, peer.invoke].map((run) =>
      run("place_order", placement),
    ),
  );
  expect(new Set(receipts.map((r) => r.orderId)).size).toBe(1);
  const owner = (await call(token, "auth/me")).body.id;
  expect(
    (await pool.query("select id from orders where user_id=$1", [owner])).rows,
  ).toEqual([{ id: receipts[0].orderId }]);
  await invoke(
    "place_order",
    { ...placement, idempotencyKey: "different" },
    "CONFIRMATION_CONSUMED",
  );
  await invoke(
    "place_order",
    { ...placement, confirmationId: randomUUID() },
    "IDEMPOTENCY_CONFLICT",
  );
});
it("declining elicitation cannot authorize placement", async () => {
  const token = await fresh();
  await add(token).expect(200);
  const { invoke } = await connect(token, () => null);
  const preview = await invoke("preview_order");
  expect(preview.approvalStatus).toBe("declined");
  await invoke(
    "place_order",
    { confirmationId: preview.confirmationId, idempotencyKey: "deny" },
    "APPROVAL_REQUIRED",
  );
});
it("different keys racing the same approval yield one placement", async () => {
  const { token, placement, approve } = await setup();
  await approve();
  const clients = await Promise.all([connect(token), connect(token)]);
  const outcomes = await Promise.all(
    clients.map(({ client }) =>
      client.callTool({
        name: "place_order",
        arguments: { ...placement, idempotencyKey: randomUUID() },
      }),
    ),
  );
  expect(outcomes.filter((r) => !r.isError)).toHaveLength(1);
  expect(outcomes.find((r) => r.isError)?.structuredContent).toMatchObject({
    error: { code: "CONFIRMATION_CONSUMED" },
  });
});
it("removing a saved address revokes its pending proof and leaves the cart", async () => {
  const { invoke, token, placement, approve } = await setup();
  await approve();
  const [address] = (await call(token, "addresses")).body;
  await call(token, "addresses/" + address.id, "delete").expect(200);
  await invoke("place_order", placement, "FORBIDDEN");
  await invoke("preview_order", {}, "ADDRESS_REQUIRED");
  expect((await invoke("view_cart")).items).toHaveLength(1);
});
it("a generic acceptance cannot answer the live server challenge", async () => {
  const token = await fresh();
  await add(token).expect(200);
  const { invoke } = await connect(token, () => "CONFIRM 343");
  await invoke("preview_order", {}, "INVALID_APPROVAL");
});
it("challenge signatures and confirmation targets cannot be substituted", async () => {
  const { token, path, challenge, invoke } = await setup();
  const { challenge: proof, instruction } = await challenge();
  const other = await invoke("preview_order");
  const body = { challenge: proof, phrase: instruction };
  await call(
    token,
    "confirmations/" + other.confirmationId + "/approve",
    "post",
    body,
  ).expect(403);
  await call(token, path + "/approve", "post", {
    ...body,
    challenge: "X" + proof.slice(1),
  }).expect(403);
});
it("Genie tool subset excludes final placement", async () => {
  const { GENIE_TOOL_NAMES } =
    await import("../../apps/server/src/mcp/tools.js");
  expect(GENIE_TOOL_NAMES).not.toContain("place_order");
  expect(GENIE_TOOL_NAMES).toContain("preview_order");
});

it("quotes distance once, binds address and persists the approved payable amount", async () => {
  const token = await fresh({ budget: 350 });
  const { invoke } = await connect(token);
  const [a] = (await call(token, "addresses")).body;
  await add(token).expect(200);
  const old = await invoke("preview_order");
  await call(token, "addresses/" + a.id, "patch", {
    latitude: 13.3,
    longitude: 77.59,
  }).expect(200);
  await invoke(
    "place_order",
    { confirmationId: old.confirmationId, idempotencyKey: randomUUID() },
    "CONFIRMATION_STALE",
  );
  const amounts = {
    currency: "INR",
    subtotal_rupees: 343,
    delivery_fee_rupees: 50,
    total_rupees: 393,
  };
  expect(await invoke("view_cart")).toMatchObject({
    ...amounts,
    payable_rupees: 393,
  });
  const preview = await invoke("preview_order");
  expect(preview).toMatchObject({
    ...amounts,
    requiredApprovals: ["CONFIRM 393", "ACK BUDGET 393"],
  });
  const path = "confirmations/" + preview.confirmationId;
  const placement = {
    confirmationId: preview.confirmationId,
    idempotencyKey: randomUUID(),
  };
  for (let step = 0; step < 2; step++) {
    await invoke("place_order", placement, "APPROVAL_REQUIRED");
    const { challenge, instruction } = (
      await call(token, path + "/challenge", "post", {}).expect(200)
    ).body;
    await call(token, path + "/approve", "post", {
      challenge,
      phrase: instruction,
    }).expect(200);
  }
  const receipt = await invoke("place_order", placement);
  expect(await invoke("place_order", placement)).toEqual(receipt);
  expect(
    await invoke("track_order", { orderId: receipt.orderId }),
  ).toMatchObject(amounts);
  expect(
    await invoke("cancel_order", { orderId: receipt.orderId }),
  ).toMatchObject({ ...amounts, status: "CANCELLED" });
});
it("restricts revisions to exact authenticated instructions and invalidates previews", async () => {
  const token = await fresh(),
    { invoke } = await connect(token);
  const revise = (body: object) => call(token, "session/budget", "patch", body);
  await revise({
    previous: null,
    next: 350,
    instruction: "SET LIMIT 350",
  }).expect(200);
  await add(token).expect(200);
  const preview = await invoke("preview_order");
  await revise({ previous: 350, next: 500, instruction: "yes" }).expect(422);
  await revise({
    previous: 350,
    next: 500,
    instruction: "SET LIMIT 500",
    userId: randomUUID(),
  }).expect(400);
  await revise({
    previous: 350,
    next: 500,
    instruction: "SET LIMIT 500",
  }).expect(200);
  await invoke(
    "place_order",
    { confirmationId: preview.confirmationId, idempotencyKey: randomUUID() },
    "CONFIRMATION_EXPIRED",
  );
  await revise({
    previous: 350,
    next: null,
    instruction: "CLEAR LIMIT",
  }).expect(409);
  await revise({
    previous: 500,
    next: null,
    instruction: "CLEAR LIMIT",
  }).expect(200);
  expect(await invoke("view_cart")).toMatchObject({ hard_budget_rupees: null });
});
it("blocks delivery outside the saved city and hard limits exceeded only by delivery", async () => {
  const token = await fresh(),
    { invoke } = await connect(token);
  const [a] = (await call(token, "addresses")).body;
  await call(token, "addresses/" + a.id, "patch", {
    latitude: 13.3,
    longitude: 77.59,
  }).expect(200);
  const quoted = await invoke("get_menu", {
    restaurantId: "R001",
    deliveryOnly: true,
    portions: 2,
    limit: 50,
  });
  expect(quoted.items).toContainEqual(
    expect.objectContaining({
      id: "D0001",
      quoted_quantity: 2,
      delivery_fee_rupees: 50,
      delivered_total_rupees: 736,
    }),
  );
  await call(token, "session/restrictions", "patch", { budget: 380 }).expect(
    200,
  );
  await invoke(
    "add_to_cart",
    { dishId: "D0001", quantity: 1 },
    "HARD_BUDGET_EXCEEDED",
  );
  const menu = await invoke("get_menu", {
    restaurantId: "R001",
    deliveryOnly: true,
    limit: 50,
  });
  expect((menu.items as { id: string }[]).some((d) => d.id === "D0001")).toBe(
    false,
  );
  await call(token, "session/budget", "patch", {
    previous: 380,
    next: 400,
    instruction: "SET LIMIT 400",
  }).expect(200);
  await add(token).expect(200);
  await call(token, "addresses/" + a.id, "patch", {
    city: "Delhi",
    latitude: 28,
    longitude: 77,
  }).expect(200);
  expect(await invoke("view_cart")).toMatchObject({
    quote_status: "outside_city",
    payable_rupees: null,
  });
  await invoke("preview_order", {}, "DELIVERY_UNAVAILABLE");
});
