import { beforeAll, afterAll } from "vitest";
import request from "supertest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "../packages/database/src/client.js";
import { seedSynthetic } from "./synthetic.js";
import { seed } from "../packages/database/src/seeds/load.js";
import { app } from "../apps/server/src/app.js";
if (
  !process.env.TEST_DATABASE_URL ||
  !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith("_test")
)
  throw Error("Dedicated *_test database required");
beforeAll(async () => {
  if (
    !(
      await pool.query("select current_database() as name")
    ).rows[0].name.endsWith("_test")
  )
    throw Error("Unsafe test database");
  await migrate(db, { migrationsFolder: "packages/database/src/migrations" });
  const synthetic = process.env.TEST_CATALOG === "synthetic";
  if (
    synthetic !==
    new URL(process.env.TEST_DATABASE_URL!).pathname.endsWith("_synthetic_test")
  )
    throw Error("Catalog and database mismatch");
  if (synthetic) await seedSynthetic();
  else await seed();
});
afterAll(async () => {
  await pool.end();
});
export const api = request(app),
  base = { diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 };
export const fresh = async (p: object = {}) =>
  (
    await api
      .post("/api/eval/token")
      .send({ ...base, ...p })
      .expect(200)
  ).body.token as string;
export const call = (
  token: string,
  path: string,
  method: "get" | "post" | "patch" | "delete" = "get",
  body?: object,
) =>
  api[method]("/api/" + path)
    .set("Authorization", "Bearer " + token)
    .send(body);
export const add = (
  t: string,
  dishId = "D0001",
  quantity = 1,
  extra: object = {},
) => call(t, "cart/items", "post", { dishId, quantity, ...extra });
