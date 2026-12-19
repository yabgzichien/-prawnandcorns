import { expect, test } from "@playwright/test";
import { showTodayCards } from "./support";

for (const width of [1360, 390]) {
  test(`Today keeps both blocks with a saved layout at ${width}px`, async ({ page, context }) => {
    await showTodayCards(context);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(width < 1024 ? "/today" : "/");
    await page.reload();
    const dashboard = page.locator(".home-view");
    await expect(dashboard.locator(":scope > section")).toHaveCount(2);
    await expect(dashboard.getByRole("heading", {name:"Daily briefing"})).toBeVisible();
    await dashboard.locator('details[data-widget="calendar"] > summary').click();
    const calendar = dashboard.locator('details[data-widget="calendar"]');
    await expect(calendar).toBeVisible();
    if (width >= 1024) await expect(page.getByRole("button", { name:"Ask Compass", exact:true })).toBeVisible();
    await expect(dashboard.getByRole("heading", { level: 1 })).toContainText("Alex");
    await expect(dashboard.getByRole("button", { name: "Customise" })).toHaveCount(0);
    await calendar.getByRole("tab", { name: "To-do" }).click();
    await expect(calendar.getByRole("region", { name: "To-do list" })).toBeVisible();
    await calendar.getByRole("tab", { name: "Week" }).click();
    await expect(calendar.getByRole("button", { name: /^Class: MAT1101 Tutorial, .*Cancelled$/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}
