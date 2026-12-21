import "dotenv/config";
import { z } from "zod";
export const config = z
  .object({
    JWT_SECRET: z
      .string()
      .min(32)
      .refine((s) => new Set(s).size >= 12),
    JWT_ISSUER: z.string().min(1),
    JWT_AUDIENCE: z.string().min(1),
    CORS_ORIGIN: z
      .url()
      .refine((s) => new URL(s).origin === s && /^https?:/.test(s)),
    PORT: z.coerce.number().int().positive().max(65535).default(3000),
    ENFORCE_OPEN_HOURS: z
      .enum(["true", "false"])
      .default("false")
      .transform((s) => s === "true"),
  })
  .parse(process.env);
