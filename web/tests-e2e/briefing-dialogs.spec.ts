import { test, expect } from "@playwright/test";
import { EVENTS } from "../src/lib/data/life";
import { NOTICES } from "../src/lib/data/academics";
import { DEMO_NOW } from "../src/lib/time";

test("Next Class groups time and room above the class name", async ({ page }) => {
  await page.goto("/today");
  const card = page.locator('.brief-blocks > button[data-tone="0"]');
  await expect(card.locator("time")).toHaveText("16:00");
  await expect(card.locator(".brief-class-room")).toContainText("A3-601");
  await expect(card.locator(".brief-class-name")).toHaveText("ENG1101 Lecture");
  await expect(card.getByRole("list")).toHaveCount(0);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await card.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    const time = await card.locator("time").boundingBox();
    const room = await card.locator(".brief-class-room").boundingBox();
    const name = await card.locator(".brief-class-name").boundingBox();
    expect(name!.y).toBeGreaterThanOrEqual(Math.max(time!.y + time!.height, room!.y + room!.height));
    if (width === 1440) {
      expect(room!.x).toBeGreaterThan(time!.x + time!.width);
      expect(Math.abs((room!.y + room!.height / 2) - (time!.y + time!.height / 2))).toBeLessThan(2);
    }
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await card.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Today's schedule" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
});

test("Smart Breaks explains the free window visually without repeated prose", async ({ page }) => {
  await page.goto("/today");
  const card = page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: /^Smart Breaks$/ }) });
  await expect(card.locator("li")).toHaveText(["13:20 to 16:00", "Lab 6: Loops & Arrays"]);
  await card.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".brief-gap-duration")).toHaveText("2h 40mavailable");
  await expect(dialog.getByRole("figure")).toHaveAccessibleName("Free window from 13:20 to 16:00, 160 minutes");
  await expect(dialog.getByRole("heading", { name: "Lab 6: Loops & Arrays", exact: true })).toBeVisible();
  await expect(dialog).toContainText("Suggested, not saved");
  await expect(dialog.locator(".brief-gap-reason")).toContainText("cancelled MAT1101 Tutorial");
  await expect(dialog).not.toContainText("Use 13:20");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await expect(dialog.locator("figcaption")).toBeVisible();
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
});

test("To-do uses smaller matching due-date badges", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "xmum-compass:v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.todos = [
      { id: "badge-task", title: "Demo task", description: "Bring the club notes", due: "2026-11-27", category: "Activities", done: false },
      { id: "badge-done", title: "Demo completed task", due: "2026-11-22", done: true },
      { id: "overlap-task", title: "Interview", due: "2026-11-24", time: "09:00", done: false },
    ];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  await page.goto("/today");
  await page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: /^To-do$/ }) }).click();
  const dialog = page.getByRole("dialog");
  const row = dialog.getByRole("listitem").filter({ hasText: "Demo task" });
  await expect(row.locator(".brief-todo-description")).toHaveText("Bring the club notes");
  await expect(row.locator(".brief-due-badge-small")).toHaveCSS("width", "128px");
  await expect(row.locator(".brief-due-badge-small")).toContainText("Upcoming");
  await expect(row.locator(".brief-due-badge-small")).toContainText("Due Fri 27 Nov");
  await expect(dialog.getByRole("listitem").filter({ hasText: "Demo completed task" })).toContainText("Completed");
  const conflict = dialog.getByRole("button", { name: "Show schedule overlap for Interview" });
  await conflict.click();
  await expect(dialog.getByRole("status")).toContainText("Due during MAT1101 Lecture, 09:00 to 11:00.");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("To-do dialog can add, edit, and remove a manual task", async ({ page }) => {
  await page.goto("/today");
  await page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: /^To-do$/ }) }).click();
  const dialog = page.getByRole("dialog");

  await dialog.getByRole("button", { name: "Add to-do" }).click();
  await dialog.getByLabel("Title").fill("Revise lecture 4");
  await dialog.getByLabel("Section").selectOption("Activities");
  await dialog.getByLabel("Description").fill("Bring summary sheet");
  await dialog.getByRole("button", { name: "Add to-do" }).click();

  const row = dialog.getByRole("listitem").filter({ hasText: "Revise lecture 4" });
  await expect(row).toBeVisible();
  await expect(row.locator(".brief-todo-description")).toHaveText("Bring summary sheet");

  await row.getByRole("button", { name: "Edit Revise lecture 4" }).click();
  await dialog.getByLabel("Title").fill("Revise lecture 5");
  await dialog.getByRole("button", { name: "Save changes" }).click();

  const updated = dialog.getByRole("listitem").filter({ hasText: "Revise lecture 5" });
  await expect(updated).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await updated.getByRole("button", { name: "Remove Revise lecture 5" }).click();
  await expect(updated).toHaveCount(0);
  await dialog.getByRole("button", { name: "Undo" }).click();
  await expect(updated).toBeVisible();
  await expect(updated).toContainText("Bring summary sheet");
});

