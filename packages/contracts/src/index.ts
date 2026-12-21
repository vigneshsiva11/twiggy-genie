import { z } from "zod";
export const centers = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
};
export const city = z.enum(centersKeys());
function centersKeys() {
  return Object.keys(centers) as (keyof typeof centers)[];
}
export const diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const canonical = z.enum([
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
]);
const aliases = new Map([
  ["peanuts", "peanut"],
  ["groundnuts", "peanut"],
  ["groundnut", "peanut"],
  ["tree nuts", "tree_nut"],
  ["tree nut", "tree_nut"],
  ["tree_nuts", "tree_nut"],
]);
export const allergen = z
  .string()
  .trim()
  .toLowerCase()
  .transform((a) => aliases.get(a) ?? a)
  .pipe(canonical);
export const allergens = z
  .array(allergen)
  .max(20)
  .transform((a) => [...new Set(a)]);
export const budget = z.int().min(1).max(100000),
  latitude = z.number().min(-90).max(90),
  longitude = z.number().min(-180).max(180);
export const rid = z.string().regex(/^R\d{3}$/),
  did = z.string().regex(/^D\d{4}$/);
export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
