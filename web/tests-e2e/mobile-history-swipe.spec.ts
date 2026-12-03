import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });

test("history follows touch, cancels, opens and closes without replacing the draft", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "CDP touch input requires Chromium");
  await page.goto("/courses", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const toggle = assistant.getByRole("button", { name: "Toggle conversation history" });
  const history = assistant.getByRole("complementary", { name: "Conversation history" });
  const drawer = assistant.locator("[data-history-drawer]");
  const draft = assistant.getByRole("textbox", { name: "Message Compass" });
  await draft.fill("Keep this unsent draft");
  await draft.blur();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0, y = 0) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y, id: 0 }] });
  const main = assistant.locator("[data-chat-main]");
  const left = () => drawer.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left + (el as HTMLElement).offsetWidth);
  const width = await drawer.evaluate(el => (el as HTMLElement).offsetWidth);
  // A mostly vertical gesture and the system edge are not drawer gestures.
  await touch("touchStart", 48, 580);
  await touch("touchMove", 60, 430);
  await touch("touchEnd");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect.poll(left).toBeLessThan(1);
  await touch("touchStart", 8, 580);
  await touch("touchMove", 250, 580);
  await touch("touchEnd");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect.poll(left).toBeLessThan(1);
  // An intentionally short, slow swipe returns to its original state.
  await touch("touchStart", 48, 580);
  await touch("touchMove", 85, 580);
  await page.waitForTimeout(160);
  await touch("touchEnd");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect.poll(left).toBeLessThan(1);
  await touch("touchStart", 48, 580);
  await touch("touchMove", 118, 580);
  await expect.poll(left).toBeCloseTo(64, 0);
  await touch("touchCancel");
  await expect.poll(left).toBeLessThan(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await touch("touchStart", 48, 580);
  await touch("touchMove", 238, 580);
  await expect.poll(left).toBeCloseTo(184, 0);
  await touch("touchEnd");
  await expect(history).toBeVisible();
  await expect.poll(left).toBeCloseTo(width, 0);
  await expect.poll(() => main.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left)).toBeCloseTo(0, 0);
  await expect(history.getByRole("button", { name: "Close conversation history" })).toBeFocused();
  await touch("touchStart", 258, 580);
  await touch("touchMove", 65, 580);
  await touch("touchEnd");
  await expect(history).toHaveCount(0);
  await expect(toggle).toBeFocused();
  await expect(draft).toHaveValue("Keep this unsent draft");
  await toggle.click();
  await expect(history).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
  await expect(assistant).toBeVisible();
});

for (const width of [320, 744]) {
  test(`history controls and reduced motion at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: width === 320 ? "light" : "dark" });
    await page.goto("/courses", { waitUntil: "networkidle" });
    await page.keyboard.press("ControlOrMeta+k");
    const assistant = page.getByRole("dialog", { name: "Compass assistant" });
    const toggle = assistant.getByRole("button", { name: "Toggle conversation history" });
    const drawer = assistant.locator("[data-history-drawer]");
    await toggle.click();
    await expect(drawer).not.toHaveAttribute("inert", "");
    await expect(drawer.getByRole("button", { name: "Close conversation history" })).toBeFocused();
    await expect.poll(() => drawer.evaluate(el => Math.round(el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left))).toBe(0);
    const main = assistant.locator("[data-chat-main]");
    await expect(main).toHaveAttribute("inert", "");
    await expect.poll(() => main.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left)).toBeCloseTo(0, 0);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.touchscreen.tap(width - 12, 400);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
    await expect(drawer).toHaveAttribute("inert", "");
  });
}


test("Escape dismisses one layer even while the drawer has no focused control", async ({ page }) => {
  await page.goto("/courses", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const toggle = assistant.getByRole("button", { name: "Toggle conversation history" });
  const drawer = assistant.locator("[data-history-drawer]");
  for (let i = 0; i < 5; i++) {
    await toggle.click();
    await expect(drawer).not.toHaveAttribute("inert", "");
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.keyboard.press("Escape");
    await expect(assistant).toBeVisible();
    await expect(drawer).toHaveAttribute("inert", "");
    await expect(toggle).toBeFocused();
  }
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await expect(assistant).toHaveCount(0);
});

test("drawer tracks distance continuously and can reverse before settling", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "CDP touch input requires Chromium");
  await page.goto("/courses", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const assistant = page.getByRole("dialog", { name: "Compass assistant" });
  const toggle = assistant.getByRole("button", { name: "Toggle conversation history" });
  const drawer = assistant.locator("[data-history-drawer]");
  await expect(toggle).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", x = 0) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y: 580, id: 0 }] });
  const main = assistant.locator("[data-chat-main]");
  const offset = () => drawer.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left + (el as HTMLElement).offsetWidth);
  await expect(drawer).toHaveCSS("backdrop-filter", "none");
  // Wait for the assistant's own entrance animation before testing the nested drawer.
  await expect.poll(() => assistant.evaluate(el => Math.abs(el.getBoundingClientRect().top))).toBeLessThan(1);
  await touch("touchStart", 48);
  await touch("touchMove", 68);
  await expect.poll(offset).toBeCloseTo(14, 0);
  await touch("touchMove", 128);
  await expect.poll(offset).toBeCloseTo(74, 0);
  await touch("touchMove", 228);
  await expect.poll(offset).toBeCloseTo(174, 0);
  await expect.poll(() => main.evaluate(el => el.getBoundingClientRect().left - el.parentElement!.getBoundingClientRect().left)).toBeCloseTo(0, 0);
  await touch("touchMove", 98);
  await expect.poll(offset).toBeCloseTo(44, 0);
  await page.waitForTimeout(120);
  await touch("touchEnd");
  await expect.poll(offset).toBeCloseTo(0, 0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  // Start opening with the button and take control before the spring ends.
  await toggle.click();
  await expect.poll(offset, { intervals: [16, 16, 16, 32] }).toBeGreaterThan(30);
  await touch("touchStart", 300);
  await touch("touchMove", 175);
  await touch("touchMove", 52);
  await touch("touchEnd");
  await expect.poll(offset).toBeCloseTo(0, 0);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(assistant).toBeVisible();
});


test("Today inline chat keeps its layout and draft when history opens", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const assistant = page.getByRole("complementary", { name: "Compass assistant" });
  const toggle = assistant.getByRole("button", { name: "Toggle conversation history" });
  const draft = assistant.getByRole("textbox", { name: "Message Compass" });
  await draft.fill("Unsent inline draft");
  await toggle.click();
  const drawer = assistant.locator("[data-history-drawer]");
  await expect(drawer.getByRole("button", { name: "Close conversation history" })).toBeFocused();
  await expect(assistant.locator("[data-chat-main]")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(draft).toHaveValue("Unsent inline draft");
  await expect(page.locator(".today-dashboard")).toBeVisible();
});
