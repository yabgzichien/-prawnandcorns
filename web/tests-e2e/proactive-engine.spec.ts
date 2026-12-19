import { test, expect } from "@playwright/test";

test("proactive queue prioritizes a real conflict and remembers hidden suggestions after reload", async ({ page }) => {
  const original = { id: "saved-math", taskId: "a3", title: "Problem Set 5", start: "2026-11-25T13:00:00+08:00", end: "2026-11-25T14:00:00+08:00" };
  await page.addInitScript(session => {
    if (!localStorage.getItem("xmum-compass:v1")) localStorage.setItem("xmum-compass:v1", JSON.stringify({ studySessions: [session] }));
  }, original);
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (const name of ["Moodle", "Academic Centre"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["shorten-problem-set-deadline", "new-moodle-assignment", "cancel-lecture-makeup"])));
  await page.clock.fastForward(195_000);
  const banner = page.getByRole("status").filter({ hasText: /update.*from/ });
  await expect(banner).toContainText("Study plan needs attention");
  await expect(banner.getByRole("button", { name: /Suggested study time:/ })).toHaveCount(0);
  await expect(banner.getByRole("button", { name: /Review freed study time:/ })).toHaveCount(0);
  await banner.getByRole("button", { name: "Hide suggestion" }).press("Enter");
  await expect(banner.getByRole("button", { name: /Suggested study time:/ })).toBeVisible();
  await expect(banner).not.toContainText("Study plan needs attention");
  await page.reload({ waitUntil: "networkidle" });
  await expect(banner.getByRole("button", { name: /Suggested study time:/ })).toBeVisible();
  await expect(banner).not.toContainText("Study plan needs attention");
  await banner.getByRole("button", { name: "Hide suggestion" }).press("Enter");
  await expect(banner.getByRole("button", { name: /Review freed study time:/ })).toBeVisible();
  const stored = await page.evaluate(() => ({ sessions: JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions, hidden: JSON.parse(localStorage.getItem("compass:proactive-dismissed:v1") ?? "[]"), pending: JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").pending }));
  expect(stored.sessions).toEqual([original]);
  expect(stored.hidden).toHaveLength(2);
  expect(stored.pending.some((c: { itemId: string }) => c.itemId === "moodle:deadline:a3")).toBe(true);
});
