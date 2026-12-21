import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import "../helpers.js";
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
