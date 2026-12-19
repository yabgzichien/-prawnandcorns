import { existsSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.skip(!existsSync("public/local-tour/viewer.html") || process.env.TEST_LOCAL_TOUR !== "1", "Local demo assets and dev server required");
test.use({ channel: "chromium" });
for (const [place, name, scene, width] of [
  ["CANTEEN", "D6 front", 0, 1366], ["A3", "A3 library entrance", 8, 390],
  ["LY3", "LY3 front", 4, 1366], ["B1", "B1 cafeteria", 6, 320],
  ["TRACK", "Track and Field", 35, 1366], ["", "campus overview", 7, 1366],
] as const) {
  test.describe(`360 preview for ${place}`, () => {
    test.use({ hasTouch: width < 600, isMobile: width < 600 });
    test("opens and restores the map", async ({ page }, info) => {
      const images: string[] = [];
      page.on("request", r => { if (r.url().includes("/local-tour/") && r.url().endsWith(".jpg")) images.push(r.url()); });
      await page.setViewportSize({ width, height: width < 600 ? 844 : 768 });
      if (width === 320) await page.addInitScript(() => {
        // Exercise the Quick Look button footprint without launching native AR.
        Object.defineProperty(navigator, "userAgent", { value: "iPhone" });
        const supports = DOMTokenList.prototype.supports;
        DOMTokenList.prototype.supports = function(token) {
          return token === "ar" || supports.call(this, token);
        };
      });
      await page.goto(place ? "/map?focus=" + place : "/map");
      const open = page.getByRole("button", { name: `Preview ${name} in 360°` });
      await expect(open).toBeVisible({timeout:12000});
      await expect(page.locator("[data-map-toolbar]").first().evaluate(el => el.scrollWidth <= el.clientWidth)).resolves.toBe(true);
      if (width === 320) {
        const ar = page.getByLabel(/View campus in AR/);
        await expect(ar).toBeVisible();
        const bounds = await ar.boundingBox();
        const options = await page.getByLabel("Map options", {exact:true}).boundingBox();
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(options!.x);
      }
      expect(images).toHaveLength(0);
      await page.screenshot({path:info.outputPath("map.png")});
      if (width < 600) await open.tap(); else await open.click();
      const frame = page.frameLocator('iframe[title="XMUM panoramic tour"]');
      await expect(frame.locator("#status")).toBeHidden();
      await expect.poll(() => images.length).toBe(1);
      expect(images[0]).toMatch("/local-tour/" + scene + ".jpg");
      await expect(frame.locator("#status")).toHaveAttribute("hidden", "");
      await page.waitForTimeout(450);
      await page.screenshot({path:info.outputPath("tour.png")});
      if (scene === 7) {
        await frame.locator("#landmarks").selectOption("2");
        await frame.locator(".land.selected span").click();
        await frame.locator("#aerialBack").click();
        await expect(frame.locator("#aerialBack")).toBeHidden();
      }
      if (scene === 0) {
        await frame.locator('[data-to="1"]').click();
        await expect.poll(() => images.length).toBe(2);
        await page.keyboard.press("Escape");
      } else await page.getByRole("button", {name:"Back to map"}).click();
      await expect(page.locator('iframe[title="XMUM panoramic tour"]')).toHaveCount(0);
      await expect(open).toBeVisible();
    });
  });
}
