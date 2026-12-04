import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
});
for (const width of [390, 1280]) {
  test(`library review, chat approval gate and reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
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
