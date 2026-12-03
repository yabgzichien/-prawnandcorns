import { expect, test } from "@playwright/test";

test("sticky chat fills the available viewport as Today scrolls", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chat = page.locator("#today-chat");
  await expect(chat).toBeVisible();
  for (const scroll of [0, 100, 450, 800, 5000]) {
    await page.evaluate(y => window.scrollTo(0, y), scroll);
    await expect.poll(async () => {
      const box = await chat.boundingBox();
      return Math.abs(900 - (box!.y + box!.height) - 16);
    }).toBeLessThan(3);
  }
  await expect(page.getByRole("separator", { name: "Ask Compass width" })).not.toHaveAttribute("title", /.+/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 1440, height: 1200 });
  await expect.poll(async () => {
    const b = await chat.boundingBox();
    return Math.abs(1200 - (b!.y + b!.height) - 16);
  }).toBeLessThan(3);
});
