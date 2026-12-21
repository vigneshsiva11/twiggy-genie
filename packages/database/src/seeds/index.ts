import { seed } from "./load.js";
import { pool } from "../client.js";
try {
  console.log(await seed());
} finally {
  await pool.end();
}
