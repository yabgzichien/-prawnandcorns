import { test, expect } from "@playwright/test";

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`demo data disclosure is available at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const badge = page.getByText("Demo data", { exact: true }).filter({ visible: true });
    await expect(badge).toHaveCount(1);
    await badge.focus();
    await page.keyboard.press("Enter");
    const explanation = badge.locator("..").getByText(/Student and academic data are fictional/);
    await expect(explanation).toBeVisible();
    await expect(explanation).toContainText("not connected to real Moodle");
    await page.keyboard.press("Escape");
    await expect(explanation).toBeHidden();
    await page.goto("/connections");
    await expect(page.getByText("Demo data", { exact: true }).filter({ visible: true })).toHaveCount(1);
    await expect(page.getByText(/invented demo data/i).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("the disclosure remains available in the full-screen assistant", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const badge = assistant.getByText("Demo data", { exact: true });
  await expect(badge).toBeVisible();
  await badge.click();
  const explanation = assistant.getByText(/Student and academic data are fictional/);
  await expect(explanation).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(explanation).toBeHidden();
  await expect(assistant).toBeVisible();
});
