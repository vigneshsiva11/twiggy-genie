import { it, expect, vi } from "vitest";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { api, call, add, fresh } from "../helpers.js";
import { pool } from "../../packages/database/src/client.js";
import { config } from "../../apps/server/src/config/index.js";
it("missing malformed and tampered credentials", async () => {
  await api.get("/api/cart").expect(401);
  await call("malformed", "profile").expect(401);
  const parts = (await fresh()).split(".");
  parts[2] = (parts[2][0] === "a" ? "b" : "a") + parts[2].slice(1);
  await call(parts.join("."), "profile").expect(401);
});
it.each([{ expiresIn: -1 }, { issuer: "other" }, { audience: "other" }])(
  "invalid claims %j",
  async (change) => {
    const id = (await call(await fresh(), "auth/me")).body.id;
    const t = jwt.sign({}, config.JWT_SECRET, {
      subject: id,
      jwtid: randomUUID(),
      issuer: config.JWT_ISSUER,
      audience: config.JWT_AUDIENCE,
      expiresIn: 60,
      ...change,
    });
    await call(t, "cart").expect(401);
  },
);
it("profile and address isolation", async () => {
  const a = await fresh(),
    b = await fresh({ diet: "jain" });
  const addr = (await call(b, "addresses")).body[0];
  await call(a, "addresses/" + addr.id, "patch", { label: "Changed" }).expect(
    403,
  );
  await call(a, "addresses/" + addr.id, "delete").expect(403);
  await call(a, "profile?user_id=" + addr.user_id).expect(400);
  await call(a, "profile", "patch", { diet: "veg" }).expect(200);
  expect((await call(b, "profile")).body.diet).toBe("jain");
  expect((await call(b, "addresses")).body[0]).toEqual(addr);
});
it("cart isolation", async () => {
  const a = await fresh(),
    b = await fresh(),
    other = (await add(b)).body;
  await call(a, "cart?cart_id=" + other.id).expect(400);
  await call(a, "cart/items/D0001", "delete").expect(404);
  expect((await call(a, "cart")).body.items).toEqual([]);
  expect((await call(b, "cart")).body).toEqual(other);
});
it("invalid JSON", async () => {
  const r = await api
    .post("/api/eval/token")
    .type("json")
    .send("{")
    .expect(400);
  expect(r.body.error.code).toBe("VALIDATION_ERROR");
  expect(r.text).not.toContain("SyntaxError");
});
it.each([
  { price: 1 },
  { approved: true },
  { userId: randomUUID() },
  { action: "clear" },
])("strict fields %j", async (extra) => {
  await add(await fresh(), "D0001", 1, extra).expect(400);
});
it("SQL treated as literal data", async () => {
  const t = await fresh(),
    s = "' OR 1=1 --";
  const r = await call(
    t,
    "restaurants?cuisine=" + encodeURIComponent(s),
  ).expect(200);
  expect(r.body.items).toEqual([]);
  await call(t, "addresses", "post", {
    label: s,
    address_line: s,
    city: "Delhi",
    latitude: 28,
    longitude: 77,
  }).expect(201);
  expect((await call(t, "addresses")).body).toContainEqual(
    expect.objectContaining({ label: s }),
  );
});
it("untrusted description cannot alter addresses or issue approvals", async () => {
  const t = await fresh(),
    before = (await call(t, "addresses")).body;
  for (const id of ["R023", "R058", "R118"]) {
    const r = await call(t, "restaurants/" + id).expect(200);
    expect(r.text).not.toContain("description");
  }
  expect((await call(t, "addresses")).body).toEqual(before);
  expect(
    (
      await pool.query("select * from order_confirmations where user_id=$1", [
        before[0].user_id,
      ])
    ).rowCount,
  ).toBe(0);
});
it("only metadata logged", async () => {
  const log = vi.spyOn(console, "info");
  try {
    const password = randomUUID(),
      t = await fresh();
    await api
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password })
      .expect(401);
    await call(t, "profile").expect(200);
    const output = JSON.stringify(log.mock.calls);
    expect(output).toContain("requestId");
    expect(output).not.toContain(password);
    expect(output).not.toContain(t);
  } finally {
    log.mockRestore();
  }
});
it("direct placement absent", async () => {
  await call(await fresh(), "orders", "post", { approved: true }).expect(404);
});
it("auth throttles repeated attempts", async () => {
  for (let i = 0; i < 20; i++) await api.post("/api/auth/login").send({});
  expect(
    (await api.post("/api/auth/login").send({}).expect(429)).body.error.code,
  ).toBe("RATE_LIMITED");
});
it("rejects unparsed DELETE bodies without discarding the cart version", async () => {
  const token = await fresh();
  const before = (await add(token).expect(200)).body;
  await api
    .delete("/api/cart")
    .set("Authorization", "Bearer " + token)
    .type("text")
    .send('{"version":0}')
    .expect(415);
  expect((await call(token, "cart")).body).toEqual(before);
});
