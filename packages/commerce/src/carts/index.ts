import { deliveryQuote } from "../pricing.js";
import { and, eq, getTableColumns } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../../database/src/client.js";
import {
  addresses,
  carts,
  items,
  dishes,
  restaurants,
} from "../../../database/src/schema/index.js";
import { Failure, did, budget } from "../../../contracts/src/index.js";
import {
  evaluateCart,
  evaluateDish,
  evaluateRestaurant,
} from "../../../policy/src/index.js";
import { type Actor, type Checkpoint, serialize, policy } from "../context.js";
const common = {
  version: z.int().nonnegative().optional(),
  budget: budget.optional(),
};
const quantity = z.int().min(1).max(99);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read") }),
  z.strictObject({
    action: z.literal("add"),
    dishId: did,
    quantity,
    ...common,
  }),
  z.strictObject({
    action: z.literal("set"),
    dishId: did,
    quantity,
    ...common,
  }),
  z.strictObject({
    action: z.literal("replace"),
    dishId: did,
    replacementId: did,
    quantity: quantity.optional(),
    ...common,
  }),
  z.strictObject({ action: z.literal("remove"), dishId: did, ...common }),
  z.strictObject({ action: z.literal("clear"), ...common }),
]);
function reject(v: { code: string; message: string }, dishId?: string): never {
  throw new Failure(
    v.code === "RESTAURANT_CLOSED" ? 409 : 422,
    v.code,
    v.message,
    dishId ? { dishId } : undefined,
  );
}
export async function cart(
  a: Actor,
  input: unknown,
  hours = false,
  checkpoint?: Checkpoint,
) {
  const c = command.parse(input);
  return db.transaction(async (tx) => {
    await serialize(tx, a);
    const [current] = await tx
      .select()
      .from(carts)
      .where(and(eq(carts.user_id, a.user_id), eq(carts.status, "active")))
      .for("update");
    const p = await policy(tx, a, {
      hard_budget_rupees: c.action === "read" ? undefined : c.budget,
    });
    const scope = eq(items.cart_id, current.id);
    const load = () =>
      tx
        .select({ ...getTableColumns(dishes), quantity: items.quantity })
        .from(items)
        .innerJoin(dishes, eq(dishes.id, items.dish_id))
        .where(scope)
        .orderBy(dishes.id)
        .for("share", { of: dishes });
    const restaurant = async (id: string) =>
      (
        await tx
          .select({
            name: restaurants.name,
            lat: restaurants.lat,
            lng: restaurants.lng,
            city: restaurants.city,
            is_open: restaurants.is_open,
            open_hours: restaurants.open_hours,
          })
          .from(restaurants)
          .where(eq(restaurants.id, id))
          .for("share")
      )[0];
    let rows = await load(),
      version = current.version;
    if (c.action !== "read") {
      if (c.version !== undefined && version !== c.version)
        throw new Failure(409, "CART_VERSION_CONFLICT", "Refresh the cart.");
      if (c.action === "clear") await tx.delete(items).where(scope);
      else {
        const old = rows.find((d) => d.id === c.dishId);
        const where = and(scope, eq(items.dish_id, c.dishId));
        if (!old && c.action !== "add")
          throw new Failure(404, "DISH_NOT_FOUND", "Dish absent from cart.");
        if (c.action === "remove") await tx.delete(items).where(where);
        else {
          const targetId = c.action === "replace" ? c.replacementId : c.dishId;
          if (c.action === "replace" && rows.some((row) => row.id === targetId))
            throw new Failure(
              409,
              "REPLACEMENT_CONFLICT",
              "Choose a different dish outside the cart.",
            );
          const [dish] = await tx
            .select()
            .from(dishes)
            .where(eq(dishes.id, targetId))
            .for("share");
          if (!dish)
            throw new Failure(404, "DISH_NOT_FOUND", "Dish unavailable.");
          if (
            current.restaurant_id &&
            current.restaurant_id !== dish.restaurant_id
          )
            throw new Failure(
              409,
              "RESTAURANT_CART_CONFLICT",
              "Clear the cart before changing restaurants.",
            );
          const issue =
            evaluateRestaurant(await restaurant(dish.restaurant_id), hours)
              .violations[0] ?? evaluateDish(p, dish).violations[0];
          if (issue) reject(issue, dish.id);
          const n =
            (c.quantity ?? old!.quantity) +
            (c.action === "add" ? (old?.quantity ?? 0) : 0);
          if (n > 99)
            throw new Failure(
              400,
              "INVALID_QUANTITY",
              "Maximum quantity is 99.",
            );
          if (old)
            await tx
              .update(items)
              .set({ dish_id: targetId, quantity: n, updated_at: new Date() })
              .where(where);
          else
            await tx
              .insert(items)
              .values({ cart_id: current.id, dish_id: dish.id, quantity: n });
        }
      }
      rows = await load();
      await tx
        .update(carts)
        .set({
          version: ++version,
          restaurant_id: rows[0]?.restaurant_id ?? null,
          updated_at: new Date(),
        })
        .where(eq(carts.id, current.id));
    }
    const venue = rows.length
      ? await restaurant(rows[0].restaurant_id)
      : undefined;
    const [address] = await tx
      .select()
      .from(addresses)
      .where(
        and(eq(addresses.user_id, a.user_id), eq(addresses.is_default, true)),
      )
      .for("share");
    const quote = venue
      ? deliveryQuote(
          venue,
          address,
          Math.max(...rows.map((d) => d.prep_minutes)),
        )
      : null;
    const result = evaluateCart(
      p,
      rows,
      venue,
      hours,
      quote?.delivery_fee_rupees,
    );
    if (
      !result.allowed &&
      (c.action === "add" || c.action === "set" || c.action === "replace")
    )
      reject(result.violations[0], c.dishId);
    const updated = {
      id: current.id,
      version,
      restaurant_id: rows[0]?.restaurant_id ?? null,
      items: rows,
      ...result,
      restaurant_name: venue?.name,
      hard_budget_rupees: Number.isFinite(p.hard) ? p.hard : null,
      profile_budget_rupees: p.preferred,
      eta_minutes: quote?.eta_minutes,
      quote_status: !venue
        ? "empty"
        : !address
          ? "address_required"
          : !quote
            ? "outside_city"
            : !result.allowed
              ? "blocked"
              : "quoted",
      payable_rupees: quote && result.allowed ? result.total_rupees : null,
      delivery_fee_rupees: quote?.delivery_fee_rupees ?? null,
    };
    if (c.action !== "read") {
      const focus =
        c.action === "replace"
          ? c.replacementId
          : c.action === "add" || c.action === "set"
            ? c.dishId
            : undefined;
      await checkpoint?.(tx, { kind: "cart", focus, cart: updated });
    }
    return updated;
  });
}
