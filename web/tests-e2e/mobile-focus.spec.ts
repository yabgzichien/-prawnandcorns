import { expect, test } from "@playwright/test";

for (const width of [320, 390]) {
  test(`mobile Today and chat controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/today", { waitUntil: "networkidle" });
    await expect(page.getByRole("combobox", { name: "Appearance" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Appearance" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Daily briefing" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const chat = page.getByLabel("Compass assistant", { exact: true });
    await expect(chat).toBeVisible();
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeVisible();
    expect((await input.boundingBox())!.width).toBeGreaterThan(width - 65);
    // The picture attachment lives in the composer's Add attachments or tools menu.
    await chat.getByRole("button", { name: "Add attachments or tools" }).click();
    const attach = chat.getByRole("button", { name: "Attach an event poster or screenshot" });
    await expect(attach).toBeInViewport();
    await chat.getByRole("button", { name: "Add attachments or tools" }).click();
    await expect(attach).toBeHidden();
    await chat.getByRole("button", { name: "Temporary chat" }).click();
    await expect(chat.getByRole("button", { name: "Temporary chat" })).toHaveAttribute("aria-pressed", "true");
    await expect(chat.getByText("Not saved", { exact: true }).first()).toBeVisible();
    await input.fill("What are my upcoming deadlines?");
    await chat.getByRole("button", { name: "Send", exact: true }).click();
    await expect(chat.getByText("Open Assignments")).toBeVisible({ timeout: 15000 });
    expect(await chat.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
