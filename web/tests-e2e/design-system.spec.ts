import { expect, test } from "@playwright/test";

const services = [
  { name: "Timetable", section: "timetable" },
  { name: "Assignments", section: "assignments" },
  { name: "Campus map", section: "map" },
  { name: "Courses", section: "courses" },
  { name: "Clubs & events", section: "clubs" },
  { name: "Finance", section: "finance" },
  { name: "Bookings", section: "bookings" },
  { name: "Help desk", section: "helpdesk" },
  { name: "GE planner", section: "electives" },
];

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`shared headers and campus workspaces fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/hub", "/assignments", "/courses", "/timetable", "/finance", "/clubs", "/library", "/map", "/mail", "/helpdesk", "/connections", "/hub?section=electives", "/hub?section=events"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await expect(page.locator("main")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), route).toBeLessThanOrEqual(width);
    }
  });
}

test("the assistant lists every campus tool, and each opens inside the chat with the others still in reach", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/hub", { waitUntil: "networkidle" });
  const home = new URL("/", page.url()).href;
  await expect(page).toHaveURL(home);
  const tools = page.getByRole("navigation", { name: "Campus tools" });
  // The empty phone chat features three tools; opening one puts every campus tool in the bar.
  await expect(tools.getByRole("button")).toHaveCount(3);
  await tools.getByRole("button", { name: "Timetable", exact: true }).click();
  await expect(tools.getByRole("button")).toHaveCount(9);
  for (const service of services) {
    await tools.getByRole("button", { name: service.name, exact: true }).click();
    await expect(page.locator(`[data-tool-card="${service.section}"]`).last()).toBeVisible();
    await expect(page).toHaveURL(home);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), service.name).toBeLessThanOrEqual(390);
    // the tools stay in a bar above the chat, with the open one marked
    await expect(tools.getByRole("button", { name: service.name, exact: true })).toHaveAttribute("aria-current", "true");
  }
});
