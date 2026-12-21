import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const secret = () => randomBytes(32).toString("hex");
const pw = secret();
writeFileSync(
  ".env",
  readFileSync(".env.example", "utf8")
    .replace("POSTGRES_PASSWORD=", "POSTGRES_PASSWORD=" + pw)
    .replaceAll("REPLACE_WITH_LOCAL_PASSWORD", pw)
    .replace("JWT_SECRET=", "JWT_SECRET=" + secret()),
  { flag: "wx", mode: 0o600 },
);
