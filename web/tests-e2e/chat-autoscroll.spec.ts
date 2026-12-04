import { expect, test } from "@playwright/test";

test("opening campus tools keeps the fullscreen header in place", async ({ page }) => {
  await page.setViewportSize({ width: 1568, height: 930 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "no-preference" });
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/");
  await page.locator("#today-chat").getByRole("button", { name: "Timetable", exact: true }).click();
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const main = assistant.locator("[data-chat-main]");
  for (const section of ["Timetable", "Assignments"]) {
    if (section === "Assignments") await assistant.getByRole("navigation", { name: "Campus tools" }).getByRole("button", { name: section, exact: true }).click();
    const card = assistant.getByRole("region", { name: `${section} in chat` }).last();
    await expect(card).toBeVisible();
    await expect.poll(() => card.evaluate(el => {
      const scroll = el.closest("[data-chat-scroll]")!;
      return Math.abs(el.getBoundingClientRect().top - scroll.getBoundingClientRect().top);
    })).toBeLessThan(2);
    expect(await main.evaluate(el => el.scrollTop)).toBe(0);
    await expect(assistant.getByRole("button", { name: "Return to side panel" })).toBeInViewport({ ratio: 1 });
  }
  await assistant.getByRole("button", { name: "Return to side panel" }).click();
  await expect(page.locator("#today-chat").getByRole("button", { name: "Full screen" })).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`study plan follows latest response at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const chat = page.getByRole("complementary", { name: "Compass assistant" });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    const scroller = chat.locator("[data-chat-scroll]");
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
