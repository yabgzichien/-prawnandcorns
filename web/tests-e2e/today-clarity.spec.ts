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
  await expect(root).toHaveCSS("color-scheme", "light");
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
  await brief.getByRole("button", { name: /1 cancelled class/ }).click();
  const updates = brief.getByRole("region", { name: "Schedule updates" });
  await expect(updates).toContainText("MAT1101 Tutorial");
  await expect(updates.getByText("Make-up class", { exact: true })).toBeHidden();
  await updates.locator("summary").filter({ hasText: "MAT1101 Tutorial" }).click();
  await expect(updates.getByText("Make-up class", { exact: true })).toBeVisible();
  await expect(updates.getByText("A2-104", { exact: true })).toBeVisible();
  await brief.getByRole("button", { name: "Why & details" }).click();
  await expect(brief.getByRole("region", { name: "Briefing details" })).toBeVisible();
  expect(requests).toBe(0);
  await expect(brief.getByText("Deterministic brief")).toHaveCount(0);
});

test("quiet widgets, individual notice disclosure and mobile agenda are accessible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const key = "xmum-compass:v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.widgets = ["calendar","alerts","attention","clubs","find","fees","progress","plans"].map(id => ({ id, hidden: false }));
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto("/", { waitUntil: "networkidle" });
  const calendar = page.getByRole("region", { name: "Master calendar" });
  await expect(calendar.getByRole("tab", { name: "Today" })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".home-widget-art")).toHaveCount(4);
  for (const id of ["calendar", "alerts", "attention", "plans"]) {
    await expect(page.locator(`[data-widget="${id}"] .home-widget-art`)).toHaveCount(0);
  }
  for (const [theme, factor] of [["light", 1], ["dark", .5]] as const) {
    await page.goto("/more", { waitUntil: "networkidle" });
    await page.getByRole("combobox", { name: "Appearance" }).selectOption(theme);
    await page.goto("/", { waitUntil: "networkidle" });
    for (const [id, opacity] of [["fees", .07], ["progress", .07], ["clubs", .12], ["find", .06]] as const) {
      const art = page.locator(`[data-widget="${id}"] .home-widget-art`);
      await expect(art).toHaveAttribute("aria-hidden", "true");
      await expect(art).toHaveCSS("opacity", String(opacity * factor));
      await expect(art).toHaveCSS("pointer-events", "none");
    }
  }
  const alerts = page.getByRole("region", { name: "Class changes", exact: true });
  const room = alerts.locator("summary").filter({ hasText: "CST1101 Lab" });
  await expect(room).toContainText("A5-L1");
  await expect(room).toContainText("A5-L2");
  await room.focus();
  await room.press("Enter");
  await expect(alerts.getByText(/equipment servicing/)).toBeVisible();
  await expect(page.getByRole("region", { name: "My plans" }).getByRole("button", { name: "Plan study time" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
