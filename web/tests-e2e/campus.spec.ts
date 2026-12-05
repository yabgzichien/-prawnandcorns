import { test, expect, type Page } from "@playwright/test";
import { showTodayCards } from "./support";

test.beforeEach(async ({ context }) => { await showTodayCards(context); });

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

async function connectAll(page: Page) {
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Connect", exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Allow" }).click();
    await expect(page.getByText("Connected", { exact: true })).toHaveCount(i + 1);
  }
  await expect(page.getByText(/Last read at/).first()).toBeVisible();
}

async function planAndConfirm(page: Page) {
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await dialog.getByText("Assistant settings", { exact: true }).click();
  await dialog.getByRole("button", { name: "Demo", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("Help me plan my week");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Proposed study plan" })).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm & save" }).click();
  await expect(dialog.getByText(/Study sessions confirmed and saved/)).toBeVisible();
}

// The desktop assistant is an inline panel that stays open, and Compass starts the review of new
// updates in chat by itself on Today. Elsewhere the banner offers Open Compass; press it if it is there.
async function startReview(page: Page) {
  const open = page.getByRole("button", { name: "Open Compass", exact: true });
  // The banner can vanish while Compass marks the updates as reviewed, so a missed click is fine.
  if (await open.isVisible().catch(() => false)) await open.click({ timeout: 2000 }).catch(() => {});
}

async function trigger(consolePage: Page, title: RegExp) {
  await consolePage.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Trigger" }).click();
}

test("console event reaches Compass, the offline agent proposes fixes, approval saves them, Undo restores the plan", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await connectAll(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await planAndConfirm(page);
  await expect(page.getByRole("heading", { name: "Your study plan" })).toBeVisible();
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions.map((s: { start: string }) => s.start));
  expect(before).toHaveLength(3);

  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await expect(consolePage.getByRole("heading", { name: /Demo console/ })).toBeVisible();
  await expect(consolePage.getByRole("navigation", { name: "Primary" })).toHaveCount(0); // no student navigation in the presenter window
  await expect(consolePage.getByRole("navigation", { name: "Console sections" }).first()).toBeVisible();
  await trigger(consolePage, /Extend the Lab 6 report deadline/);

  await expect(page.getByRole("status").filter({ hasText: /2 updates from Moodle and Email/ })).toBeVisible({ timeout: 8000 });
  await startReview(page);
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await expect(dialog.getByText("Review the impact", { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByText(/Moodle moved the Lab 6|Deadline for Lab 6/).first()).toBeVisible();
  await expect(dialog.getByText("Not saved").first()).toBeVisible();

  await dialog.getByRole("button", { name: /^Approve 2 changes/ }).click();
  await expect(dialog.getByRole("button", { name: "Undo" }).first()).toBeVisible();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));
  expect(after.studySessions.map((s: { start: string }) => s.start)).not.toEqual(before);
  expect(after.reminders).toHaveLength(1);
  // Reviewed updates stop showing as new. Check the stored state.
  const ack = await page.evaluate(() => JSON.parse(localStorage.getItem("compass:acknowledged:v1") ?? "[]"));
  expect(ack).toHaveLength(2);

  await dialog.getByRole("button", { name: "Undo" }).first().click();
  await expect(dialog.getByRole("button", { name: /^Approve 2 changes/ })).toBeVisible();
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));
  expect(restored.studySessions.map((s: { start: string }) => s.start)).toEqual(before);
  expect(restored.reminders).toHaveLength(0);
  const ackAfterUndo = await page.evaluate(() => JSON.parse(localStorage.getItem("compass:acknowledged:v1") ?? "[]"));
  expect(ackAfterUndo).toHaveLength(0);
  expect(errors).toEqual([]);
});

