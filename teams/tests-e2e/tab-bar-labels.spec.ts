import { expect, test, type Page } from "@playwright/test";

/**
 * Each phone tab label sits on one line inside its own tab, and the tabs keep their full accessible names.
 * A label too long for its tab (Compass at 200% text) is cut short with an ellipsis instead of running into the next tab.
 */
async function labelFit(page: Page) {
  return page.locator(".compass-bottom-nav [data-tab-label]").evaluateAll((labels) => labels.map((label) => {
    const tab = label.closest("a")!.getBoundingClientRect();
    const box = label.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(label);
    const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
    const clipped = getComputedStyle(label).overflowX !== "visible" || label.scrollWidth <= label.clientWidth;
    return { text: label.textContent, lines, inside: clipped && box.left >= tab.left - 0.5 && box.right <= tab.right + 0.5 };
  }));
}

for (const textSize of [100, 200]) {
  test(`phone tab labels stay on one line inside their tabs at 320px with ${textSize}% text`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.route("**/api/agent", (r) => r.fulfill({ json: { configured: false } }));
    await page.route("**/api/briefing", (r) => r.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.goto("/mail", { waitUntil: "networkidle" });
    if (textSize === 200) await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const nav = page.locator(".compass-bottom-nav");
    await expect(nav).toBeVisible();
    for (const name of ["Compass", "Today", "Mail assistant"]) await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Mail assistant", exact: true })).toHaveAttribute("aria-current", "page");
    const fit = await labelFit(page);
    expect(fit).toHaveLength(3);
    for (const label of fit) {
      expect(label.lines, `${label.text} wraps`).toBe(1);
      expect(label.inside, `${label.text} spills out of its tab`).toBe(true);
    }
    if (textSize === 100) expect(fit.map((l) => l.text)).toEqual(["Compass", "Today", "Mail"]);
  });
}
