import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test.use({ hasTouch: true });
test("history follows only near the end, including during keyboard resize", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await button("New here? Create an account").click();
  await page.getByLabel("Email").fill(randomUUID() + "@example.test");
  await page.getByLabel("Password").fill(randomUUID());
  await button("Create account").click();
  const input = page.getByLabel("Message Genie");
  const history = page.locator(".scroll");
  const gap = () =>
    history.evaluate((el) =>
      Math.abs(el.scrollHeight - el.scrollTop - el.clientHeight),
    );
  const send = async (text: string) => {
    await input.fill(text);
    await button("Send message").click();
  };
  await send("Show dosa");
  await expect(page.locator(".answer")).toHaveCount(1);
  await expect.poll(gap).toBeLessThan(2);
  await history.hover();
  await page.mouse.wheel(0, -2000);
  await expect(page.locator(".latest")).toBeVisible();
  await expect.poll(() => history.evaluate((el) => el.scrollTop)).toBe(0);
  await send("Show vegetarian food");
  await expect(page.locator(".answer")).toHaveCount(2);
  await expect.poll(() => history.evaluate((el) => el.scrollTop)).toBe(0);
  await page.locator(".latest").tap();
  await expect.poll(gap).toBeLessThan(2);
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [768, 1024],
    [390, 844],
    [360, 640],
    [360, 390],
    [360, 640],
    [360, 390],
  ]) {
    await input.focus();
    await page.setViewportSize({ width, height });
    await expect.poll(gap).toBeLessThan(2);
    await expect(button("Send message")).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
  }
  await button("Voice settings").tap();
  await expect(button("Start recording")).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() => history.evaluate((el) => el.clientHeight))
    .toBeGreaterThan(75);
  await expect(button("Send message")).toBeInViewport({ ratio: 1 });
});