test("noise emails and a planted instruction produce no change to the plan", async ({ page, context }) => {
  await connectAll(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await planAndConfirm(page);
  const before = await page.evaluate(() => localStorage.getItem("xmum-compass:v1"));
  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await trigger(consolePage, /two noise emails/);
  // On Today, Compass reviews the two emails in chat by itself, so the banner may already be gone.
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await expect(dialog.getByText(/You have won a RM500 voucher/).first()).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByText(/Possible unsafe credential request/).first()).toBeVisible();
  // Notes that only mark notices as reviewed save on their own, with an Undo.
  await expect(dialog.getByText(/marked as reviewed/).first()).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByRole("button", { name: /Approve selected/ })).toHaveCount(0);
  await expect(dialog.getByText(/Move study session|Remove study session/)).toHaveCount(0);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}"));
  expect(after.studySessions).toHaveLength(3);
  expect(JSON.stringify(after.studySessions)).toBe(JSON.stringify(JSON.parse(before ?? "{}").studySessions));
});

test("an unclear email becomes a question with a draft, never a change", async ({ page, context }) => {
  await connectAll(page);
  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await trigger(consolePage, /unclear email/);
  await expect(page.getByRole("status").filter({ hasText: /1 update from Email/ })).toBeVisible({ timeout: 8000 });
  await startReview(page);
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await expect(dialog.getByText("Not sure, so asking you")).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByText(/gives no exact date/i).first()).toBeVisible();
  await dialog.getByRole("button", { name: /Ask Dr\. Ooi/ }).click();
  await expect(dialog.getByText("Not sent yet")).toBeVisible();
  await dialog.getByRole("button", { name: "Send email" }).click();
  await expect(dialog.getByText("Sent in the demo, not delivered anywhere")).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Open in mail app" })).toHaveAttribute("href", /^mailto:dr\.ooi@demo\.invalid/);
});

test("Moodle going down is reported once and Retry recovers", async ({ page, context }) => {
  await connectAll(page);
  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await trigger(consolePage, /Take Moodle down/);
  const banner = page.getByRole("status").filter({ hasText: /unavailable/ });
  await expect(banner).toBeVisible({ timeout: 8000 });
  await expect(banner).toContainText(/Moodle is unavailable/);
  await banner.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("status").filter({ hasText: /unavailable/ })).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByText("Unavailable", { exact: true })).toHaveCount(0);
});

test("ticking a deadline in Compass warns that Moodle still shows it as not submitted", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const due = page.getByRole("region", { name: "Upcoming" });
  // The compact card lists one item; View all shows the rest, including Lab 6.
  const showAll = async () => { const all = due.getByRole("button", { name: "View all" }); if (await all.isVisible().catch(() => false)) await all.click(); };
  await showAll();
  await due.getByRole("button", { name: /^Mark Lab 6/ }).click();
  await expect(due.getByText("Marked done here, but not submitted in Moodle yet")).toHaveCount(0); // Moodle not connected: nothing to compare
  await connectAll(page);
  await page.goto("/", { waitUntil: "networkidle" });
  await showAll();
  await expect(due.getByText("Marked done here, but not submitted in Moodle yet")).toBeVisible();
  await due.getByRole("button", { name: /^Mark Lab 6/ }).click(); // untick: the warning goes
  await expect(due.getByText("Marked done here, but not submitted in Moodle yet")).toHaveCount(0);
});

test("the console is not linked from the student navigation and works without any student chrome", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.locator('a[href="/demo"]')).toHaveCount(0);
  await page.goto("/demo", { waitUntil: "networkidle" });
  await expect(page.getByRole("button", { name: /Ask Compass/ })).toHaveCount(0);
});

test.describe("narrow screens", () => {
  test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  test("Connections, the console, the library and the help desk fit 320px without horizontal scrolling", async ({ page }) => {
    for (const path of ["/connections", "/demo", "/demo/library", "/demo/mail", "/demo/aska", "/library", "/helpdesk"]) {
      await page.goto(path, { waitUntil: "networkidle" });
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, `${path} should not scroll horizontally`).toBeLessThanOrEqual(320);
    }
  });
});
