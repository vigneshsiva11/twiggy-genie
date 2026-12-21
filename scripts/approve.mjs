import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
const id = z.uuid().parse(process.argv[2]);
const token = process.env.TWIGGY_TOKEN;
const server = new URL(process.env.TWIGGY_ORIGIN ?? "http://127.0.0.1:3000");
if (!token || !stdin.isTTY || !stdout.isTTY)
  throw Error("Run interactively with TWIGGY_TOKEN set.");
if (
  server.protocol !== "https:" &&
  !(
    server.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(server.hostname)
  )
)
  throw Error("Remote approvals require HTTPS.");
async function post(action, body) {
  const url = new URL("/api/confirmations/" + id + "/" + action, server.origin);
  const result = await fetch(url, {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!result.ok)
    throw Error(
      "Approval stopped. HTTP " +
        result.status +
        ". Obtain a fresh preview if needed.",
    );
  return result.json();
}
const terminal = createInterface({ input: stdin, output: stdout });
try {
  for (let i = 0; i < 3; i++) {
    const { summary, instruction, challenge } = await post("challenge", {});
    console.log(stripVTControlCharacters(JSON.stringify(summary, null, 2)));
    const phrase = await terminal.question(
      "Review the order. To approve this step type " +
        instruction +
        " (Enter to decline): ",
    );
    if (!phrase || phrase !== instruction) {
      console.log("Stopped without approving this step.");
      break;
    }
    const result = await post("approve", { challenge, phrase });
    if (result.approved) {
      console.log("Approved. Return to your client to place the order.");
      break;
    }
  }
} finally {
  terminal.close();
}
