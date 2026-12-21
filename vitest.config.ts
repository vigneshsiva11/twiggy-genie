import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    setupFiles: ["tests/env.ts"],
    hookTimeout: 60000,
    testTimeout: 20000,
    silent: "passed-only",
  },
});
