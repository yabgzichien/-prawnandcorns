import { expect, test } from "@playwright/test";

const services = [
  { name: "Timetable", section: "timetable" },
  { name: "Assignments", section: "assignments" },
  { name: "Campus map", section: "map" },
  { name: "Courses", section: "courses" },
  { name: "Clubs & events", section: "clubs" },
  { name: "Finance", section: "finance" },
  { name: "Bookings", section: "library" },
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

test("compact hub exposes every service and preserves section selection", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/hub", { waitUntil: "networkidle" });
  const grid = page.locator(".hub-grid");
  await expect(grid.locator(".hub-tile")).toHaveCount(9);
  await expect(grid.locator(".hub-tile").first()).toHaveCSS("grid-template-columns", /40px .* 24px/);
  for (const tile of await grid.locator(".hub-tile").all()) {
    const bounds = (await tile.boundingBox())!;
    const copy = (await tile.locator(".hub-tile-copy").boundingBox())!;
    expect(bounds.height).toBeLessThanOrEqual(120);
    expect(copy.width).toBeGreaterThan(200);
  }
  for (const service of services) {
    await grid.getByRole("button", { name: new RegExp("^" + service.name.replace(/[.*+?^$()|[\]\\]/g, "\\$&")) }).click();
    await expect(page).toHaveURL(new RegExp("section=" + service.section));
    const selected = page.locator('.hub-nav-item[aria-pressed="true"]');
    await expect(selected).toContainText(service.name);
    await page.getByRole("button", { name: "Collapse selected section" }).click();
    await expect(grid).toBeVisible();
  }
});
