import { test, expect } from "@playwright/test";

test("Compass proactively follows up once, without a chat prompt, and stops after approval", async ({ page }) => {
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("region", { name: "Moodle" }).getByText(/Last read at/)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["new-moodle-assignment"])));
  await page.clock.fastForward(195_000);
  await expect(page.getByRole("status").filter({ hasText: /New assignment from Moodle/ })).toBeVisible();
  const followup = page.getByRole("status").filter({ hasText: /Compass follow-up/ });
  await expect(followup).toHaveCount(0);
  await page.clock.fastForward(24 * 60 * 60_000 + 60_000);
  await expect(followup).toContainText("You have no upcoming study session for Lab 4: Flip-Flops Worksheet in Compass yet.");
  const records = () => page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem("compass:notifications:v1") ?? "{}")).filter(([key]) => key.startsWith("followup:assignment:")));
  await expect.poll(records).toHaveLength(1);
  const first = await records();
  await page.clock.fastForward(60 * 60_000);
  expect(await records()).toEqual(first);
  await followup.getByRole("button", { name: /Review study time:/ }).press("Enter");
  const review = page.getByRole("dialog", { name: "Review assignment study time" });
  await expect(review).toContainText("Lab 4: Flip-Flops Worksheet");
  await review.getByRole("button", { name: "Add study session" }).press("Enter");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions?.length ?? 0)).toBe(1);
  await page.clock.fastForward(24 * 60 * 60_000);
  await expect(followup).toHaveCount(0);
});
