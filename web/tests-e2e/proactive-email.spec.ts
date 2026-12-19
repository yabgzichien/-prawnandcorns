import { test, expect } from "@playwright/test";

test("Compass triages campus emails without changing the student plan", async ({ page }) => {
  await page.clock.install();
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (const name of ["Moodle", "University email"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  await page.evaluate(() => localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["extend-lab6-deadline", "ambiguous-quiz-email", "club-info-session", "noise-emails"])));
  await page.clock.fastForward(195_000);
  const banner = page.getByRole("status").filter({ hasText: /update.*from/ });
  await expect(banner).toContainText("Check this email carefully");
  await expect(banner).toContainText("Do not send your password or verification code");
  await banner.getByRole("button", { name: "Hide suggestion" }).press("Enter");
  await expect(banner).toContainText("Email needs confirmation");
  await expect(banner).toContainText("The email gives no exact date.");
  await banner.getByRole("button", { name: "Hide suggestion" }).press("Enter");
  await expect(banner).toContainText("An invitation in your inbox");
  await expect(banner).toContainText("A5-201");
  await page.reload({ waitUntil: "networkidle" });
  await expect(banner).toContainText("An invitation in your inbox");
  await banner.getByRole("button", { name: "Hide suggestion" }).press("Enter");
  await expect(banner.getByRole("button", { name: "Hide suggestion" })).toHaveCount(0);
  const saved = await page.evaluate(() => ({ plan: JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"), pending: JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").pending }));
  expect(saved.plan.studySessions ?? []).toHaveLength(0);
  expect(saved.plan.personalEvents ?? []).toHaveLength(0);
  expect(saved.pending.filter((c: { system: string }) => c.system === "mail")).toHaveLength(5);
});