test("deadline dates sit in coloured urgency badges beside assignment names", async ({ page }) => {
  await page.goto("/today");
  const card = page.locator(".brief-blocks > button").filter({ hasText: "Deadlines" });
  await expect(card.locator("strong")).toHaveText("1 overdue, 1 urgent");
  await card.click();
  const dialog = page.getByRole("dialog");
  const colours = new Set<string>();
  for (const [title, urgency, label] of [["Vocabulary Quiz 4", "overdue", "Overdue"], ["Lab 6: Loops & Arrays", "urgent", "Urgent"], ["Quiz 3: Boolean Algebra", "upcoming", "Upcoming"]]) {
    const row = dialog.getByRole("listitem").filter({ hasText: title });
    const badge = row.locator(".brief-due-badge");
    await expect(badge).toHaveAttribute("data-urgency", urgency);
    await expect(badge).toContainText(label);
    await expect(badge).toContainText("Due ");
    await expect(badge).toHaveCSS("border-radius", "12px");
    colours.add(await badge.evaluate(node => getComputedStyle(node).backgroundColor));
    const nameBox = await row.getByRole("heading").boundingBox();
    const badgeBox = await badge.boundingBox();
    expect(badgeBox!.x).toBeGreaterThan(nameBox!.x + nameBox!.width);
  }
  expect(colours.size).toBe(3);
  const badgeSizes = await dialog.locator(".brief-due-badge").evaluateAll(nodes => nodes.map(node => {
    const { x, width, height } = node.getBoundingClientRect();
    return { x, width, height };
  }));
  for (const size of badgeSizes) expect(size).toEqual(badgeSizes[0]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
});

test("expanded schedule shows cancellations and rooms beside larger class titles", async ({ page }) => {
  await page.goto("/today");
  await page.locator(".brief-blocks > button").first().click();
  const dialog = page.getByRole("dialog");
  const notice = dialog.getByRole("status");
  await expect(notice).toContainText("Class cancelled");
  await expect(notice).toContainText("MAT1101 Tutorial");
  await expect(notice).toContainText("14:00 to 16:00");
  await expect(notice.getByRole("link")).toHaveCount(0);
  const row = dialog.locator(".brief-schedule-row").filter({ hasText: "CST1101 Lecture" });
  await expect(row.getByRole("heading")).toHaveCSS("font-size", "19.2px");
  await expect(row.getByRole("link", { name: "View on campus map" })).toHaveAttribute("href", "/hub?section=map&focus=A2-203");
  const title = await row.getByRole("heading").boundingBox();
  const room = await row.locator(".brief-schedule-room").boundingBox();
  expect(room!.x).toBeGreaterThan(title!.x + title!.width);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await expect(notice).toBeVisible();
});

test("briefing popup motion reverses for each dismissal method", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/today");
  const cards = page.locator(".brief-blocks > button");
  const dialog = page.getByRole("dialog");
  const background = page.locator(".brief-title");
  const before = await background.boundingBox();
  for (let i = 0; i < 5; i++) {
    await cards.nth(i).click();
    await expect(dialog).toBeVisible();
    await dialog.evaluate(async node => {
      const motion = node.getAnimations().find(animation => animation.effect instanceof KeyframeEffect && animation.effect.getKeyframes().some(frame => frame.transform));
      if (!motion) throw new Error("Missing popup transform animation");
      await motion.finished;
    });
    const during = await background.boundingBox();
    expect(during!.x).toBeCloseTo(before!.x, 1);
    expect(during!.width).toBeCloseTo(before!.width, 1);
    if (i % 3 === 0) await dialog.getByRole("button", { name: "Close briefing" }).click();
    else if (i % 3 === 1) await page.keyboard.press("Escape");
    else await page.mouse.click(5, 5);
    await expect(dialog).not.toBeVisible();
    await expect(cards.nth(i)).toBeFocused();
    const after = await background.boundingBox();
    expect(after!.x).toBeCloseTo(before!.x, 1);
    expect(after!.width).toBeCloseTo(before!.width, 1);
  }
  await cards.first().click();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(cards.first()).toBeFocused();
});

