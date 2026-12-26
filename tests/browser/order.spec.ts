import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
for (const mobile of [false, true])
  test(mobile ? "mobile ordering" : "desktop ordering", async ({ page }) => {
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1366, height: 865 },
    );
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const email = randomUUID() + "@example.test",
      password = randomUUID();
    async function credentials() {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill(password);
    }
    async function cart() {
      if (mobile) await page.getByRole("button", { name: /Cart \(/ }).click();
    }
    await page.goto("/");
    await button("New here? Create an account").click();
    await credentials();
    await button("Create account").click();
    await button("Sign out").click();
    await credentials();
    await button("Sign in").click();
    await button("Profile").click();
    await page.getByLabel("Usual budget").fill("300");
    await page.getByLabel("peanut").check();
    await button("Save preferences").click();
    await expect(page.getByText(/Saved\. Request/)).toBeVisible();
    await page.getByLabel("Label", { exact: true }).fill("Home");
    await page.getByLabel("Street address").fill("Test lane");
    await page.getByLabel("Latitude").fill("12.97");
    await page.getByLabel("Longitude").fill("77.59");
    await button("Save address").click();
    await expect(page.getByText("Home · Default")).toBeVisible();
    await button("Explore").click();
    await page.getByLabel("Dish or restaurant").fill("dosa");
    await button("Search").click();
    await expect(
      page.getByText("Fixture Kitchen 1", { exact: true }),
    ).toBeVisible();
    await button("Chat").click();
    await page.getByLabel("Message Genie").fill("Dosa dikhao");
    await button("Send message").click();
    await expect(
      page.getByText("search restaurants · Completed", { exact: true }),
    ).toBeVisible();
    await expect(button("Add Dosa fixture 1")).toBeEnabled();
    await page.reload();
    await button("Add Dosa fixture 1").click();
    await cart();
    await page.getByRole("button", { name: /Increase Dosa/ }).click();
    await expect(
      page
        .locator(mobile ? "dialog" : "aside")
        .getByText("₹686", { exact: true })
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: /Decrease Dosa/ }).click();
    await expect(
      page
        .locator(mobile ? "dialog" : "aside")
        .getByText("₹343", { exact: true })
        .first(),
    ).toBeVisible();
    await button("Preview order").click();
    await expect(
      page.getByText("Subtotal ₹343 + delivery ₹0 = ₹343"),
    ).toBeVisible();
    const approval = page.getByLabel(/Type exactly/);
    await approval.fill("Yes, confirm");
    await button("Submit approval").click();
    await expect(page.getByText(/Type exactly.*ACK BUDGET/)).toBeVisible();
    await approval.fill("ACK BUDGET 343 0000000");
    await button("Submit approval").click();
    await expect(page.getByText(/Type the exact instruction/)).toBeVisible();
    // Explicit test-only human interaction on the isolated synthetic server.
    const challenge = (
      await page.locator("label").filter({ hasText: "ACK BUDGET" }).innerText()
    ).match(/ACK BUDGET 343 [0-9]{6}/)?.[0];
    expect(challenge).toBeTruthy();
    await approval.fill(challenge!);
    await button("Submit approval").click();
    await expect(
      page.getByText("Order placed.", { exact: true }),
    ).toBeVisible();
    await cart();
    await button("Track order").click();
    await expect(page.getByText(/Order status: PLACED/)).toBeVisible();
    await cart();
    await button("Cancel order").click();
    await expect(button("Confirm cancellation")).toBeVisible();
    await button("Keep order").click();
    await expect(button("Confirm cancellation")).toHaveCount(0);
    await button("Cancel order").click();
    await button("Confirm cancellation").click();
    await expect(page.getByText(/Order status: CANCELLED/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await button("Sign out").click();
    await expect(page.getByLabel("Email")).toBeVisible();
    expect(
      await page.evaluate(
        () => sessionStorage.getItem("twiggy.session") === null,
      ),
    ).toBe(true);
  });

test("lost SSE after commit replays one addition and local commands survive model errors", async ({
  page,
}) => {
  await page.goto("/");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("New here? Create an account").click();
  await page.getByLabel("Email").fill(randomUUID() + "@example.test");
  await page.getByLabel("Password").fill(randomUUID());
  await button("Create account").click();
  const input = page.getByLabel("Message Genie");
  await input.fill("add D0001");
  await page.route(
    "**/messages",
    async (route) => {
      const res = await route.fetch();
      expect(res.ok()).toBe(true);
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await button("Send message").click();
  await button("Retry same message").click();
  await expect(
    page.getByText(
      "Subtotal ₹343. Delivery quote unavailable. Check your saved address and restaurant city.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.locator("aside b").getByText("₹343", { exact: true }),
  ).toBeVisible();
  await page.route(
    "**/messages",
    async (route) => {
      const { messageId } = route.request().postDataJSON();
      const body = [
        { type: "message_started", data: { messageId } },
        { type: "error", data: { code: "MODEL_RATE_LIMITED" } },
      ]
        .map((e) => "data: " + JSON.stringify(e) + "\n\n")
        .join("");
      await route.fulfill({ contentType: "text/event-stream", body });
    },
    { times: 1 },
  );
  await input.fill("I fancy something unusual");
  await button("Send message").click();
  await expect(
    page.getByText(/AI interpretation is unavailable/),
  ).toBeVisible();
  await input.fill("View cart");
  await button("Send message").click();
  await expect(
    page.getByText(
      "Subtotal ₹343. Delivery quote unavailable. Check your saved address and restaurant city.",
      { exact: true },
    ),
  ).toHaveCount(2);
  await page.getByRole("button", { name: /Remove Dosa/ }).click();
  await expect(page.getByText("Your cart is empty")).toBeVisible();
});
