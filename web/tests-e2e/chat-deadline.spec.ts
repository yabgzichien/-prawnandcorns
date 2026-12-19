import { expect, test, type Page } from "@playwright/test";

function chat(page: Page) {
  return page.getByRole("dialog", { name: "Compass assistant" })
    .or(page.getByRole("complementary", { name: "Compass assistant" }));
}
async function openChat(page: Page) {
  if (!(await chat(page).isVisible())) await page.keyboard.press("ControlOrMeta+k");
  await expect(chat(page)).toBeVisible();
}
async function connectDemoMoodle(page: Page) {
  await page.goto("/connections");
  const moodle = page.getByRole("region", { name: "Moodle" });
  await moodle.getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(moodle.getByText(/Last read at/)).toBeVisible();
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  await openChat(page);
}
test.beforeEach(async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.route("**/api/agent", route => {
    expect(route.request().method()).toEqual("GET");
    return route.fulfill({ json: { configured: false } });
  });
});
test("idle chat offers one deadline without sending a message and opens the actual review on click", async ({ page }) => {
  await connectDemoMoodle(page);
  const panel = chat(page);
  const suggestion = panel.getByRole("region", { name: "Deadline to check" });
  await expect(suggestion).toContainText("Lab 6: Loops & Arrays");
  await expect(suggestion).toContainText("Due today at 23:59 MYT");
  await expect(panel.locator("[data-agent-response]")).toHaveCount(0);
  await panel.getByRole("textbox", { name: "Message Compass" }).fill("my draft");
  await expect(suggestion).toHaveCount(0);
  await panel.getByRole("textbox", { name: "Message Compass" }).clear();
  await suggestion.getByRole("button", { name: "Review today’s deadlines" }).click();
  await expect(panel.getByRole("region", { name: "Assignments due today" })).toBeVisible();
});

test("deadline entry stays quiet without Moodle and remembers dismissal after reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto("/");
  await openChat(page);
  const suggestion = chat(page).getByRole("region", { name: "Deadline to check" });
  await expect(suggestion).toHaveCount(0);
  await connectDemoMoodle(page);
  await expect(suggestion).toBeVisible();
  const hide = suggestion.getByRole("button", { name: "Hide this deadline suggestion" });
  await hide.focus();
  await page.keyboard.press("Enter");
  await expect(suggestion).toHaveCount(0);
  await expect(chat(page).getByRole("group", { name: "Quick tasks" }).getByRole("button").first()).toBeFocused();
  await page.reload();
  await openChat(page);
  await expect(suggestion).toHaveCount(0);
  await expect(chat(page).locator("[data-agent-response]")).toHaveCount(0);
});
