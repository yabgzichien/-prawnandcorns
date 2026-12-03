import { expect, test } from "@playwright/test";

test("sticky chat fills the available viewport as Today scrolls", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chat = page.locator("#today-chat");
  await expect(chat).toBeVisible();
  for (const scroll of [0, 100, 450, 800, 5000]) {
    await page.evaluate(y => window.scrollTo(0, y), scroll);
    await expect.poll(async () => {
      const box = await chat.boundingBox();
      return Math.abs(900 - (box!.y + box!.height) - 16);
    }).toBeLessThan(3);
  }
  await expect(page.getByRole("separator", { name: "Ask Compass width" })).not.toHaveAttribute("title", /.+/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 1440, height: 1200 });
  await expect.poll(async () => {
    const b = await chat.boundingBox();
    return Math.abs(1200 - (b!.y + b!.height) - 16);
  }).toBeLessThan(3);
});

test("nested scrollport expands sticky chat without document scrolling", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference", colorScheme: "dark" });
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false } }));
  await page.setViewportSize({ width: 1568, height: 930 });
  await page.goto("/");
  const chat = page.locator("#today-chat");
  await expect(chat).toBeVisible();
  await page.evaluate(() => {
    const shell = document.querySelector<HTMLElement>(".app-shell")!;
    shell.style.height = "100dvh";
    shell.style.overflowY = "auto";
    document.documentElement.style.overflow = "hidden";
  });
  const read = () => chat.evaluate(el => {
    const box = el.getBoundingClientRect();
    const dialog = el.querySelector("dialog")!.getBoundingClientRect();
    return { gap: innerHeight - box.bottom, top: box.top, height: box.height, dialogGap: box.bottom - dialog.bottom };
  });
  await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
  const start = await read();
  for (const y of [80, 400, 800, 5000]) {
    await page.evaluate(y => document.querySelector(".app-shell")!.scrollTo({ top: y, behavior: "instant" }), y);
    await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
    expect((await read()).dialogGap).toBeLessThan(3);
  }
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect((await read()).height).toBeGreaterThan(start.height + 40);
  await page.setViewportSize({ width: 1568, height: 760 });
  await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
  await page.evaluate(() => document.querySelector(".app-shell")!.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
});
