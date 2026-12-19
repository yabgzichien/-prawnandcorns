import { test, expect } from "@playwright/test";

test("automatic Moodle polling finds a new assignment without a scenario event or Sync now", async ({ page }) => {
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "Moodle" }).getByText(/Last read at/)).toBeVisible();
  // Change the mock source silently in this tab; no storage event or scenario-change event fires.
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["new-moodle-assignment"])));
  const banner = page.getByRole("status").filter({ hasText: "New assignment from Moodle" });
  await expect(banner).toHaveCount(0);
  await page.clock.fastForward(195_000);
  await expect(banner).toBeVisible();
  await expect(banner).toContainText("Lab 4: Flip-Flops Worksheet");
  await expect(banner).toContainText("CST1103");
  await expect(banner).toContainText("Due 26 Nov, 11:59 PM");
  await expect(banner).not.toContainText(/Dr. Ooi|Weight:|unfinished deadlines|Digital Logic Design/);
  await expect(banner.getByRole("button", { name: "Review with Compass" })).toBeVisible();
  const suggestion = banner.getByRole("button", { name: /Suggested study time:/ });
  await expect(suggestion).toBeHidden();
  const options = banner.getByRole("button", { name: "Study options" });
  await options.press("Enter");
  await expect(options).toHaveAttribute("aria-expanded", "true");
  await expect(suggestion).toBeVisible();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []);
  expect(await saved()).toHaveLength(0);
  await suggestion.press("Enter");
  const review = page.getByRole("dialog", { name: "Review assignment study time" });
  await expect(review).toContainText("Lab 4: Flip-Flops Worksheet");
  await review.getByRole("button", { name: "Not now" }).press("Enter");
  expect(await saved()).toHaveLength(0);
  await suggestion.press("Enter");
  await review.getByRole("button", { name: "Add study session" }).press("Enter");
  await expect.poll(saved).toHaveLength(1);
  expect((await saved())[0].taskId).toBe("a7");
  await expect(suggestion).toHaveCount(0);
  const pending = () => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}");
    return (state.pending ?? []).filter((change: { itemId: string }) => change.itemId === "moodle:deadline:a7").length;
  });
  expect(await pending()).toBe(1);
  await page.clock.fastForward(195_000);
  await expect.poll(pending).toBe(1);
  // Open the notification list with its keyboard control without relying on exit animation timing.
  await page.getByRole("button", { name: /^Notifications(?:,|$)/ }).filter({ visible: true }).press("Enter");
  const notification = page.getByRole("dialog", { name: "Notifications" });
  await expect(notification).toContainText("Dr. Ooi (demo) published a new assignment: Lab 4: Flip-Flops Worksheet");
  await expect(notification).toContainText("Due: Thu 26 Nov, 23:59. Weight: 5%");
});
