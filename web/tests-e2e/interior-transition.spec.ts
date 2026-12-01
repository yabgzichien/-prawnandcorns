import { test, expect } from "@playwright/test";

test.use({
  viewport: { width: 1280, height: 800 },
  channel: "chromium",
  launchOptions: process.platform === "darwin" ? { args: ["--use-angle=metal"] } : {},
});
test("3D room entry fades back to the original campus view", async ({ page, context }) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await context.addInitScript(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 4 }));
  await page.goto("/hub?section=map&view=3d&focus=A2-203&perf=0");
  const scene = page.locator('[data-map-layer="3d"]');
  await expect(scene).toHaveAttribute("aria-hidden", "false", { timeout: 35_000 });
  await expect(scene.locator("canvas")).toBeVisible();
  const open = page.getByRole("button", { name: "View A2-203 inside" });
  await open.click();
  const viewer = page.locator('section[aria-label="Inside Block A2"]');
  await expect(viewer).toHaveCSS("opacity", "1", { timeout: 25_000 });
  const samples = await viewer.evaluate((section) => {
    const back = section.querySelector<HTMLButtonElement>('button[aria-label="Back to the campus map"]');
    if (!back) throw new Error("Missing back button");
    back.click();
    const frames: number[] = [];
    return new Promise<number[]>((resolve) => {
      const deadline = performance.now() + 4000;
      const sample = () => {
        if (!section.isConnected || performance.now() >= deadline) return resolve(frames);
        frames.push(Number(getComputedStyle(section).opacity));
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
  });
  expect(samples.some((opacity) => opacity > 0 && opacity < 1)).toBe(true);
  await expect(viewer).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("the compact mobile Inside action works with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/hub?section=map&focus=A2-203");
  const place = page.getByRole("region", { name: "Selected place" });
  const open = place.getByRole("button", { name: "View A2-203 inside" });
  await open.click();
  const viewer = page.getByRole("region", { name: "Inside Block A2" });
  await expect(viewer.getByRole("button", { name: "Back to the campus map" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(open).toBeFocused();
});
