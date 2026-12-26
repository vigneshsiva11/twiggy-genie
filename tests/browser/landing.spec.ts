import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
for (const [width, height] of [
  [1440, 900],
  [820, 1050],
  [390, 844],
]) {
  test("Landing to reviewed chat " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.name));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.type());
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(String(r.status()));
    });
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const fits = async () =>
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    await fits();
    await button("Start Ordering").click();
    await expect(page.getByLabel("Email")).toBeVisible();
    await button("← Back to home").click();
    const prompts = page.locator(".ideas button");
    await expect(prompts).toHaveCount(5);
    for (let n = 0; n < 4; n++) {
      const text = await prompts.nth(n).innerText();
      await prompts.nth(n).click();
      await expect(page.locator(".draft-note")).toContainText(text);
      await button("← Back to home").click();
    }
    const text = await prompts.last().innerText();
    await prompts.last().click();
    await button("New here? Create an account").click();
    await page.getByLabel("Email").fill(randomUUID() + "@example.test");
    await page.getByLabel("Password").fill(randomUUID());
    await button("Create account").click();
    const input = page.getByLabel("Message Genie");
    await expect(input).toHaveValue(text);
    await expect(page.locator(".turn")).toHaveCount(0);
    await fits();
    if (width === 390) {
      await input.focus();
      await page.setViewportSize({ width, height: 460 });
      await expect(button("Send message")).toBeInViewport({ ratio: 1 });
      await page.setViewportSize({ width, height });
    }
    await input.blur();
    await button("Send message").click();
    await expect(page.locator(".trace")).toContainText(
      "search restaurants · Completed",
    );
    await input.fill("Show dosa");
    await button("Send message").click();
    await expect(page.locator(".answer .dish").first()).toBeVisible();
    await expect(page.locator(".venue").first()).toBeVisible();
    await fits();
    await button("Voice settings").click();
    await expect(
      button("Start recording").or(
        page.getByText(/Speech recognition is unavailable/),
      ),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
}
