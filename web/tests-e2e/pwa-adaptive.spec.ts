import { expect, test } from "@playwright/test";

test("Compass manifest, icons, installation guide and offline fallback", async ({ page, context, request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBeTruthy();
  const data = await manifest.json();
  expect(data).toMatchObject({ id: "/", start_url: "/", display: "standalone", name: "XMUM Compass" });
  expect(data.icons).toHaveLength(3);
  for (const icon of data.icons) {
    const image = await request.get(icon.src);
    expect(image.ok()).toBeTruthy();
    expect(image.headers()["content-type"]).toContain("image/png");
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest");
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute("href", "/brand/pwa/apple-touch-icon.png");
  await page.getByRole("link", { name: "More", exact: true }).click();
  const more = page.locator("main");
  await expect(page).toHaveURL(/\/more$/);
  await expect(more.getByRole("button", { name: "Install Compass" })).toBeVisible();
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBeTruthy();
  const keys = await page.evaluate(async () => (await (await caches.open("xmum-compass-offline-v1")).keys()).map(r => new URL(r.url).pathname).sort());
  expect(keys).toEqual(["/brand/pwa/icon-192.png", "/offline.html"]);
  await context.setOffline(true);
  await page.goto("/hub");
  await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("button", { name: "Ask Compass", exact: true })).toBeVisible();
});

for (const [width, height] of [[320,568],[375,812],[390,844],[430,932],[744,1133],[768,1024],[834,1194],[1024,768],[1194,834],[1280,800],[1440,900],[1920,1080]]) {
  test(`adaptive shell and assistant at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/", { waitUntil: "networkidle" });
    const nav = page.locator(".mobile-primary-nav");
    const sidebar = page.locator(".app-sidebar");
    if (width < 1024) {
      await expect(nav).toBeVisible();
      await expect(sidebar).toBeHidden();
    } else {
      await expect(nav).toBeHidden();
      await expect(sidebar).toBeVisible();
      await expect(page.locator(".app-shell")).toHaveClass(width < 1280 ? /is-sidebar-collapsed/ : /^(?!.*is-sidebar-collapsed)/);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const chat = page.getByRole("dialog", { name: "Compass assistant" });
    await expect(chat).toBeVisible();
    await expect(chat.getByRole("textbox", { name: "Message Compass" })).toBeVisible();
    await expect(chat.getByRole("button", { name: "Explore tools" })).toBeInViewport();
    await expect(chat.getByRole("button", { name: "Send", exact: true })).toBeInViewport();
    const bounds = (await chat.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(-1);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
    expect(bounds.height).toBeLessThanOrEqual(height + 1);
    await chat.getByRole("button", { name: "Close assistant" }).click();
    await expect(chat).toHaveCount(0);
  });
}
