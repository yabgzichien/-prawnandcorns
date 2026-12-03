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


test("Today fullscreen keeps history on the left and a dedicated restore control on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const chat = page.getByRole("complementary", { name: "Compass assistant" });
  await chat.getByRole("button", { name: "Full screen" }).click();
  const expanded = page.getByRole("dialog", { name: "Compass assistant" });
  const toggle = expanded.getByRole("button", { name: "Toggle conversation history" });
  const history = expanded.getByRole("complementary", { name: "Conversation history" });
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(expanded.getByRole("button", { name: "Return to side panel" })).toHaveCount(1);
  const labels = await expanded.locator("[data-chat-main] > header > button").evaluateAll(buttons => buttons.map(b => b.getAttribute("aria-label")));
  expect(labels).toEqual(["Toggle conversation history", "New chat", "Temporary chat", "Return to side panel"]);
  await expect(expanded.getByRole("button", { name: "Return to side panel" })).toHaveAttribute("title", "Restore window");
  await expect(expanded.getByRole("button", { name: "Close assistant" })).toHaveCount(0);
  await toggle.click();
  await expect(history).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(history).toHaveCount(0);
  await expanded.getByRole("button", { name: "Return to side panel" }).click();
  await expect(chat.getByRole("button", { name: "Full screen" })).toBeVisible();
  await expect(chat.getByRole("button", { name: "Toggle conversation history" })).toHaveCount(1);
});


test("normal fullscreen restores the original animated campus gradient", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("complementary", { name: "Compass assistant" }).getByRole("button", { name: "Full screen" }).click();
  const chat = page.getByRole("dialog", { name: "Compass assistant" });
  const bg = chat.locator("[data-assistant-background]");
  await expect(bg).toHaveCount(1);
  expect(await bg.evaluate(el => getComputedStyle(el).backgroundImage)).toContain("radial-gradient");
  await chat.getByRole("button", { name: "Temporary chat", exact: true }).click();
  await expect(bg).toHaveCount(0);
  await chat.getByRole("button", { name: "Temporary chat", exact: true }).click();
  await expect(bg).toHaveCount(1);
});
