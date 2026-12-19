import { expect, test, type Page } from "@playwright/test";
import { SCENARIO_EVENTS } from "../src/lib/world/events";

async function connect(page: Page) {
  await page.goto("/connections");
  for (let i = 0; i < 4; i++) {
    await page.getByRole("button", { name: "Connect", exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/Last read at/)).toHaveCount(i + 1);
  }
  await page.goto("/today");
  await expect(page.getByRole("button", { name: "Ask Compass" })).toBeVisible();
}

const results = [
  /ENG1101.*14:00/i, /A1-210/, /Lab 6/, /Problem Set/i, /ENG1101/, /instalment/i,
  /Flip-Flops/, /Robotics/i, /spam|password|suspicious|newsletter/i, /quiz/i,
  /Moodle.*unavailable|could not reach Moodle/i, /road closure|construction/i, /group rooms/i, /N205/, /17:00 to 21:00/,
];
const shortcuts = [
  ["new assignment", 6], ["deadline conflict", 3], ["class cancelled", 4],
  ["unclear quiz email", 9], ["club invitation", 7], ["newsletter and unsafe email", 8],
] as const;

for (const [index, event] of SCENARIO_EVENTS.entries()) {
  for (const shortcut of [undefined, ...shortcuts.filter(([, i]) => i === index).map(([title]) => title)]) {
    test(`closed chat to review: ${shortcut ?? event.id}`, async ({ page, context }) => {
      await page.addInitScript(() => {
        const connections = Object.fromEntries(["moodle", "ac", "finance", "mail"].map(id =>
          [id, { token: "demo-test", connectedAt: "2026-11-23T13:20:00+08:00" }]));
        localStorage.setItem("compass:connections:v1", JSON.stringify(connections));
      });
      await page.goto("/today");
      await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("compass:sync:v1") ?? "{}").snapshot?.asOf ?? {}).length), { timeout: 15000 }).toBe(4);
      const demo = await context.newPage();
      await demo.goto("/demo", {waitUntil: "networkidle"});
      const trigger = shortcut ? demo.getByRole("button", { name: "Trigger " + shortcut, exact: true })
        : demo.getByRole("listitem").filter({ hasText: event.title }).getByRole("button", { name: "Trigger", exact: true });
      await trigger.click();
      await page.bringToFront();
      const banner = page.getByRole("status").filter({ hasText: results[index] });
      await expect(banner.first()).toBeVisible({ timeout: 10000 });
      await expect(page.getByLabel("Compass assistant", { exact: true })).toBeHidden();
      await banner.getByRole("button", { name: event.id === "new-moodle-assignment" ? "Review with Compass" : "Open Compass", exact: true }).click();
      const messages = page.locator("[data-agent-response]");
      await expect(messages.last()).toContainText(results[index], { timeout: 10000 });
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? [])).toEqual([]);
      if (shortcut === "new assignment") {
        await page.keyboard.press("Escape");
        await demo.getByRole("button", { name: "Simulate 24 hours" }).click();
        await expect(page.getByRole("status").filter({ hasText: /24 hours simulated/ })).toBeVisible();
        await page.getByRole("button", { name: "Open Compass", exact: true }).click();
        await expect(messages.last()).toContainText("24 hours simulated");
      }
    });
  }
}

async function eventEditor(page: Page, date: string, start: string) {
  const calendar = page.locator('details[data-widget="calendar"]');
  if (!await calendar.evaluate((el: HTMLDetailsElement) => el.open)) await calendar.locator(":scope > summary").click();
  await calendar.getByRole("button", { name: "Add to calendar or to-do" }).click();
  const editor = page.getByRole("dialog", { name: "Add to calendar" });
  await editor.getByLabel("Title").fill("Club meeting");
  await editor.getByLabel("Date", { exact: true }).fill(date);
  await editor.getByLabel("Starts").fill(start);
  return editor;
}
const savedEvents = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").personalEvents ?? []);

test("a conflicting draft previews a free hour before saving", async ({ page }) => {
  await page.goto("/today", { waitUntil: "networkidle" });
  const editor = await eventEditor(page, "2026-11-24", "09:00");
  await expect(editor.getByRole("status")).toContainText("MAT1101");
  await editor.getByRole("group", { name: "Compass suggests" }).getByRole("button").first().click();
  await expect(editor.getByRole("status")).toContainText("Draft time:");
  expect(await savedEvents(page)).toHaveLength(0);
  await editor.getByRole("button", { name: "Add to calendar" }).click();
  await expect.poll(() => savedEvents(page)).toHaveLength(1);
  expect((await savedEvents(page))[0].start).not.toContain("T09:00");
});

