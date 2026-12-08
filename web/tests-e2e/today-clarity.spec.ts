import { expect, test } from "@playwright/test";

test("appearance overrides system, persists across reload and navigation, then returns to system", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByRole("combobox", { name: "Appearance" })).toHaveCount(0);
  await page.goto("/more", { waitUntil: "networkidle" });
  const appearance = page.getByRole("combobox", { name: "Appearance" });
  const root = page.locator("html");
  await expect(appearance).toHaveValue("system");
  await expect(root).toHaveCSS("color-scheme", "dark");
  await appearance.selectOption("light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.reload({ waitUntil: "networkidle" });
  await expect(appearance).toHaveValue("light");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.goto("/hub?section=map");
  await expect(root).toHaveCSS("color-scheme", "light");
  await page.goto("/more", { waitUntil: "networkidle" });
  await appearance.selectOption("dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveCSS("color-scheme", "dark");
  await appearance.selectOption("system");
  // System leaves both schemes available and lets the browser follow the device.
  await expect(root).toHaveCSS("color-scheme", "light dark");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveCSS("color-scheme", "dark");
});

test("compact updates reveal only the selected item and leave AI explanation optional", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/briefing", route => {
    requests++;
    return route.fulfill({ json: { configured: false } });
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const brief = page.getByRole("region", { name: "Daily briefing" });
  // The update counts sit inside Why & details.
  await brief.getByRole("button", { name: "Why & details" }).click();
  await brief.getByRole("button", { name: /1 cancelled class/ }).click();
  const updates = brief.getByRole("region", { name: "Schedule updates" });
  await expect(updates).toContainText("MAT1101 Tutorial");
  await expect(updates.getByText("Make-up class", { exact: true })).toBeHidden();
  await updates.locator("summary").filter({ hasText: "MAT1101 Tutorial" }).click();
  await expect(updates.getByText("Make-up class", { exact: true })).toBeVisible();
  await expect(updates.getByText("A2-104", { exact: true })).toBeVisible();
  await expect(brief.getByRole("region", { name: "Briefing details" })).toBeVisible();
  expect(requests).toBe(0);
  await expect(brief.getByText("Deterministic brief")).toHaveCount(0);
});

test("mobile Today agenda is accessible and fits the screen", async ({ page }) => {
  // Today now holds only the Daily briefing and the Master calendar. On phones it lives at /today.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today", { waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Daily briefing" })).toBeVisible();
  const calendar = page.getByRole("region", { name: "Master calendar" });
  await expect(calendar.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
  await calendar.getByRole("tab", { name: "To-do" }).click();
  await expect(calendar.getByRole("tab", { name: "To-do" })).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
