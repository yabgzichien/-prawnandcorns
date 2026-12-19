import { expect, test } from "@playwright/test";

for (const fail of [false, true]) {
  test(fail ? "copy failure is visible without a success claim" : "copy success shows a temporary in-chat indicator", async ({ page }) => {
    await page.setViewportSize({ width: fail ? 390 : 1280, height: 820 });
    await page.addInitScript(({ fail }) => {
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
        writeText: async (text: string) => {
          if (fail) throw new DOMException("Clipboard blocked", "NotAllowedError");
          window.sessionStorage.setItem("test:copied-message", text);
        },
      } });
      if (fail) document.execCommand = () => false;
    }, { fail });
    await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
    await page.route("**/api/agent", route => route.fulfill({ json: { configured: false } }));
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+k");
    const panel = page.getByRole("dialog", { name: "Compass assistant" })
      .or(page.getByRole("complementary", { name: "Compass assistant" }));
    await panel.getByRole("textbox", { name: "Message Compass" }).fill("What is due today?");
    await panel.getByRole("button", { name: "Send", exact: true }).click();
    const response = panel.locator("[data-agent-response]").last();
    await response.getByRole("button", { name: "More actions for this response" }).click();
    await response.getByRole("button", { name: "Copy text", exact: true }).click();
    const indicator = panel.locator("[data-copy-feedback]");
    const status = fail ? "Could not copy text" : "Copied to clipboard";
    await expect(indicator).toBeVisible();
    await expect(indicator).toHaveText(status);
    await expect(panel.getByRole("status").filter({ hasText: status })).toHaveCount(1);
    const copied = await page.evaluate(() => window.sessionStorage.getItem("test:copied-message"));
    if (fail) expect(copied).toBeNull();
    else expect(copied).toContain("Lab 6: Loops & Arrays");
    await expect(indicator).toHaveCount(0);
  });
}
