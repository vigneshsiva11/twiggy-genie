import { test, expect } from "@playwright/test";

test("a stricter session cap survives a later request across screen sizes", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const auth = await page.request.post("/api/eval/token", {
    data: { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 },
  });
  expect(auth.ok()).toBe(true);
  const { token } = await auth.json();
  const conversation = await page.request.post("/api/genie/conversations", {
    headers: { Authorization: "Bearer " + token },
    data: {},
  });
  expect(conversation.ok()).toBe(true);
  const { conversationId: id } = await conversation.json();
  await page.addInitScript(
    (value) => sessionStorage.setItem("twiggy.session", JSON.stringify(value)),
    { token, id, lines: [] },
  );
  await page.goto("/");
  for (const amount of [300, 400]) {
    await page
      .getByLabel("Message Genie")
      .fill(
        "Mujhe aaj lunch ke liye vegetarian dosa chahiye, delivery ke saath budget " +
          amount +
          " hai, sirf options dikhao",
      );
    await button("Send message").click();
    await expect(page.locator("aside .limits")).toContainText(
      "Last requested limit ₹" + amount,
    );
  }
  for (const [width, height] of [
    [1440, 900],
    [1280, 677],
    [820, 900],
    [390, 480],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(button("Send message")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".scroll").first()).toBeVisible();
    const drawer = await page
      .getByRole("button", { name: /Cart \(/ })
      .isVisible();
    if (drawer) await page.getByRole("button", { name: /Cart \(/ }).click();
    const box = page.locator(drawer ? "dialog" : "aside");
    await expect(box.locator(".limits")).toContainText("earlier ₹300 limit");
    await box.locator("summary").click();
    await box
      .getByRole("button", { name: "Update session limit" })
      .scrollIntoViewIfNeeded();
    await expect(
      box.getByRole("button", { name: "Update session limit" }),
    ).toBeInViewport();
    expect(
      await box.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: ".local/budget-" + width + ".png" });
    await box.locator("summary").click();
    if (drawer) await button("Close cart").click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator("aside summary").click();
  await page.locator("aside input[name=instruction]").fill("SET LIMIT 450");
  await button("Update session limit").click();
  await expect(page.locator("aside .limits")).toContainText(
    "Hard session limit ₹450",
  );
  await expect(page.locator("aside .limits")).not.toContainText(
    "Last requested",
  );
});
