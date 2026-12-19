import { expect, test } from "@playwright/test";

test("unsupported spatial capability leaves the walking map available without requesting a session", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "xr", { value: {
    isSessionSupported: async () => false,
    requestSession: async () => { throw new Error("Unexpected request"); },
  }}));
  await page.goto("/map/spatial-lab");
  await expect(page.getByRole("heading", { name: "Spatial AR lab" })).toBeVisible();
  await expect(page.getByText("Immersive AR is unavailable in this browser.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start spatial experiment" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Use walking map instead" })).toHaveAttribute("href", "/hub?section=map");
});

test("session is requested only on explicit start and permission failure is recoverable", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "xr", { value: {
    isSessionSupported: async () => true,
    requestSession: async (mode: string, options: XRSessionInit) => {
      document.documentElement.dataset.xrRequests = String(Number(document.documentElement.dataset.xrRequests ?? 0) + 1);
      document.documentElement.dataset.xrMode = mode;
      document.documentElement.dataset.xrFeatures = options.requiredFeatures?.join(",");
      throw new DOMException("Denied", "NotAllowedError");
    },
  }}));
  await page.goto("/map/spatial-lab");
  const start = page.getByRole("button", { name: "Start spatial experiment" });
  await expect(start).toBeEnabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-xr-requests", /./);
  await start.click();
  await expect(page.getByRole("alert").filter({ hasText: "Spatial AR could not start" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-xr-mode", "immersive-ar");
  await expect(page.locator("html")).toHaveAttribute("data-xr-features", "hit-test,dom-overlay");
  await expect(start).toBeEnabled();
});
