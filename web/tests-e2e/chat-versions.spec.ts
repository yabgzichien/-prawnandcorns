import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`edited prompts switch versions and survive reload at ${width}px`, async ({ page }) => {
    await page.route("**/api/agent", r => r.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const assistant = page.getByLabel("Compass assistant", { exact: true });
    const composer = assistant.getByRole("textbox", { name: "Message Compass" });
    await composer.fill("What are my upcoming deadlines?");
    await composer.press("Enter");
    await expect(assistant.locator("[data-agent-response]").first()).toBeVisible({ timeout: 15000 });
    await expect(assistant.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    await composer.fill("What rooms have I booked?");
    await composer.press("Enter");
    await expect(assistant.getByRole("region", { name: "Your library room bookings" })).toBeVisible({ timeout: 15000 });
    await expect(assistant.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
    await assistant.getByRole("button", { name: "Edit prompt" }).first().click();
    await assistant.getByRole("textbox", { name: "Edit prompt text" }).fill("What are the clubs that I join?");
    await assistant.getByRole("group", { name: "Edit message" }).getByRole("button", { name: "Send", exact: true }).click();
    await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible({ timeout: 15000 });
    const pager = assistant.getByRole("group", { name: "Prompt versions" });
    await expect(pager).toContainText("2/2");
    await expect(pager.getByRole("button", { name: "Previous version" })).toBeEnabled();
    await expect(assistant.getByText("What rooms have I booked?", { exact: true })).toHaveCount(0);
    await pager.getByRole("button", { name: "Previous version" }).click();
    await expect(pager).toContainText("1/2");
    await expect(assistant.getByRole("region", { name: "Your library room bookings" })).toBeVisible();
    await pager.getByRole("button", { name: "Next version" }).click();
    await expect(assistant.getByRole("region", { name: "Your saved clubs and waitlists" })).toBeVisible();
    await page.reload();
    await expect(pager).toContainText("2/2");
    await pager.getByRole("button", { name: "Previous version" }).click();
    await expect(assistant.getByRole("region", { name: "Your library room bookings" })).toBeVisible();
  });
}
