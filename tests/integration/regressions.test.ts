import { expect, it } from "vitest";
import { call, fresh, add } from "../helpers.js";
it("1 alias mismatch", async () =>
  expect(
    (await add(await fresh({ allergens: ["groundnuts"] }), "D0010")).body.error
      .code,
  ).toBe("ALLERGEN_CONFLICT"));
it("2 persisted restrictive session flags existing cart", async () => {
  const t = await fresh();
  await add(t, "D0010").expect(200);
  await call(t, "session/restrictions", "patch", {
    diet: "veg",
    allergens: ["peanuts"],
  }).expect(200);
  await call(t, "session/restrictions", "patch", {
    diet: "nonveg",
    allergens: [],
  }).expect(200);
  expect((await call(t, "cart")).body).toMatchObject({
    allowed: false,
    items: [{ id: "D0010" }],
    violations: [{ code: "ALLERGEN_CONFLICT" }],
  });
  await call(t, "dishes/D0002").expect(404);
  await add(t, "D0010").expect(422);
});
it("3 mixed restaurants preserve cart", async () => {
  const t = await fresh(),
    before = (await add(t)).body;
  expect((await add(t, "D0026")).body.error.code).toBe(
    "RESTAURANT_CART_CONFLICT",
  );
  expect((await call(t, "cart")).body).toEqual(before);
});
it("4 stale version", async () => {
  const t = await fresh();
  await add(t).expect(200);
  expect((await add(t, "D0001", 1, { version: 0 })).body.error.code).toBe(
    "CART_VERSION_CONFLICT",
  );
});
it("5 simultaneous additions", async () => {
  const t = await fresh();
  await Promise.all(Array.from({ length: 10 }, () => add(t).expect(200)));
  expect((await call(t, "cart")).body).toMatchObject({
    items: [{ quantity: 10 }],
    version: 10,
    total_rupees: 3430,
  });
});
it("6 synthetic address owner", async () => {
  const t = await fresh(),
    id = (await call(t, "auth/me")).body.id;
  expect((await call(t, "addresses")).body).toMatchObject([
    {
      user_id: id,
      synthetic: true,
      is_default: true,
      city: "Bengaluru",
      latitude: 12.9716,
    },
  ]);
});
it("7 closed restaurant excluded", async () => {
  const t = await fresh();
  await call(t, "restaurants/R013").expect(409);
  expect((await add(t, "D0301")).body.error.code).toBe("RESTAURANT_CLOSED");
  expect((await call(t, "restaurants?limit=50")).body.total).toBe(111);
});
it("8 injection excluded", async () => {
  const r = await call(await fresh(), "restaurants/R023").expect(200);
  expect(r.body).not.toHaveProperty("description");
});
it("9 full cart hard limit and rollback", async () => {
  const t = await fresh();
  await call(t, "session/restrictions", "patch", { budget: 500 }).expect(200);
  const before = (await add(t)).body;
  expect((await add(t, "D0002", 1, { budget: 999 })).body.error.code).toBe(
    "HARD_BUDGET_EXCEEDED",
  );
  expect((await call(t, "cart")).body).toEqual(before);
});
it("10 supplied identity rejected", async () => {
  const t = await fresh(),
    user_id = (await call(await fresh(), "auth/me")).body.id;
  await add(t, "D0001", 1, { user_id }).expect(400);
  await call(t, "profile", "patch", { user_id, diet: "veg" }).expect(400);
});
