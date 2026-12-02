import { expect, test } from "@playwright/test";

test("customise highlights widgets without continuous motion and supports keyboard reordering", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Customise" }).click();
  const panel = page.getByRole("dialog", { name: "Customise dashboard" });
  const layout = page.locator(".today-focus-layout");
  await expect(layout).toHaveAttribute("data-customising", "true");
  await expect(page.locator('[data-widget="calendar"]')).toHaveCSS("outline-style", "dashed");
  await expect(page.locator('[data-widget="calendar"]')).toHaveCSS("animation-name", "none");
  const handles = panel.getByRole("button", { name: /^Reorder / });
  const order = await handles.evaluateAll(es => es.map(e => e.getAttribute("aria-label")));
  expect(order.length).toBeGreaterThan(1);
  await handles.nth(1).focus();
  await handles.nth(1).press("ArrowUp");
  await expect.poll(() => handles.evaluateAll(es => es.map(e => e.getAttribute("aria-label")))).toEqual([order[1], order[0], ...order.slice(2)]);
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel).toHaveCount(0);
  await expect(layout).not.toHaveAttribute("data-customising", "true");
  await expect(page.locator('[data-widget="calendar"]')).not.toHaveCSS("outline-style", "dashed");
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Customise" }).click();
  await expect.poll(() => handles.evaluateAll(es => es.map(e => e.getAttribute("aria-label")))).toEqual([order[1], order[0], ...order.slice(2)]);
});
