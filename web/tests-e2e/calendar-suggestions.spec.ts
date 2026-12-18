import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1440]) {
  test(`calendar suggestions change only the draft and support undo at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto("/today", { waitUntil: "networkidle" });
    const calendar = page.locator('details[data-widget="calendar"]');
    if (!(await calendar.evaluate((el) => el.hasAttribute("open")))) {
      await calendar.locator(":scope > summary").click();
    }
    await calendar.getByRole("button", { name: "Add to calendar or to-do" }).click();
    const dialog = page.getByRole("dialog", { name: "Add to calendar" });
    const start = dialog.getByLabel("Starts");
    const end = dialog.getByLabel("Ends");
    await dialog.getByLabel("Title").fill("Club meeting");
    await dialog.getByLabel("Date", { exact: true }).fill("2026-11-24");
    await start.fill("14:30");
    await end.fill("15:30");
    const options = dialog.getByRole("group", { name: "Compass suggests" });
    await expect(options.getByRole("button")).toHaveCount(2);
    const later = options.getByRole("button", { name: "Use 16:00 to 17:00" });
    await expect.poll(() => later.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await later.press("Enter");
    await expect(start).toHaveValue("16:00");
    await expect(end).toHaveValue("17:00");
    const undo = dialog.getByRole("button", { name: "Undo", exact: true });
    await expect(undo).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(start).toBeFocused();
    await expect(start).toHaveValue("14:30");
    await expect(end).toHaveValue("15:30");
    await expect(options).toBeVisible();
    await options.getByRole("button", { name: "Use 13:00 to 14:00" }).click();
    await start.fill("12:30");
    await expect(undo).toHaveCount(0);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").personalEvents ?? [])).toEqual([]);
  });
}
