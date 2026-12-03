import { expect, test } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`study plan follows latest response at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const chat = page.getByRole("complementary", { name: "Compass assistant" });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    const scroller = chat.locator('[aria-live="polite"]').filter({ has: chat.locator('[data-agent-response]') });
    await input.fill("Plan my week");
    await input.press("Enter");
    await expect(chat.getByRole("button", { name: "Confirm & save" })).toBeVisible({ timeout: 15000 });
    await expect(chat.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(4);
    await scroller.evaluate(el => { el.scrollTop = 0; });
    const latest = chat.getByRole("button", { name: "Jump to latest message" });
    await expect(latest).toBeVisible();
    await latest.click();
    await expect.poll(() => scroller.evaluate(el => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThanOrEqual(4);
    await expect(latest).toBeHidden();
  });
}
