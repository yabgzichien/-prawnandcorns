import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Today fullscreen enters from the left with ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto("/");
    const chat = page.getByRole("complementary", { name: "Compass assistant" });
    await chat.getByRole("textbox", { name: "Message Compass" }).fill("Keep this draft");
    await page.evaluate(() => {
      const root = document.documentElement;
      const positions: number[] = [];
      const sample = () => {
        const dialog = document.querySelector('[role="dialog"][aria-label="Compass assistant"]');
        if (dialog) {
          positions.push(dialog.getBoundingClientRect().left);
          root.dataset.fullscreenPositions = JSON.stringify(positions);
        }
        if (positions.length < 45) requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await chat.getByRole("button", { name: "Full screen" }).click();
    const dialog = page.getByRole("dialog", { name: "Compass assistant" });
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate(el => Math.abs(el.getBoundingClientRect().left - 12))).toBeLessThan(2);
    const positions: number[] = JSON.parse(await page.locator("html").getAttribute("data-fullscreen-positions") ?? "[]");
    expect(positions.length).toBeGreaterThan(0);
    if (reducedMotion === "no-preference") expect(Math.min(...positions)).toBeLessThan(-20);
    else expect(Math.min(...positions)).toBeGreaterThanOrEqual(10);
    await expect(dialog.getByRole("textbox", { name: "Message Compass" })).toHaveValue("Keep this draft");
    await dialog.getByRole("button", { name: "Return to side panel" }).click();
    await expect(chat.getByRole("textbox", { name: "Message Compass" })).toHaveValue("Keep this draft");
  });
}