test("a make-up class offers a separate confirmed move with Undo", async ({ page, context }) => {
  await connect(page);
  const editor = await eventEditor(page, "2026-11-23", "14:00");
  await editor.getByRole("button", { name: "Add to calendar" }).click();
  await expect.poll(() => savedEvents(page)).toHaveLength(1);
  const original = await savedEvents(page);
  const demo = await context.newPage();
  await demo.goto("/demo", { waitUntil: "networkidle" });
  await demo.getByRole("listitem").filter({ hasText: /Add a Monday make-up/ }).getByRole("button", { name: "Trigger" }).click();
  await page.bringToFront();
  await page.getByRole("button", { name: "Open Compass", exact: true }).click();
  await page.getByRole("button", { name: "Review new event time" }).click();
  expect(await savedEvents(page)).toEqual(original);
  await page.getByRole("button", { name: "Confirm new event time" }).click();
  await expect.poll(() => savedEvents(page)).not.toEqual(original);
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect.poll(() => savedEvents(page)).toEqual(original);
});

test("search, filters, early trigger, first connection and replay work without erasing plans", async ({ page, context }) => {
  await page.goto("/today", { waitUntil: "networkidle" });
  const demo = await context.newPage();
  await demo.goto("/demo", { waitUntil: "networkidle" });
  const filters = demo.getByRole("group", { name: "Filter by who is acting" });
  const cards = demo.getByRole("listitem").filter({ has: demo.getByRole("heading", { level: 3 }) });
  for (const group of [...new Set(SCENARIO_EVENTS.map(e => e.group)), "All"]) {
    await filters.getByRole("button", { name: group, exact: true }).click();
    await expect(cards).toHaveCount(SCENARIO_EVENTS.filter(e => group === "All" || e.group === group).length);
  }
  await demo.getByRole("searchbox").or(demo.getByRole("textbox", { name: "Search events" })).fill("new Moodle assignment");
  await expect(cards).toHaveCount(1);
  const guide = demo.getByRole("complementary", { name: "Run guide" });
  await guide.getByRole("button", { name: "Show", exact: true }).click();
  await guide.getByRole("button", { name: "Hide", exact: true }).click();
  await cards.locator("summary").click();
  await expect(cards.locator("details")).toHaveAttribute("open", "");
  const trigger = cards.getByRole("button", { name: "Trigger", exact: true });
  await trigger.click();
  await expect(page.getByRole("status").filter({ hasText: "Connect Moodle" })).toBeVisible();
  await page.goto("/connections", { waitUntil: "networkidle" });
  await page.getByRole("region", { name: "Moodle" }).getByRole("button", { name: "Connect", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
  const banner = page.getByRole("status").filter({ hasText: /Flip-Flops/ });
  await banner.getByRole("button", { name: "Review with Compass", exact: true }).click();
  const chat = page.locator("[data-agent-response]").filter({ hasText: /Flip-Flops/ });
  await expect(chat).toHaveCount(1);
  await page.getByRole("button", { name: "Approve 1 change", exact: true }).click();
  const sessions = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").studySessions ?? []);
  await expect.poll(sessions).toHaveLength(1);
  await page.keyboard.press("Escape");
  await guide.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(demo.getByRole("button", { name: "Trigger new assignment", exact: true })).toBeEnabled();
  await trigger.click();
  await banner.getByRole("button", { name: "Review with Compass", exact: true }).click();
  await expect(page.locator("[data-agent-response]").filter({hasText:"Previously approved:"})).toHaveCount(1);
  await expect(chat).toHaveCount(1);
  await expect(page.locator("[data-agent-response]").last()).toContainText("Flip-Flops");
  expect(await sessions()).toHaveLength(1);
  await demo.getByRole("button", { name: "Reset scenario", exact: true }).click();
  await expect(trigger).toBeEnabled();
});

test("a fixed invitation with an existing commitment offers a catch-up without changing the invitation", async ({ page, context }) => {
  await connect(page);
  const editor = await eventEditor(page, "2026-11-25", "19:00");
  await editor.getByRole("button", { name: "Add to calendar" }).click();
  await expect.poll(() => savedEvents(page)).toHaveLength(1);
  const demo = await context.newPage();
  await demo.goto("/demo", { waitUntil: "networkidle" });
  await demo.getByRole("button", { name: "Trigger club invitation" }).click();
  await page.getByRole("button", { name: "Open Compass", exact: true }).click();
  await expect(page.getByText(/Ask the organiser for notes/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Add to your calendar:.*19:00/ })).toBeVisible();
  expect(await savedEvents(page)).toHaveLength(1);
});

test("phone Timetable opens the shared editor and keeps a personal event editable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/timetable", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /Tue/ }).click();
  await page.getByRole("button", { name: "Add to calendar" }).click();
  const editor = page.getByRole("dialog", { name: "Add to calendar" });
  await editor.getByLabel("Title").fill("Club meeting");
  await editor.getByLabel("Starts").fill("09:00");
  await editor.getByRole("group", { name: "Compass suggests" }).getByRole("button").first().click();
  await editor.getByRole("button", { name: "Add to calendar" }).click();
  await page.getByRole("button", { name: /08:00 to 09:00.*Club meeting/ }).click();
  await expect(page.getByRole("dialog", { name: "Edit entry" }).getByLabel("Title")).toHaveValue("Club meeting");
});
