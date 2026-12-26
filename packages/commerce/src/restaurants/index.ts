import { deliveryQuote } from "../pricing.js";
import { priceOrder } from "../../../policy/src/pricing.js";
import { and, eq } from "drizzle-orm";
import { db } from "../../../database/src/client.js";
import {
  restaurants as r,
  dishes,
  addresses,
} from "../../../database/src/schema/index.js";
import { Failure, centers, rid, did } from "../../../contracts/src/index.js";
import { evaluateRestaurant, evaluateDish } from "../../../policy/src/index.js";
import { eta } from "../eta/index.js";
import { filters } from "../menus/index.js";
import { policy, type Actor } from "../context.js";
type Target =
  { kind: "search" } | { kind: "restaurant" | "menu" | "dish"; id: string };
const compare = (
  a: { rating: number; eta_minutes: number; id: string },
  b: typeof a,
) =>
  b.rating - a.rating ||
  a.eta_minutes - b.eta_minutes ||
  a.id.localeCompare(b.id);
export async function search(
  actor: Actor,
  target: Target,
  query: unknown,
  hours = false,
) {
  const f = filters.parse(query);
  return db.transaction(
    async (tx) => {
      const p = await policy(tx, actor, {
        diet_restriction: f.diet,
        additional_allergens: f.allergens,
      });
      const [address] = await tx
        .select()
        .from(addresses)
        .where(
          and(
            eq(addresses.user_id, actor.user_id),
            eq(addresses.is_default, true),
          ),
        );

      const rows = await tx
        .select({
          restaurant: {
            id: r.id,
            name: r.name,
            city: r.city,
            cuisine: r.cuisine,
            rating: r.rating,
            price_band: r.price_band,
            open_hours: r.open_hours,
            is_open: r.is_open,
            lat: r.lat,
            lng: r.lng,
          },
          dish: dishes,
        })
        .from(r)
        .innerJoin(dishes, eq(dishes.restaurant_id, r.id))
        .where(
          and(
            target.kind === "dish"
              ? eq(dishes.id, did.parse(target.id))
              : target.kind === "search"
                ? undefined
                : eq(r.id, rid.parse(target.id)),
            f.city ? eq(r.city, f.city) : undefined,
          ),
        );
      if (!rows.length && target.kind !== "search")
        throw new Failure(
          404,
          target.kind === "dish" ? "DISH_NOT_FOUND" : "RESTAURANT_NOT_FOUND",
          "No match.",
        );
      type Match = (typeof rows)[number]["dish"] & {
        eta_minutes: number;
        quoted_quantity: number;
        delivery_fee_rupees: number | null;
        delivered_total_rupees: number | null;
        currency: string;
        relevance: number;
      };
      const groups = new Map<
        string,
        { restaurant: (typeof rows)[number]["restaurant"]; matches: Match[] }
      >();
      const now = new Date(),
        q = f.q?.toLowerCase();
      for (const { restaurant, dish } of rows) {
        if (!evaluateRestaurant(restaurant, hours, now).allowed) {
          if (target.kind !== "search")
            throw new Failure(
              409,
              "RESTAURANT_CLOSED",
              "Restaurant is closed.",
            );
          continue;
        }
        if (
          f.cuisine &&
          restaurant.cuisine.toLowerCase() !== f.cuisine.toLowerCase()
        )
          continue;
        if (
          (f.deliveryOnly && address && address.city !== restaurant.city) ||
          restaurant.id === f.excludeRestaurant ||
          (f.exactName &&
            dish.name.toLowerCase() !== f.exactName.toLowerCase()) ||
          restaurant.rating < (f.minRestaurantRating ?? 0) ||
          dish.spice_level < (f.minSpice ?? 0) ||
          dish.spice_level > (f.maxSpice ?? 5) ||
          Math.min(restaurant.rating, dish.rating) < (f.minRating ?? 0) ||
          dish.price > (f.maxPrice ?? Infinity) ||
          dish.price > p.hard ||
          (f.spiceLevel !== undefined && dish.spice_level !== f.spiceLevel) ||
          (f.jainFriendly !== undefined &&
            dish.jain_friendly !== f.jainFriendly) ||
          !evaluateDish(p, dish).allowed
        )
          continue;
        const terms = [restaurant.name, dish.name, restaurant.cuisine].map(
          (v) => v.toLowerCase(),
        );
        const relevance = !q
          ? 0
          : dish.name.toLowerCase() === q
            ? 4
            : dish.name.toLowerCase().includes(q)
              ? 3
              : terms.includes(q)
                ? 2
                : terms.some((t) => t.includes(q))
                  ? 1
                  : -1;
        if (relevance < 0) continue;
        const [latitude, longitude] =
          centers[restaurant.city as keyof typeof centers];
        const eta_minutes = eta(
          restaurant,
          address ?? { latitude, longitude },
          dish.prep_minutes,
        );
        if (f.maxEta && eta_minutes > f.maxEta) continue;
        const quote = deliveryQuote(restaurant, address, dish.prep_minutes);
        if (f.deliveryOnly && !quote) continue;
        const delivered = quote
          ? priceOrder(
              [{ price: dish.price, quantity: f.portions ?? 1 }],
              quote.delivery_fee_rupees,
            ).total_rupees
          : null;
        if (
          delivered !== null &&
          (delivered > p.hard ||
            (f.deliveryOnly &&
              !f.portions &&
              delivered > (f.maxPrice ?? Infinity)))
        )
          continue;
        const group = groups.get(restaurant.id) ?? {
          restaurant,
          matches: [] as Match[],
        };
        group.matches.push({
          ...dish,
          eta_minutes,
          relevance,
          currency: "INR",
          quoted_quantity: f.portions ?? 1,
          delivery_fee_rupees: quote?.delivery_fee_rupees ?? null,
          delivered_total_rupees: delivered,
        });
        groups.set(restaurant.id, group);
      }
      const ranked = [...groups.values()]
        .map(({ restaurant, matches }) => {
          matches.sort((a, b) => b.relevance - a.relevance || compare(a, b));
          return {
            ...restaurant,
            eta_minutes: matches[0].eta_minutes,
            relevance: matches[0].relevance,
            dishes: matches,
          };
        })
        .sort(
          (a, b) =>
            Number(b.city === address?.city) -
              Number(a.city === address?.city) ||
            b.relevance - a.relevance ||
            compare(a, b),
        );
      const page = <T>(items: T[]) => ({
        page: f.page,
        total: items.length,
        items: items.slice((f.page - 1) * f.limit, f.page * f.limit),
      });
      if (target.kind === "menu") return page(ranked[0]?.dishes ?? []);
      if (target.kind === "dish") {
        if (!ranked.length)
          throw new Failure(404, "DISH_NOT_FOUND", "No eligible dish.");
        return ranked[0].dishes[0];
      }
      const summaries = ranked.map((v) => ({
        ...v,
        dishes: v.dishes.slice(0, 3),
      }));
      if (target.kind === "restaurant") {
        if (!summaries.length)
          throw new Failure(404, "RESTAURANT_NOT_FOUND", "No eligible dishes.");
        return summaries[0];
      }
      return {
        ...page(summaries),
        ...(!address ? { quote_status: "address_required" } : {}),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}
