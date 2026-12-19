import { expect, test } from "@playwright/test";

test("a console reset while Compass is closed delivers the same assignment again", async ({ page, context }) => {
  await page.addInitScript(() => {
    localStorage.setItem("compass:connections:v1", JSON.stringify({
      moodle: { token: "demo-test", connectedAt: "2026-11-23T13:20:00+08:00" },
    }));
  });
  await page.goto("/today", { waitUntil: "networkidle" });
  const demo = await context.newPage();
  await demo.goto("/demo", { waitUntil: "networkidle" });
  const trigger = demo.getByRole("button", { name: "Trigger new assignment", exact: true });
  await trigger.click();
  const first = page.getByRole("status").filter({ hasText: /Flip-Flops/ });
  await expect(first).toBeVisible();
  const header = await page.getByRole("banner").boundingBox();
  await expect.poll(async () => (await first.boundingBox())?.y).toBeGreaterThanOrEqual(header!.y + header!.height);
  await first.getByRole("button", { name: "Review with Compass", exact: true }).click();
  const reply = page.locator("[data-agent-response]").last();
  await expect(reply).toContainText("Lab 4: Flip-Flops Worksheet");
  await expect(reply).toContainText("CST1103 Digital Logic Design");
  await expect(reply).toContainText("Due Thu 26 Nov, 23:59 (3 days left)");
  await reply.locator("summary", { hasText: "Details" }).click();
  await expect(reply).toContainText("Dr. Ooi (demo)");
  await expect(reply).toContainText("5% weight");
  await expect(reply).toContainText("3 other deadlines before then");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("compass:proactive-chat-delivered:v1"))).toContain("chg:");
  await page.close();
  await demo.getByRole("button", { name: "Reset scenario", exact: true }).click();
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const reopened = await context.newPage();
  await reopened.goto("/today", { waitUntil: "networkidle" });
  const banner = reopened.getByRole("status").filter({ hasText: /Flip-Flops/ });
  await banner.getByRole("button", { name: "Review with Compass", exact: true }).click();
  await expect(reopened.locator("[data-agent-response]").filter({ hasText: /Flip-Flops/ })).toHaveCount(2);
});

test("a narrow assignment banner can be dismissed without saving a session", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.setItem("compass:connections:v1", JSON.stringify({
      moodle: { token: "demo-test", connectedAt: "2026-11-23T13:20:00+08:00" },
    }));
    localStorage.setItem("compass:scenario-events:v1", JSON.stringify(["new-moodle-assignment"]));
  });
  await page.goto("/today", { waitUntil: "networkidle" });
  const banner = page.getByRole("status").filter({ hasText: "New assignment from Moodle" });
  const review = banner.getByRole("button", { name: "Review with Compass" });
  await expect(review).toBeInViewport();
  expect(await review.evaluate(button => {
    const label = document.createRange();
    label.selectNodeContents(button.firstChild!);
    return label.getClientRects().length;
  })).toBe(1);
  expect(await banner.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await banner.getByRole("button", { name: "Dismiss for now" }).click();
  await expect(banner).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? [])).toEqual([]);
});
