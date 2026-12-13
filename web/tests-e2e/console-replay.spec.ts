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
  await page.getByRole("status").filter({ hasText: /Flip-Flops/ }).getByRole("button", { name: "Open Compass", exact: true }).click();
  await expect(page.locator("[data-agent-response]").last()).toContainText("Flip-Flops");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("compass:proactive-chat-delivered:v1"))).toContain("chg:");
  await page.close();
  await demo.getByRole("button", { name: "Reset scenario", exact: true }).click();
  await expect(trigger).toBeEnabled();
  await trigger.click();
  const reopened = await context.newPage();
  await reopened.goto("/today", { waitUntil: "networkidle" });
  const banner = reopened.getByRole("status").filter({ hasText: /Flip-Flops/ });
  await banner.getByRole("button", { name: "Open Compass", exact: true }).click();
  await expect(reopened.locator("[data-agent-response]").filter({ hasText: /Flip-Flops/ })).toHaveCount(2);
});