test("briefing cards open independent content dialogs", async ({ page }) => {
  await page.goto("/today");
  for (const title of ["Next Class", "Deadlines", "To-do", "Smart Breaks", "On Campus"]) {
    const card = page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: new RegExp(`^${title}$`) }) });
    await card.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    const viewport = await page.evaluate(() => ({ width: document.documentElement.getBoundingClientRect().width, height: window.innerHeight }));
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x + box!.width / 2 - viewport.width / 2)).toBeLessThan(3);
    expect(Math.abs(box!.y + box!.height / 2 - viewport.height / 2)).toBeLessThan(3);
    await expect(dialog).toHaveCSS("background-color", "rgb(250, 247, 237)");
    await expect(dialog.getByRole("heading", { name: title === "Next Class" ? "Today's schedule" : title, exact: true })).toBeVisible();
    await expect(page.locator('[data-assistant-mode="side"], [data-assistant-mode="fullscreen"]')).toHaveCount(0);
    if (title === "To-do") for (const category of ["Study", "Activities", "Personal"]) await expect(dialog.getByRole("heading", { name: category, exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(card).toBeFocused();
  }
});


test("On Campus shows existing campus records in a readable popup", async ({ page }) => {
  await page.goto("/today");
  const events = EVENTS.filter(event => Date.parse(`${event.date}T${event.end}:00+08:00`) > DEMO_NOW.getTime())
    .sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`));
  const card = page.locator(".brief-blocks > button").filter({ has: page.locator("span", { hasText: /^On Campus$/ }) });
  await expect(card.locator("strong")).toHaveText(`${events.length} upcoming`);
  await expect(card.locator("li")).toHaveText(events.slice(0, 2).map(event => event.title));
  await card.click();
  const dialog = page.getByRole("dialog");
  for (const event of events) {
    const row = dialog.getByRole("listitem").filter({ hasText: event.title });
    await expect(row).toContainText(`${event.start} to ${event.end}`);
    await expect(row).toContainText(event.where);
    await expect(row.locator("time")).toHaveAttribute("datetime", event.date);
  }
  for (const notice of NOTICES.filter(notice => notice.kind === "admin")) {
    const summary = dialog.locator("summary").filter({ hasText: notice.title });
    await expect(dialog.locator(".brief-campus-notice > div")).not.toBeVisible();
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(dialog.locator(".brief-campus-notice > div")).toBeVisible();
    await expect(dialog).toContainText(notice.title);
    await expect(dialog).toContainText(notice.body);
    await expect(dialog).toContainText(notice.source);
  }
  await expect(dialog).not.toContainText("Suggested, not saved");
  await expect(dialog.locator("footer")).toContainText("Simulated campus data");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(card).toBeFocused();
});
