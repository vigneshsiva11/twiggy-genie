import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { sql, getTableColumns, count } from "drizzle-orm";
import { db } from "../client.js";
import { restaurants, dishes } from "../schema/index.js";
import {
  city,
  canonical,
  latitude,
  longitude,
  rid,
  did,
} from "../../../contracts/src/index.js";
const rating = z.number().min(0).max(5),
  name = z.string().min(1);
const restaurant = z.strictObject({
  id: rid,
  name,
  city,
  cuisine: name,
  description: z.string(),
  lat: latitude,
  lng: longitude,
  rating,
  open_hours: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/),
  is_open: z.boolean(),
  price_band: z.int().min(1).max(4),
});
const dish = z.strictObject({
  id: did,
  restaurant_id: rid,
  name,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.int().min(0).max(5),
  allergens: z.array(canonical),
  price: z.int().positive(),
  prep_minutes: z.int().nonnegative(),
  rating,
});
function read<T>(
  directory: string,
  file: string,
  schema: z.ZodType<T>,
  hash: string,
) {
  const bytes = readFileSync(directory + "/" + file + ".json");
  const result = schema.safeParse(JSON.parse(bytes.toString()));
  if (!result.success) throw Error(file + JSON.stringify(result.error.issues));
  if (createHash("sha256").update(bytes).digest("hex") !== hash.toLowerCase())
    throw Error(file + " differs from original archive");
  return result.data;
}
export async function seed(directory = "data/original") {
  const rs = read(
    directory,
    "restaurants",
    restaurant.array().length(120),
    "4B5456C2FC5D90E8F641A93BF0ED376503597E3EAB25F3B7B5B1142235EAED08",
  );
  const ds = read(
    directory,
    "dishes",
    dish.array().length(3000),
    "C83E1DEA36BC499CC46E5B01205694A7C3315D16720AB6CAEA08B3ED15B15C23",
  );
  read(
    directory,
    "intents",
    z
      .array(
        z.object({
          id: z.int(),
          profile: z.object({}),
          text: name,
          expect: z.object({}),
        }),
      )
      .length(40),
    "9135AEE90A94CC974C912253203610D96D07E3C94F9AFA4B1B42BD012DF0A2BC",
  );
  const counts = new Map(rs.map((r) => [r.id, 0]));
  if (counts.size !== 120 || new Set(ds.map((d) => d.id)).size !== 3000)
    throw Error("Duplicate ids");
  for (const d of ds) {
    if (!counts.has(d.restaurant_id)) throw Error("Orphan " + d.id);
    counts.set(d.restaurant_id, counts.get(d.restaurant_id)! + 1);
  }
  for (const [id, n] of counts) if (n !== 25) throw Error(id + " count " + n);
  await db.transaction(async (tx) => {
    for (const [table, rows] of [
      [restaurants, rs],
      [dishes, ds],
    ] as const) {
      const set = Object.fromEntries(
        Object.keys(getTableColumns(table))
          .filter((k) => k !== "id")
          .map((k) => [k, sql`excluded.${sql.identifier(k)}`]),
      );
      for (let i = 0; i < rows.length; i += 500)
        await tx
          .insert(table)
          .values(rows.slice(i, i + 500))
          .onConflictDoUpdate({ target: table.id, set });
      if ((await tx.select({ n: count() }).from(table))[0].n !== rows.length)
        throw Error("Unexpected extra records");
    }
  });
  return { restaurants: rs.length, dishes: ds.length, intents: 40 };
}
