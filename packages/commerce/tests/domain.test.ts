import { it, expect } from "vitest";
import { eta } from "../src/eta/index.js";
import { snapshot, transitions, owned } from "../src/orders/index.js";
it("111 km at 24 km/h rounded up plus prep", () =>
  expect(eta({ lat: 0, lng: 0 }, { latitude: 0, longitude: 1 }, 10)).toBe(288));
it("invalid coordinate", () =>
  expect(() =>
    eta({ lat: 91, lng: 0 }, { latitude: 0, longitude: 1 }, 10),
  ).toThrow());
it("immutable price snapshot", () => {
  const d = { name: "rice", price: 100, id: "D0001", quantity: 3 },
    s = snapshot(d);
  d.price = 500;
  expect(s.line_total_rupees).toBe(300);
});
it("terminal statuses", () =>
  expect([...transitions.CANCELLED, ...transitions.DELIVERED]).toEqual([]));
it("unknown order denied", () =>
  expect(() => owned({ user_id: "a", session_id: "s" }, undefined)).toThrow());
