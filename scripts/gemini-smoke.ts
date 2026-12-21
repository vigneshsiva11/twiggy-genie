import "dotenv/config";
import { interpretGemini } from "../apps/server/src/genie/provider.js";
import { Failure } from "../packages/contracts/src/index.js";
try {
  const result = await interpretGemini(
    "Show vegetarian dosa under 350 rupees.",
    { language: "en", candidates: [] },
    new AbortController().signal,
  );
  if (
    result.intent.action !== "search" ||
    result.intent.diet !== "veg" ||
    result.intent.budget !== 350 ||
    !result.intent.query?.toLowerCase().includes("dosa")
  )
    throw Error();
  console.log(
    "Live Gemini search intent verified. Tokens reported",
    result.tokens,
  );
} catch (e) {
  console.error(
    "Gemini smoke failed",
    e instanceof Failure ? e.code : "UNEXPECTED_INTENT",
  );
  process.exitCode = 1;
}
