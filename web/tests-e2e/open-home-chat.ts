import { expect, type Page } from "@playwright/test";

export async function openHomeChat(page: Page) {
  if (await page.evaluate(() => matchMedia("(min-width: 1024px)").matches)) {
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  }
  const chat = page.getByLabel("Compass assistant", { exact: true });
  await expect(chat.getByRole("textbox", { name: "Message Compass" })).toBeVisible();
  return chat;
}
