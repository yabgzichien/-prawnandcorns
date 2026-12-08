import { test, expect } from "@playwright/test";

test("briefing cards open independent content dialogs", async ({ page }) => {
  await page.goto("/today");
  for (const title of ["Next Class", "Deadlines", "To-do", "Smart Breaks", "Study Planner"]) {
    const card = page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: new RegExp(`^${title}$`) }) });
    await card.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    const viewport = page.viewportSize()!;
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x + box!.width / 2 - viewport.width / 2)).toBeLessThan(3);
    expect(Math.abs(box!.y + box!.height / 2 - viewport.height / 2)).toBeLessThan(3);
    await expect(dialog).toHaveCSS("background-color", "rgb(250, 247, 237)");
    await expect(dialog.getByRole("heading", { name: title === "Next Class" ? "Today's schedule" : title, exact: true })).toBeVisible();
    await expect(page.locator('[data-assistant-mode="side"], [data-assistant-mode="fullscreen"]')).toHaveCount(0);
    if (title === "To-do") for (const category of ["Study", "Activities", "Personal"]) await expect(dialog.getByRole("heading", { name: category, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(card).toBeFocused();
  }
});
