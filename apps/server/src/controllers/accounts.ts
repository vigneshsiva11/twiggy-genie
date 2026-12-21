import argon from "argon2";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "../../../../packages/database/src/client.js";
import {
  users,
  profiles,
  addresses,
  carts,
} from "../../../../packages/database/src/schema/index.js";
import {
  centers,
  diet,
  allergens,
  city,
  budget,
  latitude,
  longitude,
  Failure,
} from "../../../../packages/contracts/src/index.js";
import { token, denied } from "../middleware/auth.js";
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z
    .string()
    .min(12)
    .max(128)
    .refine((s) => s.trim().length >= 12),
});
const preference = z.strictObject({
  diet,
  allergens,
  default_budget_rupees: budget,
});
const field = z.string().trim().min(1).max(250);
const location = z.strictObject({
  label: field,
  address_line: field,
  city,
  latitude,
  longitude,
  is_default: z.boolean().optional(),
});
export async function lock(tx: Tx, id: string) {
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, id))
    .for("update");
}
async function create(
  account: typeof users.$inferInsert,
  p: z.infer<typeof preference>,
  town?: keyof typeof centers,
) {
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values(account)
      .onConflictDoNothing()
      .returning({ id: users.id });
    if (!user) throw new Failure(409, "EMAIL_IN_USE", "Email unavailable.");
    const user_id = user.id;
    await tx.insert(profiles).values({ ...p, user_id });
    await tx.insert(carts).values({ user_id });
    if (town) {
      const [latitude, longitude] = centers[town];
      await tx.insert(addresses).values({
        user_id,
        city: town,
        latitude,
        longitude,
        label: "Evaluation",
        address_line: "Synthetic city center",
        is_default: true,
        synthetic: true,
      });
    }
    return { token: token(user_id) };
  });
}
export async function register(body: unknown) {
  const { email, password } = credentials.parse(body);
  return create(
    {
      email,
      password_hash: await argon.hash(password, { type: argon.argon2id }),
      account_type: "registered",
    },
    { diet: "veg", allergens: [], default_budget_rupees: 500 },
  );
}
export async function login(body: unknown) {
  const { email, password } = credentials.parse(body);
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.account_type, "registered")));
  if (!u?.password_hash || !(await argon.verify(u.password_hash, password)))
    throw denied();
  return { token: token(u.id) };
}
export async function profile(id: string, body?: unknown) {
  const where = eq(profiles.user_id, id);
  if (body === undefined)
    return (await db.select().from(profiles).where(where))[0];
  const patch = preference
    .partial()
    .refine((v) => Object.keys(v).length > 0)
    .parse(body);
  return db.transaction(async (tx) => {
    await lock(tx, id);
    return (
      await tx
        .update(profiles)
        .set({ ...patch, updated_at: new Date() })
        .where(where)
        .returning()
    )[0];
  });
}
export const list = (id: string) =>
  db
    .select()
    .from(addresses)
    .where(eq(addresses.user_id, id))
    .orderBy(addresses.id);
export async function address(
  user_id: string,
  action: "create" | "update" | "delete",
  body: unknown,
  id?: string,
) {
  const owner = eq(addresses.user_id, user_id);
  const where = id ? and(owner, eq(addresses.id, z.uuid().parse(id))) : owner;
  return db.transaction(async (tx) => {
    await lock(tx, user_id);
    const all = await tx
      .select()
      .from(addresses)
      .where(owner)
      .orderBy(addresses.id);
    const current = all.find((a) => a.id === id);
    if (action !== "create" && !current)
      throw new Failure(403, "FORBIDDEN", "Address unavailable.");
    if (action === "delete") {
      z.strictObject({}).parse(body ?? {});
      await tx.delete(addresses).where(where);
      const other = all.find((a) => a.id !== id);
      if (current?.is_default && other)
        await tx
          .update(addresses)
          .set({ is_default: true, updated_at: new Date() })
          .where(and(owner, eq(addresses.id, other.id)));
      return { deleted: true };
    }
    const patch =
      action === "create"
        ? location.parse(body)
        : location
            .partial()
            .refine((v) => Object.keys(v).length > 0)
            .parse(body);
    if (patch.is_default)
      await tx
        .update(addresses)
        .set({ is_default: false, updated_at: new Date() })
        .where(and(owner, eq(addresses.is_default, true)));
    if (action === "create")
      return (
        await tx
          .insert(addresses)
          .values({
            ...location.parse(body),
            user_id,
            is_default: !all.length || !!patch.is_default,
          })
          .returning()
      )[0];
    return (
      await tx
        .update(addresses)
        .set({ ...patch, updated_at: new Date() })
        .where(where)
        .returning()
    )[0];
  });
}
export function evaluation(body: unknown) {
  const p = z.strictObject({ diet, allergens, city, budget }).parse(body);
  return create(
    { account_type: "evaluation" },
    { diet: p.diet, allergens: p.allergens, default_budget_rupees: p.budget },
    p.city,
  );
}
