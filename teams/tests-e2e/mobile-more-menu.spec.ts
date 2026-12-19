import { expect, test } from "@playwright/test";

test.use({ hasTouch: true });
for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
  test(`More menu fits and navigates at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const open = page.locator(".compass-bottom-nav").getByRole("button", { name: "More" });
    const menu = page.getByRole("dialog", { name: "More" });
    await expect(page.getByRole("button", { name: "Customize agent" })).toBeVisible();
    await open.tap();
    await expect(menu).toBeVisible();
    const rows = menu.locator("button, a");
    await expect(rows).toHaveCount(4);
    const boxes = await rows.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
    for (const box of boxes) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBe(boxes[0].x);
      expect(box.width).toBe(boxes[0].width);
      expect(box.right).toBeLessThanOrEqual(width);
    }
    if (height === 844) expect((await menu.boundingBox())!.height).toBeLessThan(height / 2);
    await expect(menu.getByRole("link", { name: "Settings" })).toHaveCSS("box-shadow", "none");
    await page.touchscreen.tap(12, 8);
    await expect(menu).toBeHidden();
    await open.tap();
    if (width === 390) {
      await menu.getByRole("button", { name: /Notifications/ }).tap();
      await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
    } else {
      const settings = width === 320;
      await menu.getByRole("link", { name: settings ? "Settings" : "Connections" }).tap();
      await page.waitForURL(settings ? /\/more$/ : /\/connections$/);
    }
    await expect(menu).toBeHidden();
  });
}
