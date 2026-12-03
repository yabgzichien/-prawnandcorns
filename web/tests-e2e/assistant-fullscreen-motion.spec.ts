import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Today expands the same chat window with ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto("/");
    const chat = page.getByRole("complementary", { name: "Compass assistant" });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await input.fill("Keep this draft");
    const original = (await chat.boundingBox())!;
    await input.evaluate(el => el.setAttribute("data-original-input", "true"));
    await chat.getByRole("button", { name: "Full screen" }).click();
    const dialog = page.getByRole("dialog", { name: "Compass assistant" });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-original-input="true"]')).toHaveValue("Keep this draft");
    await expect.poll(async () => Math.abs((await dialog.boundingBox())!.width - 1256)).toBeLessThan(2);
    await dialog.getByRole("button", { name: "Return to side panel" }).click();
    await expect(chat.locator('[data-original-input="true"]')).toHaveValue("Keep this draft");
    await expect.poll(async () => Math.abs((await chat.boundingBox())!.width - original.width)).toBeLessThan(3);
  });
}


test("Today backdrop fades before the modal closes", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await page.getByRole("complementary", { name: "Compass assistant" }).getByRole("button", { name: "Full screen" }).click();
  const window = page.locator(".compass-today-window");
  await expect.poll(() => window.evaluate(el => getComputedStyle(el, "::backdrop").backgroundColor)).toBe("rgba(0, 0, 0, 0.16)");
  await expect.poll(async () => Math.abs((await window.boundingBox())!.width - 1256)).toBeLessThan(2);
  await window.evaluate(el => {
    const samples: Array<{ color: string; open: boolean }> = [];
    const start = performance.now();
    const sample = () => {
      samples.push({ color: getComputedStyle(el, "::backdrop").backgroundColor, open: (el as HTMLDialogElement).open });
      if (performance.now() - start < 600) requestAnimationFrame(sample);
      else el.setAttribute("data-backdrop-samples", JSON.stringify(samples));
    };
    requestAnimationFrame(sample);
    (el.querySelector('[aria-label="Return to side panel"]') as HTMLButtonElement).click();
  });
  await expect.poll(() => window.getAttribute("data-backdrop-samples")).not.toBeNull();
  const samples: Array<{ color: string; open: boolean }> = JSON.parse((await window.getAttribute("data-backdrop-samples"))!);
  expect(samples.some(s => s.open && s.color !== "rgba(0, 0, 0, 0.16)" && s.color !== "rgba(0, 0, 0, 0)")).toBe(true);
  expect(samples.some(s => s.open && s.color === "rgba(0, 0, 0, 0)")).toBe(true);
  await expect(window).not.toHaveAttribute("open", "");
});
