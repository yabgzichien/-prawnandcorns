import { openHomeChat } from "./open-home-chat";
import { expect, test } from "@playwright/test";

for (const colorScheme of ["light", "dark"] as const) {
  test(`temporary chat has a separate visual mode in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1280, height: 844 });
    await page.goto("/");
    await openHomeChat(page);
    const chat = page.getByLabel("Compass assistant", { exact: true });
    await chat.getByRole("button", { name: "Return to side panel" }).click();
    await expect(chat.getByRole("button", { name: "Full screen" })).toBeVisible();
    const surface = chat.locator("[data-chat-main]");
    const composer = surface.locator(".chat-composer");
    const bg = () => surface.evaluate(el => getComputedStyle(el).backgroundColor);
    const normal = await bg();
    const normalComposer = await composer.evaluate(el => getComputedStyle(el).backgroundColor);
    const trigger = chat.getByRole("button", { name: "Temporary chat", exact: true });
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-pressed", "true");
    await expect(surface.getByRole("heading", { name: "Temporary chat", exact: true, level: 3 })).toBeVisible();
    await expect(surface.getByRole("group", { name: "Quick tasks" })).toHaveCount(0);
    await expect.poll(() => surface.evaluate(el => el.style.backgroundColor)).toBe("var(--surface)");
    await expect.poll(() => composer.evaluate(el => getComputedStyle(el).borderTopStyle)).toBe("dashed");
    await expect(composer).toHaveCSS("background-color", await bg());
    await chat.getByRole("button", { name: "Full screen" }).click();
    const expanded = page.getByLabel("Compass assistant", { exact: true });
    await expect(expanded.locator('[data-chat-main][data-temporary-chat="true"]')).toBeVisible();
    expect(await expanded.locator('[data-chat-main]').evaluate(el => getComputedStyle(el).backgroundColor)).toBe(await expanded.locator('.chat-composer').evaluate(el => getComputedStyle(el).backgroundColor));
    await expanded.getByRole("button", { name: "Return to side panel" }).click();
    await expect(trigger).toBeVisible();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-pressed", "false");
    await expect.poll(bg).toBe(normal);
    await expect(composer).toHaveCSS("background-color", normalComposer);
    await expect(surface.getByRole("group", { name: "Quick tasks" })).toBeVisible();
    await expect.poll(() => composer.evaluate(el => getComputedStyle(el).borderTopStyle)).not.toBe("dashed");
  });
}
