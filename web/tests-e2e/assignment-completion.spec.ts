import { expect, test } from "@playwright/test";

test("an assignment shows a check before leaving Open and stays completed on reload", async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/hub?section=assignments");
  await expect(page.getByRole("heading", { name: "Assignments", exact: true })).toBeVisible();

  const task = page.getByRole("button", { name: /Problem Set 5/ });
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await task.focus();
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await expect(task.locator("svg.lucide-check")).toBeVisible();
  await expect(page.getByRole("heading", { name: /This week/ }).locator("..").getByRole("button", { name: /Problem Set 5/ })).toBeVisible();

  await page.clock.runFor(250);
  await expect(task).toBeVisible();
  await page.clock.runFor(250);
  await expect(task).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Open" })).toBeFocused();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").submitted ?? [])).toContain("a3");
  await page.clock.resume();
  await page.reload();
  await expect(task).toHaveCount(0);
  await page.getByRole("tab", { name: "Done" }).click();
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await expect(task.getByText("Done here only")).toBeVisible();
  await expect(page.getByRole("button", { name: /Mini Project Proposal/ }).getByText("Submitted", { exact: true })).toBeVisible();
});

test("toggling an assignment back before it leaves cancels its removal", async ({ page }) => {
  await page.route("**/api/briefing", route => route.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.goto("/hub?section=assignments");
  const task = page.getByRole("button", { name: /Group Presentation Slides/ });
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await task.focus();
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(task).toHaveAttribute("aria-pressed", "false");
  await page.clock.runFor(600);
  await expect(task).toBeVisible();
});
