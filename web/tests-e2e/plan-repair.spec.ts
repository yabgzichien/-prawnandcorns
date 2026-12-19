import { test, expect } from "@playwright/test";

test("Compass proactively repairs a shortened deadline without moving a session before approval", async ({ page }) => {
  const original = { id: "saved-math", taskId: "a3", title: "Problem Set 5", start: "2026-11-25T13:00:00+08:00", end: "2026-11-25T14:00:00+08:00" };
  await page.addInitScript(session => {
    if (!localStorage.getItem("xmum-compass:v1")) localStorage.setItem("xmum-compass:v1", JSON.stringify({ studySessions: [session] }));
  }, original);
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "Moodle" }).getByText(/Last read at/)).toBeVisible();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions);
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["shorten-problem-set-deadline"])));
  await page.clock.fastForward(195_000);
  const banner = page.getByRole("status").filter({ hasText: "Study plan needs attention" });
  await expect(banner).toContainText("Your saved study session ends after the new assignment deadline.");
  await expect.poll(saved).toEqual([original]);
  const button = banner.getByRole("button", { name: "Review rescheduled study time" });
  await button.press("Enter");
  const review = page.getByRole("dialog", { name: "Review study plan repair" });
  await expect(review).toContainText("Current time");
  await expect(review).toContainText("Suggested time");
  await review.getByRole("button", { name: "Keep current plan" }).press("Enter");
  expect(await saved()).toEqual([original]);
  await button.press("Enter");
  await review.getByRole("button", { name: "Confirm new time" }).press("Enter");
  await expect.poll(async () => (await saved())[0].start).not.toBe(original.start);
  const [moved] = await saved();
  expect(moved.id).toBe(original.id);
  expect(Date.parse(moved.end) - Date.parse(moved.start)).toBe(3600_000);
  expect(Date.parse(moved.end)).toBeLessThanOrEqual(Date.parse("2026-11-24T17:00:00+08:00"));
  await expect(button).toHaveCount(0);
});
