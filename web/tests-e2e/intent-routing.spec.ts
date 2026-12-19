import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test("read-only timetable query does not customise the dashboard", async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/");
  await openHomeChat(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Show my classes today");
  await input.press("Enter");
  await expect(chat.getByText(/ENG1101.*16:00.*A3-601/)).toBeVisible({ timeout: 15000 });
  await expect(chat.getByText(/dashboard already looks like that/i)).toHaveCount(0);
  await chat.getByRole("button", { name: "New chat" }).click();
  await input.fill("Show only deadlines and fees");
  await input.press("Enter");
  // Today has a fixed layout, so a layout request changes nothing and says where things are.
  await expect(chat.getByText(/fixed layout/).first()).toBeVisible({ timeout: 15000 });
  await expect(chat.getByText(/Nothing was changed/).first()).toBeVisible();
  await expect(chat.getByText(/Your dashboard is updated/)).toHaveCount(0);
});
