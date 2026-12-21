import { it, expect } from "vitest";
import { api } from "../../../tests/helpers.js";
it("rejects untrusted CORS origin via browser policy and sends security headers", async () => {
  const response = await api
    .get("/health")
    .set("Origin", "https://foreign.invalid")
    .expect(200);
  expect(response.headers["access-control-allow-origin"]).not.toBe(
    "https://foreign.invalid",
  );
  expect(response.headers["x-content-type-options"]).toBe("nosniff");
  expect(response.headers["x-request-id"]).toBeTruthy();
});
