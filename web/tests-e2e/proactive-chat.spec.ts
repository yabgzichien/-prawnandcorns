import { expect, test } from "@playwright/test";

test("campus changes arrive proactively once and plans still require approval", async ({ page }) => {
  await page.route("**/api/agent", r => r.fulfill({ json: { configured: false } }));
  await page.route("**/api/briefing", r => r.fulfill({ json: { configured: false, mode: "offline" } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/connections");
  for (const name of ["Moodle", "Academic Centre"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Allow" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  await page.getByRole("link", { name: "Today", exact: true }).first().click();
  const chat = page.getByRole("complementary", { name: "Compass assistant" })
    .or(page.getByRole("dialog", { name: "Compass assistant" }));
  const openChat = async () => {
    await page.getByRole("heading", { level: 1, name: /What.s next/ }).waitFor();
    if (!(await chat.isVisible())) await page.keyboard.press("ControlOrMeta+k");
    await expect(chat).toBeVisible();
  };
  await openChat();
  const trigger = (ids: string[]) => page.evaluate(ids => {
    localStorage.setItem("compass:scenario-events:v1", JSON.stringify(ids));
    window.dispatchEvent(new Event("compass:scenario-changed"));
  }, ids);
  await trigger(["new-moodle-assignment"]);
  await expect(chat.getByText("I noticed a new campus update.", { exact: false })).toBeVisible({ timeout: 20000 });
  await expect(chat.getByText(/Lab 4: Flip-Flops Worksheet/).first()).toBeVisible();
  await expect(chat.getByText(/Next step: Check whether the suggested study time works for you/)).toBeVisible();
  await expect(chat.locator("[data-agent-response]")).toHaveCount(1);
  await expect(chat.getByRole("region", { name: "Review proposed updates" })).toContainText("Add study session");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("compass:proactive-chat-delivered:v1") ?? "[]").length)).toBeGreaterThan(0);
  await expect(page.getByRole("status").filter({ hasText: "New assignment from Moodle" })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions?.length ?? 0)).toBe(0);
  await trigger(["new-moodle-assignment"]);
  await page.reload();
  await openChat();
  await expect(chat.locator("[data-agent-response]")).toHaveCount(1);
  await trigger(["new-moodle-assignment", "move-class-tue"]);
  await expect(chat.locator("[data-agent-response]")).toHaveCount(2, { timeout: 20000 });
  await expect(chat.getByText("Review my latest campus updates", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Mail assistant" }).first().click();
  await expect(page).toHaveURL(/\/mail$/);
  await expect(page.getByRole("heading", { name: "Mail assistant", exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  const panel = page.getByRole("dialog", { name: "Compass assistant" });
  await expect(panel).toBeVisible();
  await expect.poll(async () => (await panel.boundingBox())?.x ?? 999).toBeLessThan(20);
});
