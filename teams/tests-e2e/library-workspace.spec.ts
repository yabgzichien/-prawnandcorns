import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});
for (const widths of [[1280, 1440], [356, 320, 390]]) {
  test(`room actions leave the full detail width available at ${widths[0]}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: widths[0], height: 900 });
    await page.goto("/");
    if (page.viewportSize()!.width >= 1024) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const composer = page.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("Book a study room for 2 tomorrow at 3pm");
    await composer.press("Enter");
    const card = page.getByRole("region", { name: "Library rooms you can book" });
    const row = card.getByRole("listitem").first();
    await expect(row).toBeVisible({ timeout: 15000 });
    if (widths[0] >= 1024) {
      await row.evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: testInfo.outputPath("rooms-fullscreen.png") });
      await page.getByRole("button", { name: "Return to side panel" }).click();
      await expect(page.locator('[data-assistant-mode="side"]')).toBeVisible();
      await row.evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: testInfo.outputPath("rooms-side.png") });
      const tools = page.getByRole("dialog", { name: "Compass assistant" }).getByRole("navigation", { name: "Campus tools" });
      await tools.getByRole("button", { name: "Campus tools" }).click();
      await tools.getByRole("button", { name: "Bookings" }).click();
      const bookings = page.locator('[data-tool-page="bookings"]');
      await expect(bookings).toBeVisible();
      await expect(bookings.getByText(/Loading the day/)).toBeHidden();
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await row.evaluate(el => el.scrollIntoView({ block: "center" }));
      const title = await row.getByRole("heading").boundingBox();
      const review = await row.getByRole("button", { name: "Review room" }).boundingBox();
      const book = await row.getByRole("button", { name: "Book", exact: true }).boundingBox();
      expect(title!.width).toBeGreaterThanOrEqual((await row.boundingBox())!.width - 32);
      expect(review!.y).toBeGreaterThan(title!.y + title!.height);
      expect(Math.min(review!.height, book!.height)).toBeGreaterThanOrEqual(44);
      expect(book!.y).toBeGreaterThanOrEqual(review!.y);
      expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      if (width === 1440) await card.getByRole("listitem").last().evaluate(el => el.scrollIntoView({ block: "center" }));
      await page.screenshot({ path: testInfo.outputPath(`rooms-${width}.png`) });
    }
  });
}

for (const width of [390, 1280]) {
  test(`library review, chat approval gate and reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    if (width >= 1024) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const composer = page.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("Book a study room for 2 tomorrow at 3pm");
    await composer.press("Enter");
    await page.getByRole("button", { name: "Review room", exact: true }).first().click();
    await expect(page).toHaveURL(/\/workspace\?task=/);
    const panel = page.getByRole("region", { name: "Library booking workspace" });
    await expect(panel.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
    const roomName = await panel.getByRole("heading").textContent();
    const dock = page.getByRole("form", { name: "Library assistant dock" });
    await dock.getByRole("textbox").fill("Book it");
    await dock.getByRole("button", { name: "Send task request" }).click();
    await expect(page.getByText(/Nothing was booked or cancelled by this message/)).toBeVisible();
    await page.getByRole("button", { name: "Close assistant" }).click();
    await expect(panel.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
    await page.reload();
    await expect(panel.getByRole("heading")).toHaveText(roomName!);
    await panel.getByRole("button", { name: "Confirm booking" }).click();
    await expect(panel.getByText("Booked in this browser", { exact: true })).toBeVisible();
    await page.reload();
    await expect(panel.getByText("Booked in this browser", { exact: true })).toBeVisible();
    await expect(panel.getByRole("button", { name: "Confirm booking" })).toHaveCount(0);
  });
}

test("a room becoming reserved before confirmation cannot be booked", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  if (page.viewportSize()!.width >= 1024) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  const composer = page.getByRole("textbox", { name: "Message Compass" });
  await composer.fill("Book a study room for 2 tomorrow at 3pm");
  await composer.press("Enter");
  await page.getByRole("button", { name: "Review room", exact: true }).first().click();
  const panel = page.getByRole("region", { name: "Library booking workspace" });
  await expect(panel.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
  await page.route("**/api/mock/library/rooms?*", async route => {
    const response = await route.fetch();
    const body = await response.json();
    for (const room of body.rooms) for (const slot of room.slots) slot.status = "reserved";
    await route.fulfill({ response, json: body });
  });
  await panel.getByRole("button", { name: "Confirm booking" }).click();
  await expect(panel.getByRole("alert")).toContainText("no longer available");
  await expect(panel.getByText("Booked in this browser", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(panel.getByRole("button", { name: "Confirm booking" })).toBeEnabled();
});
