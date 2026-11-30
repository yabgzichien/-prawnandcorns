import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 834]) {
  test(`CCC-style bottom nav stays anchored at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const nav = page.locator(".compass-bottom-nav");
    await expect(nav).toBeVisible();
    await expect(nav).toHaveCSS("position", "fixed");
    const before = (await nav.boundingBox())!;
    expect(844 - before.y - before.height).toBeCloseTo(4, 0);
    expect(before.width).toBeLessThanOrEqual(366);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
    expect((await nav.boundingBox())!.y).toBeCloseTo(before.y, 0);
    await nav.getByRole("link", { name: "Student hub" }).click();
    await expect(page).toHaveURL(/\/hub/);
    await expect(nav.locator(".compass-bottom-nav-inner")).toHaveAttribute("data-active-tab", "1");
    await page.setViewportSize({ width, height: 650 });
    await expect.poll(async () => { const b = (await nav.boundingBox())!; return Math.round(650-b.y-b.height); }).toBe(4);
    await expect(nav.getByRole("link")).toHaveCount(4);
    await expect(nav.getByRole("button")).toHaveCount(0);
    const fab = page.locator(".compass-ask-fab");
    await expect(fab).toBeVisible();
    const bounds = (await fab.boundingBox())!;
    expect(bounds.y + bounds.height).toBeLessThan((await nav.boundingBox())!.y);
    await fab.click();
    await expect(page.getByRole("dialog", { name: "Compass assistant" })).toBeVisible();
    await page.getByRole("button", { name: "Close assistant" }).click();
    await expect(nav).toBeVisible();
    await expect(nav.locator(".compass-bottom-nav-inner")).toHaveAttribute("data-active-tab", "1");
    await nav.getByRole("link", { name: "More" }).click();
    await expect(page).toHaveURL(/\/more$/);
    await expect(page.getByRole("heading", { name: "More", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "More" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator(".compass-ask-fab")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/hub/);
  });
}
