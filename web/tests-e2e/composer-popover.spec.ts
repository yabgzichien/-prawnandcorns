import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1024, 1280]) {
  test(`composer menus use the correct anchor at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const chat = page.getByRole("complementary", { name: "Compass assistant" });
    const trigger = chat.getByRole("button", { name: "Add attachments or tools" });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const menu = chat.getByLabel("Attachments and tools", { exact: true });
    await expect(menu).toBeVisible();
    const composer = chat.locator(".chat-composer");
    const cb = (await composer.boundingBox())!;
    const mb = (await menu.boundingBox())!;
    expect(mb.x).toBeGreaterThanOrEqual(7);
    expect(mb.x + mb.width).toBeLessThanOrEqual(width - 7);
    expect(Math.abs(mb.x - Math.max(8, Math.min(cb.x, width - mb.width - 8)))).toBeLessThanOrEqual(2);
    expect(mb.y + mb.height).toBeLessThanOrEqual(cb.y + 2);
    await menu.getByRole("button", { name: "Explore tools" }).click();
    const tools = chat.getByRole("region", { name: "Explore tools" });
    await expect(tools).toBeVisible();
    await expect(menu).toBeHidden();
    const tb = (await tools.boundingBox())!;
    expect(tb.y).toBeGreaterThanOrEqual(0);
    expect(tb.y + tb.height).toBeLessThanOrEqual(845);
    if (width >= 900) {
      expect(Math.abs(tb.x - cb.x)).toBeLessThanOrEqual(2);
      expect(tb.width).toBeLessThanOrEqual(cb.width + 2);
      expect(tb.y + tb.height).toBeLessThanOrEqual(cb.y + 2);
    } else {
      expect(Math.abs(tb.y + tb.height - 844)).toBeLessThanOrEqual(2);
    }
    await page.keyboard.press("Escape");
    await expect(tools).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}
