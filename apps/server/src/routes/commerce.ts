import { Router } from "express";
import { z } from "zod";
import { search } from "../../../../packages/commerce/src/restaurants/index.js";
import { cart } from "../../../../packages/commerce/src/carts/index.js";
import {
  tighten,
  reviseBudget,
} from "../../../../packages/commerce/src/context.js";
import { config } from "../config/index.js";
const hours = config.ENFORCE_OPEN_HOURS;
export const commerce = Router();
commerce.patch("/session/budget", async (req, res) => {
  res.json(await reviseBudget(res.locals.actor, req.body));
});
commerce.patch("/session/restrictions", async (req, res) => {
  res.json(await tighten(res.locals.actor, req.body));
});
commerce.get("/restaurants", async (req, res) => {
  res.json(
    await search(res.locals.actor, { kind: "search" }, req.query, hours),
  );
});
for (const [path, kind] of [
  ["/restaurants/:id", "restaurant"],
  ["/restaurants/:id/menu", "menu"],
  ["/dishes/:id", "dish"],
] as const) {
  commerce.get(path, async (req, res) => {
    res.json(
      await search(
        res.locals.actor,
        { kind, id: req.params.id },
        req.query,
        hours,
      ),
    );
  });
}
for (const [method, path, action] of [
  ["get", "/cart", "read"],
  ["post", "/cart/items", "add"],
  ["patch", "/cart/items/:dishId", "set"],
  ["delete", "/cart/items/:dishId", "remove"],
  ["delete", "/cart", "clear"],
] as const) {
  commerce[method](path, async (req, res) => {
    const body = z.record(z.string(), z.unknown()).parse(req.body ?? {});
    if ("action" in body || (action !== "add" && "dishId" in body))
      throw new z.ZodError([]);
    res.json(
      await cart(
        res.locals.actor,
        {
          ...body,
          action,
          ...("dishId" in req.params ? { dishId: req.params.dishId } : {}),
        },
        hours,
      ),
    );
  });
}
