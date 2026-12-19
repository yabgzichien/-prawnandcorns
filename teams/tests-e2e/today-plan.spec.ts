import { expect, test } from "@playwright/test";

test("Today previews checked time blocks, rejects without writing, and approves just the study block", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today", { waitUntil: "networkidle" });
  // The suggested plan sits inside the briefing's Why & details.
  const details = page.getByRole("region", { name: "Daily briefing" }).getByRole("button", { name: "Why & details" });
  await details.click();
  const card = page.getByRole("region", { name: "Suggested plan" });
  await expect(card).toBeVisible();
  await expect(card.getByRole("img")).toHaveAttribute("aria-label", "Study: 60 minutes, Free time: 90 minutes, Transition: 10 minutes");
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []);
  await card.getByRole("button", { name: "Preview suggested plan" }).click();
  const review = page.getByRole("dialog", { name: "Review suggested plan" });
  await expect(review).toBeVisible();
  await expect(review).toContainText("13:20 to 14:20 (60 min)");
  expect(await saved()).toEqual([]);
  await review.getByRole("button", { name: "Not now" }).click();
  await expect(card).toHaveCount(0);
  expect(await saved()).toEqual([]);
  await page.reload({ waitUntil: "networkidle" });
  await details.click();
  await card.getByRole("button", { name: "Preview suggested plan" }).click();
  await review.getByRole("button", { name: "Confirm & save study time" }).click();
  await expect(page.getByText("Study time saved", { exact: true })).toBeVisible();
  const sessions = await saved();
  expect(sessions).toHaveLength(1);
  expect(sessions[0]).toMatchObject({ taskId: "a1", start: "2026-11-23T13:20:00+08:00", end: "2026-11-23T14:20:00+08:00" });
  await page.reload({ waitUntil: "networkidle" });
  await details.click();
  await expect(page.getByText("Study time saved", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Preview suggested plan" })).toHaveCount(0);
  expect(await saved()).toEqual(sessions);
});
