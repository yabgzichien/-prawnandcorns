import { expect, test } from "@playwright/test";

for (const width of [320, 390]) {
  test(`mobile Today and chat controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("combobox", { name: "Appearance" })).toBeHidden();
    await page.getByRole("button", { name: "Today settings" }).click();
    const theme = page.getByRole("group", { name: "Appearance" });
    await theme.getByRole("button", { name: "Light" }).click();
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
    await page.getByRole("button", { name: "Today settings" }).click();
    const quick = page.getByRole("group", { name: "Campus quick actions" });
    await expect(quick).toBeHidden();
    await page.getByRole("button", { name: "Quick actions" }).click();
    await expect(quick.getByRole("button", { name: "Plan a break" })).toBeVisible();
    await page.getByRole("button", { name: "Quick actions" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const chat = page.getByRole("dialog", { name: "Compass assistant" });
    await expect(chat).toBeVisible();
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeVisible();
    expect((await input.boundingBox())!.width).toBeGreaterThan(width - 65);
    await chat.getByRole("button", { name: "Explore tools" }).click();
    const tools = chat.getByRole("region", { name: "Explore tools" });
    await expect(tools).toBeVisible();
    await expect(tools.getByRole("button", { name: "Attach an event poster or screenshot" })).toBeVisible();
    await tools.getByRole("button", { name: "Close Explore tools" }).click();
    await chat.getByRole("button", { name: "Temporary chat" }).click();
    await expect(chat.getByRole("button", { name: "Temporary chat" })).toHaveAttribute("aria-pressed", "true");
    await expect(chat.getByText("Not saved", { exact: true })).toBeVisible();
    await input.fill("What are my upcoming deadlines?");
    await chat.getByRole("button", { name: "Send", exact: true }).click();
    await expect(chat.getByText("Open Assignments")).toBeVisible({ timeout: 15000 });
    expect(await chat.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}
