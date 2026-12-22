import { expect, it } from "vitest";
import { stream, friendly, aiUnavailable } from "./api";
const start = { type: "message_started", data: { messageId: "a" } };
const done = { type: "message_completed", text: "₹343" };
function bytes(...events: object[]) {
  const raw = events
    .map((e) => "event: update\r\ndata: " + JSON.stringify(e) + "\r\n\r\n")
    .join("");
  return new ReadableStream<Uint8Array>({
    start(c) {
      for (const byte of new TextEncoder().encode(raw))
        c.enqueue(Uint8Array.of(byte));
      c.close();
    },
  });
}
it("decodes split UTF-8 and CRLF frames and returns one terminal response", async () => {
  const names: string[] = [];
  expect(
    await stream(
      bytes(
        start,
        { type: "tool_started", data: { name: "view_cart" } },
        done,
        done,
      ),
      "a",
      (n) => names.push(n),
    ),
  ).toEqual(done);
  expect(names).toEqual(["view_cart"]);
});
it("preserves repeated calls and leaves unfinished tools unconfirmed", async () => {
  const calls: boolean[] = [];
  const begin = { type: "tool_started", data: { name: "view_cart" } };
  await stream(
    bytes(start, begin, { ...begin, type: "tool_completed" }, begin, {
      type: "error",
    }),
    "a",
    (_, completed) => calls.push(completed),
  );
  expect(calls).toEqual([false, true, false]);
});
it("rejects interrupted responses", async () => {
  await expect(stream(bytes(start), "a", () => {})).rejects.toThrow(
    "interrupted",
  );
});
it("rejects replies to another turn", async () => {
  await expect(stream(bytes(start, done), "b", () => {})).rejects.toThrow(
    "mismatch",
  );
});
it.each([
  "MODEL_RATE_LIMITED",
  "MODEL_UNAVAILABLE",
  "MODEL_TIMEOUT",
  "MODEL_NOT_FOUND",
])("offers local commands for %s", (code) => {
  expect(friendly({ type: "error", data: { code } })).toBe(aiUnavailable);
});
