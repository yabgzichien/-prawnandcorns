import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const fullscreen of [false, true]) {
  test(`desktop history animates ${fullscreen ? "fullscreen" : "side panel"} and preserves the draft`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    await openHomeChat(page);
    const inline = page.getByLabel("Compass assistant", { exact: true });
    if (!fullscreen) await inline.getByRole("button", { name: "Return to side panel" }).click();
    const chat = fullscreen ? page.getByLabel("Compass assistant", { exact: true }) : inline;
    const draft = chat.getByRole("textbox", { name: "Message Compass" });
    await draft.fill("Keep the draft");
    if (fullscreen) await expect.poll(async () => (await chat.boundingBox())!.width).toBeGreaterThan(1400);
    const toggle = chat.getByRole("button", { name: "Toggle conversation history" });
    await chat.evaluate((el) => {
      const frames: number[] = [];
      const started = performance.now();
      const tick = () => {
        const drawer = el.querySelector("[data-desktop-history]");
        if (drawer) {
          const rect = drawer.getBoundingClientRect();
          frames.push(rect.width);
        }
        if (performance.now() - started < 550) requestAnimationFrame(tick);
        else el.setAttribute("data-history-frames", JSON.stringify(frames));
      };
      requestAnimationFrame(tick);
      (el.querySelector('[aria-label="Toggle conversation history"]') as HTMLButtonElement).click();
    });
    const drawer = chat.locator("[data-desktop-history]");
    await expect(drawer).toBeVisible();
    await expect.poll(() => chat.getAttribute("data-history-frames")).not.toBeNull();
    const frames: number[] = JSON.parse((await chat.getAttribute("data-history-frames"))!);
    expect(frames.length).toBeGreaterThan(2);
    expect(Math.max(...frames) - Math.min(...frames)).toBeGreaterThan(40);
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await drawer.getByRole("button", { name: "Close conversation history" }).click();
    await expect(drawer).toHaveCount(0);
    await expect(draft).toHaveValue("Keep the draft");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  });
}
