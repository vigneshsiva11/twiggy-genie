import { test, expect, type Page } from "@playwright/test";

// Isolate layout journeys from the shared registration and login quota.
async function openAccount(page: Page) {
  const auth = await page.request.post("/api/eval/token", {
    data: { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 },
  });
  expect(auth.ok()).toBe(true);
  const { token } = await auth.json();
  const conversation = await page.request.post("/api/genie/conversations", {
    headers: { Authorization: "Bearer " + token },
  });
  expect(conversation.ok()).toBe(true);
  const { conversationId: id } = await conversation.json();
  await page.addInitScript(
    (value) => sessionStorage.setItem("twiggy.session", JSON.stringify(value)),
    { token, id, lines: [] },
  );
  await page.goto("/");
}

test("Explore stays usable across breakpoints, Back and cart dismissal", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await openAccount(page);
  await button("Explore").focus();
  await page.keyboard.press("Enter");
  const region = page.getByRole("region", { name: "Explore content" });
  await expect(region).toBeFocused();
  const city = page.getByLabel("Filter city"),
    input = page.getByLabel("Dish or restaurant");
  await city.selectOption("Bengaluru");
  await input.fill("NoSuchKitchen");
  await button("Search").click();
  await expect(page.getByText(/No eligible matches/)).toBeVisible();
  await input.fill("dosa");
  await input.press("Enter");
  await expect(button("Add Dosa fixture 1")).toBeEnabled();
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [820, 850],
    [768, 1024],
    [390, 844],
    [360, 740],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(button("Search")).toBeInViewport({ ratio: 1 });
    const layout = await page.evaluate(() => {
      const form = document.querySelector('form[role="search"]')!;
      const box = (s: string) => form.querySelector(s)!.getBoundingClientRect();
      const field = box("input"),
        city = box("select"),
        button = box("button");
      const nav = document.querySelector("nav")!.getBoundingClientRect();
      const content = document
        .querySelector(".scroll")!
        .getBoundingClientRect();
      return {
        aligned:
          Math.abs(city.bottom - button.bottom) < 1 &&
          city.right <= button.left &&
          (field.right <= city.left || field.bottom <= city.top),
        searchHeight: button.height,
        separate:
          nav.right <= content.left + 1 || nav.top >= content.bottom - 1,
        overflow: [
          ...document.querySelectorAll(
            "html,.scroll,.restaurant,.dish,nav,form,button",
          ),
        ].some((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1),
      };
    });
    expect(layout, String(width)).toEqual({
      aligned: true,
      searchHeight: 48,
      separate: true,
      overflow: false,
    });
  }
  await region.evaluate((e) => (e.scrollTop = 120));
  await expect.poll(() => region.evaluate((e) => e.scrollTop)).toBe(120);
  await button("Profile").click();
  await page.goBack();
  await expect(button("Explore")).toHaveAttribute("aria-current", "page");
  await expect(input).toHaveValue("dosa");
  await expect(city).toHaveValue("Bengaluru");
  await expect.poll(() => region.evaluate((e) => e.scrollTop)).toBe(120);
  await page.goForward();
  await expect(button("Profile")).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await button("Add Dosa fixture 1").click();
  await button("Cart (1)").click();
  await expect(button("Close cart")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button("Cart (1)")).toBeFocused();
  await button("Cart (1)").click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator("aside")).toContainText("Dosa fixture 1");
  await button("Chat").click();
  await expect(button("Send message")).toBeInViewport({ ratio: 1 });
});

test("Explore announces loading and recovers from a search error without stale results", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.setViewportSize({ width: 360, height: 740 });
  await openAccount(page);
  await button("Explore").click();
  await page.getByLabel("Dish or restaurant").fill("dosa");
  await button("Search").click();
  await expect(button("Add Dosa fixture 1")).toBeEnabled();
  const stalled = page.waitForEvent("request", (r) =>
    r.url().includes("/api/restaurants?"),
  );
  let resume!: () => void;
  const release = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route(
    "**/api/restaurants?**",
    async (route) => {
      await release;
      await route.abort();
    },
    { times: 1 },
  );
  await button("Search").click();
  await stalled;
  try {
    await expect(page.getByText("Finding restaurants…")).toBeInViewport();
    await expect(button("Search")).toBeDisabled();
    await expect(page.locator(".restaurant")).toHaveCount(0);
  } finally {
    resume();
  }
  await expect(page.getByText(/Connection interrupted/)).toBeInViewport();
  await button("Dismiss").click();
  await button("Search").click();
  await expect(button("Add Dosa fixture 1")).toBeEnabled();
});
