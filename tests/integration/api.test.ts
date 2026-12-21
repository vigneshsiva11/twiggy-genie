import { expect, it } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { api, call, base, fresh, add } from "../helpers.js";
import {
  restaurants,
  dishes,
} from "../../packages/database/src/schema/index.js";
import { db, pool } from "../../packages/database/src/client.js";
import { seed } from "../../packages/database/src/seeds/load.js";
it("seed twice and compare every field to immutable JSON", async () => {
  await seed();
  expect(
    (
      await pool.query(
        "select pg_typeof(allergens)::text as kind from dishes limit 1",
      )
    ).rows[0].kind,
  ).toBe("allergen[]");
  for (const [table, n] of [
    ["restaurants", 120],
    ["dishes", 3000],
  ] as const) {
    const rows =
      table === "restaurants"
        ? await db.select().from(restaurants).orderBy(restaurants.id)
        : await db.select().from(dishes).orderBy(dishes.id);
    expect(rows).toHaveLength(n);
    expect(rows).toEqual(
      JSON.parse(readFileSync("data/original/" + table + ".json", "utf8")),
    );
    if (table === "dishes")
      expect(
        rows.every((d) => "allergens" in d && Array.isArray(d.allergens)),
      ).toBe(true);
  }
  expect(
    (
      await pool.query(
        "select restaurant_id from dishes left join restaurants on restaurant_id=restaurants.id where restaurants.id is null",
      )
    ).rows,
  ).toHaveLength(0);
  const b = readFileSync("data/original/intents.json");
  expect(JSON.parse(b.toString())).toHaveLength(40);
  expect(createHash("sha256").update(b).digest("hex")).toBe(
    "9135aee90a94cc974c912253203610d96d07e3c94f9afa4b1b42bd012df0a2bc",
  );
});
it.each(["health", "ready"])("%s", async (path) => {
  await api.get("/" + path).expect(200, { ok: true });
});
const credentials = {
  email: randomUUID() + "@example.com",
  password: randomUUID(),
};
it("register, duplicate, login, wrong password, safe responses", async () => {
  const r = await api.post("/api/auth/register").send(credentials).expect(201);
  await api.post("/api/auth/register").send(credentials).expect(409);
  const l = await api.post("/api/auth/login").send(credentials).expect(200);
  const me = await call(l.body.token, "auth/me").expect(200);
  expect(me.body.email).toBe(credentials.email);
  expect(JSON.stringify([r.body, l.body, me.body])).not.toContain("password");
  await api
    .post("/api/auth/login")
    .send({ ...credentials, password: randomUUID() })
    .expect(401);
});
it.each([{ email: "bad" }, { password: "weak" }])(
  "invalid registration %j",
  async (p) => {
    await api
      .post("/api/auth/register")
      .send({ ...credentials, ...p })
      .expect(400);
  },
);
it.each(["veg", "nonveg", "jain", "eggetarian"])(
  "fresh %s profile",
  async (diet) => {
    const a = await fresh({ diet }),
      b = await fresh({ diet });
    const p = (await call(a, "profile")).body;
    expect(p.diet).toBe(diet);
    expect(p.user_id).not.toEqual((await call(b, "profile")).body.user_id);
  },
);
it.each([
  { diet: "vegan" },
  { allergens: ["mystery"] },
  { city: "Kolkata" },
  { budget: 0 },
  { budget: 3.2 },
  { budget: 100001 },
])("invalid eval %j", async (p) => {
  await api
    .post("/api/eval/token")
    .send({ ...base, ...p })
    .expect(400);
});
it("profile and address lifecycle", async () => {
  const t = await fresh();
  await call(t, "profile", "patch", {
    diet: "jain",
    allergens: ["tree nuts"],
  }).expect(200);
  expect((await call(t, "profile")).body).toMatchObject({
    diet: "jain",
    allergens: ["tree_nut"],
  });
  const a = await call(t, "addresses", "post", {
    label: "Office",
    city: "Delhi",
    address_line: "Street",
    latitude: 28,
    longitude: 77,
    is_default: true,
  }).expect(201);
  const path = "addresses/" + a.body.id;
  expect((await call(t, path, "patch", { label: "Home" })).body.label).toBe(
    "Home",
  );
  expect(
    (await call(t, "addresses")).body
      .map((x: { is_default: boolean }) => x.is_default)
      .sort(),
  ).toEqual([false, true]);
  await call(t, path, "delete").expect(200);
  expect((await call(t, "addresses")).body).toMatchObject([
    { is_default: true },
  ]);
});
it("combined city cuisine price rating spice Jain and ETA", async () => {
  const t = await fresh();
  const { body } = await call(
    t,
    "restaurants?city=Bengaluru&cuisine=South%20Indian&minRating=4&maxPrice=343&maxEta=60&spiceLevel=4&jainFriendly=false",
  ).expect(200);
  expect(body.items.length).toBeGreaterThan(0);
  for (const r of body.items) {
    expect(r).toMatchObject({ city: "Bengaluru", cuisine: "South Indian" });
    expect(r.rating).toBeGreaterThanOrEqual(4);
    for (const d of r.dishes) {
      expect(d).toMatchObject({ spice_level: 4, jain_friendly: false });
      expect(d.rating).toBeGreaterThanOrEqual(4);
      expect(d.price).toBeLessThanOrEqual(343);
      expect(d.eta_minutes).toBeLessThanOrEqual(60);
    }
  }
});
it("detail and menu cannot loosen diet", async () => {
  const t = await fresh({ diet: "veg", allergens: ["peanut"] });
  await call(t, "restaurants/R001").expect(200);
  await call(t, "dishes/D0001").expect(200);
  await call(t, "dishes/D0002?diet=nonveg").expect(404);
  const m = await call(t, "restaurants/R001/menu?diet=nonveg&limit=50").expect(
    200,
  );
  expect(m.body.total).toBeGreaterThan(0);
  for (const d of m.body.items) {
    expect(d.veg_type).toBe("veg");
    expect(d.allergens).not.toContain("peanut");
  }
});
it("stable bounded pages", async () => {
  const t = await fresh(),
    path = "restaurants?limit=2&page=";
  const page = (await call(t, path + 1)).body.items;
  expect(page).toHaveLength(2);
  expect((await call(t, path + 1)).body.items).toEqual(page);
  expect((await call(t, path + 2)).body.items[0].id).not.toEqual(page[0].id);
  await call(t, "restaurants?limit=51").expect(400);
});
it("empty and invalid", async () => {
  const t = await fresh();
  expect((await call(t, "restaurants?maxEta=1")).body.items).toEqual([]);
  await call(t, "restaurants/invalid").expect(400);
  await call(t, "restaurants/R999").expect(404);
});
it("add set remove clear total version and warnings", async () => {
  const t = await fresh();
  expect((await add(t)).body).toMatchObject({ total_rupees: 343, version: 1 });
  expect(
    (await call(t, "cart/items/D0001", "patch", { quantity: 2 })).body,
  ).toMatchObject({
    total_rupees: 686,
    version: 2,
    warnings: [{ code: "PROFILE_BUDGET_WARNING" }],
  });
  expect((await call(t, "cart/items/D0001", "delete")).body).toMatchObject({
    items: [],
    version: 3,
    restaurant_id: null,
  });
  await add(t, "D0026").expect(200);
  expect((await call(t, "cart", "delete")).body).toMatchObject({
    items: [],
    version: 5,
    total_rupees: 0,
  });
});
it.each([-1, 0, 100, 1.5])("invalid quantity %s", async (quantity) => {
  const t = await fresh();
  await add(t, "D0001", quantity).expect(400);
  await call(t, "cart/items/D0001", "patch", { quantity }).expect(400);
});
it("diet and missing dish", async () => {
  const t = await fresh({ diet: "veg" });
  expect((await add(t, "D0002")).body.error.code).toBe("DIET_VIOLATION");
  await add(t, "D9999").expect(404);
});
it("single-request budget checks set quantity and rolls back", async () => {
  const t = await fresh(),
    before = (await add(t)).body;
  const response = await call(t, "cart/items/D0001", "patch", {
    quantity: 2,
    budget: 500,
  }).expect(422);
  expect(response.body.error.code).toBe("HARD_BUDGET_EXCEEDED");
  expect((await call(t, "cart")).body).toEqual(before);
});
it("aggregate quantity bound and stale competing writes", async () => {
  const t = await fresh();
  await add(t, "D0001", 99).expect(200);
  expect((await add(t)).body.error.code).toBe("INVALID_QUANTITY");
  const writes = await Promise.all(
    [1, 2].map((quantity) =>
      call(t, "cart/items/D0001", "patch", { quantity, version: 1 }),
    ),
  );
  expect(writes.map((w) => w.status).sort()).toEqual([200, 409]);
});
it("saved allergy persists despite permissive session", async () => {
  const t = await fresh({ allergens: ["peanut"] });
  await call(t, "session/restrictions", "patch", {
    allergens: ["dairy"],
  }).expect(200);
  await call(t, "session/restrictions", "patch", { allergens: [] }).expect(200);
  await add(t, "D0010").expect(422);
});
