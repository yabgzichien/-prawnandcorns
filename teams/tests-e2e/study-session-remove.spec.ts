import { expect, test, type Page } from "@playwright/test";

// A saved study session must be removable from the screen that shows it. Since My plans left Today, that screen is the
// Master calendar: tapping the session opens its detail card, which offers Remove, with the same Undo a deleted entry gets.

const savedSessions = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []);

/** Approves the Daily briefing's suggested study block, as in today-plan.spec.ts, and returns what was saved. */
async function approveSuggestedStudyTime(page: Page) {
  await page.goto("/today", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Daily briefing" }).getByRole("button", { name: "Why & details" }).click();
  await page.getByRole("region", { name: "Suggested plan" }).getByRole("button", { name: "Preview suggested plan" }).click();
  await page.getByRole("dialog", { name: "Review suggested plan" }).getByRole("button", { name: "Confirm & save study time" }).click();
  await expect(page.getByText("Study time saved", { exact: true })).toBeVisible();
  await expect.poll(async () => (await savedSessions(page)).length).toBe(1);
  const [session] = await savedSessions(page);
  expect(session).toMatchObject({ start: "2026-11-23T13:20:00+08:00", end: "2026-11-23T14:20:00+08:00" });
  return session as { id: string; title: string };
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const sessionBlock = (page: Page, title: string) =>
  page.getByRole("region", { name: "Master calendar" }).getByRole("button", { name: `Study session: ${title}, 13:20 to 14:20, saved in this browser` });

test("a saved study session can be removed from the calendar, undone, and stays gone after a reload", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await approveSuggestedStudyTime(page);
  const block = sessionBlock(page, session.title);
  // Anchored, so the "Undone: Removed study session" toast never stands in for this one.
  const toast = page.getByRole("status").filter({ hasText: new RegExp(`^Removed study session: ${escape(session.title)}`) });

  await block.click();
  const card = page.getByRole("dialog", { name: `Study session: ${session.title}` });
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Remove study session" }).click();
  await expect(card).toHaveCount(0);
  await expect(toast).toBeVisible();
  await expect(block).toHaveCount(0);
  expect(await savedSessions(page)).toEqual([]);

  // Every removal can be undone, and Undo saves again before it says so.
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(`Undone: Removed study session: ${session.title}`)).toBeVisible();
  await expect(block).toHaveCount(1);
  expect(await savedSessions(page)).toEqual([session]);

  await block.click();
  await card.getByRole("button", { name: "Remove study session" }).click();
  // The earlier toast may still be animating out, so check the newest one.
  await expect(toast.last()).toBeVisible();
  await expect(block).toHaveCount(0);

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("region", { name: "Master calendar" })).toBeVisible();
  expect(await savedSessions(page)).toEqual([]);
  await expect(block).toHaveCount(0);
  // With nothing saved for today, the briefing offers the suggestion again instead of "Study time saved".
  await page.getByRole("region", { name: "Daily briefing" }).getByRole("button", { name: "Why & details" }).click();
  await expect(page.getByRole("button", { name: "Preview suggested plan" })).toBeVisible();
  await expect(page.getByText("Study time saved", { exact: true })).toHaveCount(0);
});

test("other calendar items keep their detail card without a Remove button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/today", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Master calendar" }).getByRole("button", { name: /^Class: / }).first().click();
  const card = page.getByRole("dialog", { name: /^Class: / });
  await expect(card).toBeVisible();
  await expect(card.getByRole("button", { name: "Remove study session" })).toHaveCount(0);
});

test("a failed save keeps the study session and never says it was removed", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const session = await approveSuggestedStudyTime(page);
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "xmum-compass:v1") throw new DOMException("Storage is full", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await sessionBlock(page, session.title).click();
  await page.getByRole("dialog", { name: `Study session: ${session.title}` }).getByRole("button", { name: "Remove study session" }).click();
  await expect(page.getByText("Unable to save in this browser, so nothing was removed.")).toBeVisible();
  await expect(page.getByText(`Removed study session: ${session.title}`)).toHaveCount(0);
  await expect(sessionBlock(page, session.title)).toHaveCount(1);
  expect(await savedSessions(page)).toEqual([session]);
});

test("at 320 px the detail card and its Remove button fit without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const session = await approveSuggestedStudyTime(page);
  await sessionBlock(page, session.title).click();
  const card = page.getByRole("dialog", { name: `Study session: ${session.title}` });
  const remove = card.getByRole("button", { name: "Remove study session" });
  await expect(remove).toBeVisible();
  for (const target of [card, remove, card.getByRole("button", { name: "Close", exact: true }), card.getByRole("link", { name: "Open" })]) {
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await remove.click();
  await expect(card).toHaveCount(0);
  expect(await savedSessions(page)).toEqual([]);
});
