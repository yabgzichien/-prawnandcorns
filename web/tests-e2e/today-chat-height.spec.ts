import { expect, test } from "@playwright/test";

test("Today chat composer remains anchored during rapid scrolling and resize", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chat = page.locator("#today-chat");
  const composer = chat.locator("[data-chat-composer]");
  await expect(composer).toBeVisible();
  await expect.poll(async () => Math.abs(900 - (await chat.boundingBox())!.y - (await chat.boundingBox())!.height - 16)).toBeLessThan(3);
  // Deterministically create overflow in both scrollports without modifying app state.
  await page.evaluate(() => {
    for (const selector of [".today-dashboard", "[data-chat-scroll]"]) {
      const filler = document.createElement("div");
      filler.style.height = "2000px";
      document.querySelector(selector)!.append(filler);
    }
  });
  for (const selector of [".today-dashboard", "[data-chat-scroll]"]) {
    const scrollport = page.locator(selector);
    await expect(scrollport).toHaveCSS("scrollbar-width", "none");
    expect(await scrollport.evaluate(el => {
      el.scrollTop = 200;
      return el.scrollTop;
    })).toBeGreaterThan(0);
  }
  const samples = await page.evaluate(async () => {
    const footer = document.querySelector("[data-chat-composer]")!;
    const chat = document.querySelector("#today-chat")!;
    const start = footer.getBoundingClientRect().bottom;
    const result = [];
    for (const y of [400, 5, 900, 20, 1200, 0]) {
      for (const selector of [".today-dashboard", "[data-chat-scroll]"]) {
        document.querySelector(selector)!.scrollTo({ top: y, behavior: "instant" });
      }
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      result.push({ delta: Math.abs(footer.getBoundingClientRect().bottom - start), gap: innerHeight - chat.getBoundingClientRect().bottom });
    }
    return result;
  });
  for (const sample of samples) {
    expect(sample.delta).toBeLessThan(2);
    expect(Math.abs(sample.gap - 16)).toBeLessThan(3);
  }
  await page.setViewportSize({ width: 1440, height: 760 });
  await expect.poll(async () => {
    const box = (await chat.boundingBox())!;
    return Math.abs(760 - box.y - box.height - 16);
  }).toBeLessThan(3);
  await expect(composer).toBeInViewport();
  await expect(page.getByRole("separator", { name: "Ask Compass width" })).not.toHaveAttribute("title", /.+/);
});

test("nested scrollport keeps the Today chat pinned without document scrolling", async ({ page }) => {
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
  // Today keeps a fixed viewport (only the messages and the dashboard scroll), so the chat keeps its height.
  expect(Math.abs((await read()).height - start.height)).toBeLessThan(3);
  await page.setViewportSize({ width: 1568, height: 760 });
  await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
  await page.evaluate(() => document.querySelector(".app-shell")!.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(async () => Math.abs((await read()).gap - 16)).toBeLessThan(3);
});
