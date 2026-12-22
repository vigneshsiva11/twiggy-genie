import base from "../../playwright.config.js";
export default {
  ...base,
  webServer: { ...base.webServer, cwd: process.cwd() },
  outputDir: "../../.local/voice-artifacts",
  testDir: ".",
  testMatch: "lab.spec.mjs",
  timeout: 600000,
  use: {
    ...base.use,
    channel: "chrome",
    headless: process.env.VOICE_MODE !== "live",
    trace: "off",
    video: "off",
    screenshot: "off",
  },
};
