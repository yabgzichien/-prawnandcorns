import { expect, test, type Page } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
});
async function open(page: Page, name: string) { await page.getByRole("navigation", { name: "Campus tools" }).getByRole("button", { name, exact: true }).click(); }
async function ask(page: Page, text: string) { const input = page.getByRole("textbox", { name: "Message Compass" }); await input.fill(text); await input.press("Enter"); }
test("inline assignments follow filter", async ({ page }) => {
  await open(page, "Assignments"); const tool = page.getByRole("region", { name: "Assignments in chat" });
  await tool.getByRole("tab", { name: "Done", exact: true }).click(); await ask(page, "Which assignments are these?");
  await expect(page.getByText(/The current view shows 1 assignment: Mini Project Proposal/)).toBeVisible();
});
test("inline timetable follows day and week", async ({ page }) => {
  await open(page, "Timetable"); const tool = page.getByRole("region", { name: "Timetable in chat" });
  await tool.getByRole("tab", { name: /Fri/ }).click(); await ask(page, "What classes are on this day?");
  await expect(page.getByText(/The timetable is showing Friday/)).toBeVisible();
  await tool.getByRole("tab", { name: "Week", exact: true }).click(); await ask(page, "What day is this?");
  await expect(page.getByText("The current view is the weekly timetable.")).toBeVisible();
});
test("inline map tracks and clears destination", async ({ page }) => {
  await open(page, "Campus map"); const tool = page.getByRole("region", { name: "Campus map in chat" });
  await tool.getByRole("textbox", { name: "Search campus" }).fill("A2-305"); await tool.getByRole("button", { name: /A2-305, Seminar Room 305/ }).click();
  await ask(page, "Which floor is this?"); await expect(page.getByText(/A2-305 is in .*Floor 3/)).toBeVisible();
  await tool.getByRole("button", { name: "Reset view" }).click(); await ask(page, "Which floor is this?");
  await expect(page.getByText(/No campus destination is selected/)).toBeVisible();
});
test("inline library selection requires confirmation", async ({ page }) => {
  await open(page, "Bookings"); const tool = page.getByRole("region", { name: "Bookings in chat" });
  const option = tool.getByRole("button", { name: /, available$/ }).first(); const name = await option.getAttribute("aria-label"); await option.click();
  await expect(tool.getByRole("button", { name: "Confirm booking" })).toBeEnabled(); await ask(page, "Where is this room?");
  await expect(page.getByText(new RegExp("The currently selected room is " + name!.split(",")[0]))).toBeVisible();
  await expect(tool.getByText("Booked in this browser", { exact: true })).toHaveCount(0);
  await tool.getByRole("button", { name: "Choose another room" }).click(); await ask(page, "Where is this room?");
  await expect(page.getByText(/No room and time slot is selected/)).toBeVisible();
});
