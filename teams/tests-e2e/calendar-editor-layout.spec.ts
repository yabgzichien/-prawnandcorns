import { expect, test } from "@playwright/test";

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 540 }]) {
  test(`calendar editor fits content and keeps actions reachable at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    // The calendar lives on Today: /today on every width (on phones the root is the chat).
    await page.goto("/today", { waitUntil: "networkidle" });
    const calendar = page.getByRole("region", { name: "Master calendar" });
    await calendar.getByRole("button", { name: "Add to calendar or to-do" }).click();
    const modal = page.getByRole("dialog", { name: "Add to calendar" });
    const save = modal.getByRole("button", { name: "Add to calendar", exact: true });
    await expect(modal).toBeVisible();
    await expect(save).toBeInViewport();
    await save.click();
    await expect(modal.getByRole("alert")).toHaveText("Give it a title.");
    await expect(modal.getByLabel("Title")).toBeFocused();
    await expect(modal.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");
    await modal.getByLabel("Title").fill("Study group");
    await expect(modal.getByRole("alert")).toHaveCount(0);
    const eventHeight = (await modal.boundingBox())!.height;
    await modal.getByRole("tab", { name: "To-do" }).click();
    await expect(modal.getByRole("button", { name: "Add to-do", exact: true })).toBeInViewport();
    await expect.poll(async () => (await modal.boundingBox())!.height).toBeLessThan(eventHeight);
    expect(await modal.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const gap = await modal.evaluate(el => el.getBoundingClientRect().bottom - el.querySelector("form")!.getBoundingClientRect().bottom);
    expect(gap).toBeLessThan(20);
    await modal.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(modal).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").personalEvents ?? [])).toEqual([]);
  });
}
