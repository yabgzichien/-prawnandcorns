import { expect, test } from "@playwright/test";

for (const width of [320, 390]) {
  test(`mobile Today and chat controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.goto("/today", { waitUntil: "networkidle" });
    // The Next.js development badge overlaps the attachment button on small screens.
    await page.addStyleTag({ content: "nextjs-portal { pointer-events: none !important; display: none !important; }" });
    await expect(page.getByRole("combobox", { name: "Appearance" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Appearance" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Daily briefing" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
    const chat = page.getByLabel("Compass assistant", { exact: true });
    await expect(chat).toBeVisible();
    const input = chat.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeVisible();
    await expect(input).not.toBeFocused();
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
    await expect(input).not.toBeFocused();
    await input.fill("What are my upcoming deadlines?");
    await chat.getByRole("button", { name: "Send", exact: true }).click();
    await expect(chat.getByText("Open Assignments")).toBeVisible({ timeout: 15000 });
    expect(await chat.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  });
}

test.describe("Touch keyboard", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("new chat and returning from Today wait for a tap to focus the composer", async ({ page }) => {
    await page.addInitScript(() => {
      document.addEventListener("focusin", event => {
        if (event.target instanceof HTMLTextAreaElement && event.target.getAttribute("aria-label") === "Message Compass") {
          document.documentElement.dataset.composerFocused = "yes";
        }
      });
    });
    await page.goto("/");
    const input = page.getByRole("textbox", { name: "Message Compass" });
    await expect(input).toBeVisible();
    await page.getByRole("button", { name: "New chat" }).tap();
    await expect(input).not.toBeFocused();
    const nav = page.getByRole("navigation", { name: "Primary" }).filter({ visible: true });
    await nav.getByRole("link", { name: "Today", exact: true }).tap();
    await expect(page).toHaveURL(/\/today$/);
    // Tap away from the development server badge on the left of this tab.
    await nav.getByRole("link", { name: "Compass", exact: true }).tap({ position: { x: 60, y: 14 } });
    await expect(input).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-composer-focused", "yes");
    await input.tap();
    await expect(input).toBeFocused();
    await page.keyboard.type("Draft");
    await expect(input).toHaveValue("Draft");
  });
});
