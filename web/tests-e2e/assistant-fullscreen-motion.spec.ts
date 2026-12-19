import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`Today expands the same chat window with ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await input.fill("Keep this draft");
    await chat.getByRole("button", { name: "Return to side panel" }).click();
    await expect.poll(async () => Math.abs((await chat.boundingBox())!.width - 560)).toBeLessThan(2);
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


test("Today removes the backdrop when restoring the side panel", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto("/");
  await openHomeChat(page);
  const chat = page.getByRole("dialog", {name:"Compass assistant"});
  const backdrop = chat.locator("xpath=preceding-sibling::*[1]");
  await expect(backdrop).toHaveCSS("opacity", "1");
  await expect(chat).toHaveAttribute("aria-modal", "true");
  await chat.getByRole("button", { name: "Return to side panel" }).click();
  await expect(chat).toHaveAttribute("aria-modal", "false");
  await expect(backdrop).toHaveCount(0);
  await expect(chat).toBeVisible();
});


test("Today fullscreen keeps history on the left and a dedicated restore control on the right", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await openHomeChat(page);
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const expanded = page.getByRole("dialog", { name: "Compass assistant" });
  const toggle = expanded.getByRole("button", { name: "Toggle conversation history" });
  const history = expanded.getByRole("complementary", { name: "Conversation history" });
  await expect(toggle).toHaveCount(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(expanded.getByRole("button", { name: "Return to side panel" })).toHaveCount(1);
  const labels = await expanded.locator("[data-chat-main] > header > button").evaluateAll(buttons => buttons.map(b => b.getAttribute("aria-label")));
  expect(labels).toEqual(["Toggle conversation history", "New chat", "Temporary chat", "Return to side panel", "Close assistant"]);
  await expect(expanded.getByRole("button", { name: "Return to side panel" })).toHaveAttribute("title", "Restore window");
  await expect(expanded.getByRole("button", { name: "Close assistant" })).toHaveCount(1);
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
  await openHomeChat(page);
  const chat = page.getByRole("dialog", { name: "Compass assistant" });
  const bg = chat.locator("[data-assistant-background]");
  await expect(bg).toHaveCount(1);
  expect(await bg.evaluate(el => getComputedStyle(el).backgroundImage)).toContain("radial-gradient");
  await chat.getByRole("button", { name: "Temporary chat", exact: true }).click();
  await expect(bg).toHaveCount(0);
  await chat.getByRole("button", { name: "Temporary chat", exact: true }).click();
  await expect(bg).toHaveCount(1);
});
