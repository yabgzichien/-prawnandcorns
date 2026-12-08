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
  // More is a sheet on phones; its Settings link opens the /more page with the install guide.
  await page.locator(".compass-bottom-nav").getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "More" }).getByRole("link", { name: "Settings" }).click();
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
  // Try again reopens Compass; on a phone the root is the chat itself.
  await expect(page.getByLabel("Compass assistant", { exact: true }).getByRole("textbox", { name: "Message Compass" })).toBeVisible();
});

for (const [width, height] of [[320,568],[375,812],[390,844],[430,932],[744,1133],[768,1024],[834,1194],[1024,768],[1194,834],[1280,800],[1440,900],[1920,1080]]) {
  test(`adaptive shell and assistant at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/", { waitUntil: "networkidle" });
    // Phones and tablets use the bottom tab bar; desktop uses the header navigation. The root shows the chat on
    // every width (full screen below 1024 px, an inline panel next to Today above it).
    const nav = page.locator(".compass-bottom-nav");
    const header = page.locator("header").filter({ has: page.getByRole("navigation", { name: "Primary" }) });
    if (width < 1024) {
      await expect(nav).toBeVisible();
      await expect(header).toBeHidden();
    } else {
      await expect(nav).toBeHidden();
      await expect(header).toBeVisible();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    await expect(chat).toBeVisible();
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeInViewport();
    await input.fill("When is my next class?");
    await expect(chat.getByRole("button", { name: "Send", exact: true })).toBeInViewport();
    const bounds = (await chat.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(-1);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width + 1);
  });
}
