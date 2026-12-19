import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const width of [320, 390, 1280]) {
  test(`compact composer remains usable at ${width}px`, async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) Object.defineProperty(window, name, { configurable: true, value: undefined });
    });
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const assistant = page.getByLabel("Compass assistant", { exact: true });
    const input = assistant.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeVisible();
    await expect(assistant.getByRole("group", { name: "Assistant model mode" })).toBeHidden();
    await input.fill("Tell me about clubs");
    await input.press("Shift+Enter");
    await expect(input).toHaveValue("Tell me about clubs\n");
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await expect(assistant.getByText("Tell me about clubs", { exact: true }).filter({ visible: true })).toBeVisible();
    await expect(assistant.getByRole("button", { name: "Edit prompt" }).first()).toBeVisible();
    const composer = assistant.locator(".chat-composer");
    await expect(composer).toBeVisible();
    expect(await composer.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const box = await input.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(100);
    await expect(assistant.getByRole("button", { name: "Voice dictation unavailable" })).toBeDisabled();
  });
}
