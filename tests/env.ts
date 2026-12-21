import "dotenv/config";
const target = process.env.TEST_DATABASE_URL;
if (target) {
  if (new URL(target).pathname === new URL(process.env.DATABASE_URL!).pathname)
    throw Error("Test database must differ from development");
  process.env.DATABASE_URL = target;
}

// Live model requests are opt-in scripts only.
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_MODEL;
