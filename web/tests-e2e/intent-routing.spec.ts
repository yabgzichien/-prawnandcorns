import { expect, test } from "@playwright/test";

test("read-only timetable query does not customise the dashboard", async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "Compass assistant" });
  const input = chat.getByRole("textbox", { name: "Message Compass" });
  await input.fill("Show my classes today");
  await input.press("Enter");
  await expect(chat.getByText(/Today you have.*active class/)).toBeVisible({ timeout: 15000 });
  await expect(chat.getByText(/dashboard already looks like that/i)).toHaveCount(0);
  await expect(page.locator(".today-summary > section")).toHaveCount(3);
  await chat.getByRole("button", { name: "New chat" }).click();
  await input.fill("Show only deadlines and fees");
  await input.press("Enter");
  await expect(chat.getByText(/Showing only.*Upcoming.*Fees/i).first()).toBeVisible({ timeout: 15000 });
});
