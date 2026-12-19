import { test, expect } from "@playwright/test";

for (const width of [390, 1280]) {
  test(`repair request shows only the AskA path at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/mail", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Hostel repair" }).click();
    await expect(page.getByRole("region", { name: "Email draft" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Change office" })).toHaveCount(0);
    await page.getByRole("button", { name: "Prepare AskA ticket" }).click();
    const form = page.getByRole("dialog", { name: "Submit an AskA ticket" });
    await expect(form.getByLabel("Room number", { exact: true })).toBeVisible();
    await expect(form.getByLabel("Title", { exact: true })).toHaveCount(0);
    await expect(form.getByRole("button", { name: "Submit ticket" })).toHaveCount(0);
    await form.getByLabel("Block", { exact: true }).selectOption("D4");
    await form.getByLabel("Room number", { exact: true }).fill("305");
    await form.getByRole("button", { name: "Review ticket" }).click();
    await expect(form.getByLabel("Description", { exact: true })).toHaveValue(/D4-305/);
    await expect(form.getByRole("button", { name: "Submit ticket" })).toBeVisible();
    await expect(form.getByLabel("Room number", { exact: true })).toHaveCount(0);
  });

  test(`mail reveals one step at a time at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/mail?dept=finance&need=request%20a%20tuition%20payment%20extension", { waitUntil: "networkidle" });
    await expect(page.getByRole("region", { name: "Email draft" })).toHaveCount(0);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.getByLabel("When would you like the new deadline to be?")).toBeVisible();
    await expect(page.getByRole("region", { name: "Email draft" })).toHaveCount(0);
    await page.getByLabel("When would you like the new deadline to be?").fill("31 December 2026");
    await page.getByRole("button", { name: "Review draft", exact: true }).click();
    const draft = page.getByRole("region", { name: "Email draft" });
    await expect(draft.getByLabel("Message")).toHaveValue(/31 December 2026/);
    await expect(page.getByLabel("What do you need?")).toHaveCount(0);
    await expect(draft.getByRole("checkbox")).toHaveCount(0);
    await expect(draft.getByRole("button", { name: "Check wording", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
