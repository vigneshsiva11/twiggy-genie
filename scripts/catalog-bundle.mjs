// This is private data. Encoding preserves exact source bytes, it is not encryption.
import { gzipSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const files = ["restaurants", "dishes", "intents"].map((name) =>
  readFileSync("data/original/" + name + ".json").toString("base64"),
);
const encoded = gzipSync(JSON.stringify(files)).toString("base64");
if (encoded.length > 990000) throw Error("Bundle exceeds secret file budget");
mkdirSync(".local", { recursive: true });
writeFileSync(".local/twiggy-catalog.b64", encoded, { mode: 0o600 });
console.log(
  "Private bundle written under .local. Keep it out of version control.",
);
