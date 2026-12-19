import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1024, 1280]) {
  test(`composer menus use the correct anchor at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    const trigger = chat.getByRole("button", { name: "Add attachments or tools" });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const menu = chat.getByLabel("Attachments", { exact: true });
    await expect(menu).toBeVisible();
    const composer = chat.locator(".chat-composer");
    const cb = (await composer.boundingBox())!;
    const mb = (await menu.boundingBox())!;
    expect(mb.x).toBeGreaterThanOrEqual(7);
    expect(mb.x + mb.width).toBeLessThanOrEqual(width - 7);
    expect(Math.abs(mb.x - Math.max(8, Math.min(cb.x, width - mb.width - 8)))).toBeLessThanOrEqual(2);
    expect(mb.y + mb.height).toBeLessThanOrEqual(cb.y + 2);
    await expect(menu.getByRole("button", {name: "Attach an event poster or screenshot"})).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}
