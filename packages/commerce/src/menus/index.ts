import { z } from "zod";
import { allergen, city, diet } from "../../../contracts/src/index.js";
const number = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .transform(Number);
const positive = number.pipe(z.int().positive().max(100000));
export const filters = z.strictObject({
  city: city.optional(),
  cuisine: z.string().trim().min(1).max(80).optional(),
  q: z.string().trim().min(1).max(100).optional(),
  diet: diet.optional(),
  allergens: z
    .string()
    .max(200)
    .transform((s) => s.split(","))
    .pipe(allergen.array())
    .optional(),
  portions: positive.pipe(z.int().max(99)).optional(),
  maxPrice: positive.optional(),
  minRating: number.pipe(z.number().min(0).max(5)).optional(),
  maxEta: positive.optional(),
  minRestaurantRating: number.pipe(z.number().min(0).max(5)).optional(),
  minSpice: number.pipe(z.int().min(0).max(5)).optional(),
  maxSpice: number.pipe(z.int().min(0).max(5)).optional(),
  exactName: z.string().min(1).max(100).optional(),
  excludeRestaurant: z
    .string()
    .regex(/^R[0-9]{3}$/)
    .optional(),
  deliveryOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  spiceLevel: number.pipe(z.int().min(0).max(5)).optional(),
  jainFriendly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  page: positive.default(1),
  limit: positive.pipe(z.number().max(50)).default(10),
});
