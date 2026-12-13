import { expect, test } from "@playwright/test";

for (const mobile of [true, false]) {
  test.describe(mobile ? "phone" : "desktop", () => {
    test.use({ hasTouch: mobile, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 } });

    test("dismiss agent settings only outside the dialog without saving", async ({ page }) => {
      await page.goto("/");
      if (!mobile) await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
      const trigger = page.getByRole("button", { name: "Customize agent", exact: true });
      const dialog = page.getByRole("dialog", { name: "Customize agent" });
      const name = dialog.getByLabel("Agent name");
      await trigger.click();
      const original = await name.inputValue();
      await name.fill("Unsaved");
      const press = (x: number, y: number) => mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      const box = await dialog.boundingBox();
      if (!box) throw new Error("Missing agent dialog");
      await press(box.x + 10, box.y + box.height / 2);
      await expect(name).toHaveValue("Unsaved");
      await press(5, 5);
      await expect(dialog).toBeHidden({ timeout: 2500 });
      await trigger.click();
      await expect(name).toHaveValue(original);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    });
  });
}
