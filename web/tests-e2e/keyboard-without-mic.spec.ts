import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

test("keyboard submission still works with no microphone and no AI key", async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) Object.defineProperty(window, name, { configurable: true, value: undefined });
  });
  await page.route("**/api/agent", route => route.fulfill({ json: { configured: false, data: "fictional_demo" } }));
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await openHomeChat(page);
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  const input = dialog.getByRole("textbox", { name: "Message Compass" });
  await expect(dialog.getByRole("button", { name: "Voice dictation unavailable" })).toBeDisabled();
  await input.fill("Tell me about clubs");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue("Tell me about clubs\n");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(dialog.getByText("Tell me about clubs", { exact: true })).toBeVisible();
});
