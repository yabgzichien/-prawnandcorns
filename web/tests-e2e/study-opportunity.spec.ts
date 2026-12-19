import { test, expect } from "@playwright/test";

test("Compass suggests a study session after a class cancellation and saves only with approval", async ({ page }) => {
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (const name of ["Moodle", "Academic Centre"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["cancel-lecture-makeup"])));
  await page.clock.fastForward(195_000);
  const banner = page.getByRole("status").filter({ hasText: "An opening in your timetable" });
  await expect(banner).toContainText("Your ENG1101 class was cancelled");
  await expect(banner).toContainText("Group Presentation Slides");
  const button = banner.getByRole("button", { name: /Review freed study time:/ });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []);
  expect(await saved()).toHaveLength(0);
  await button.press("Enter");
  const review = page.getByRole("dialog", { name: "Review assignment study time" });
  await expect(review).toContainText("Use your freed time");
  await review.getByRole("button", { name: "Not now" }).press("Enter");
  expect(await saved()).toHaveLength(0);
  await button.press("Enter");
  await review.getByRole("button", { name: "Add study session" }).press("Enter");
  await expect.poll(saved).toHaveLength(1);
  const [session] = await saved();
  expect(session.taskId).toBe("a5");
  expect(session.id).toMatch(/^opportunity:/);
  expect(session.start).toBe("2026-11-27T09:00:00+08:00");
  expect(session.end).toBe("2026-11-27T10:00:00+08:00");
  await expect(button).toHaveCount(0);
  await page.clock.fastForward(195_000);
  await expect.poll(saved).toHaveLength(1);
});
