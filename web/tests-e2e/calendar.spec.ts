import { expect, test, type Page } from "@playwright/test";

const calendar = (page: Page) => page.locator('details[data-widget="calendar"]');
const open = async (page: Page, view = "Week") => { await page.goto("/today", { waitUntil: "networkidle" }); await calendar(page).locator(":scope > summary").click(); await expect(calendar(page)).toHaveAttribute("open", ""); if (view === "Week") await calendar(page).getByRole("tab", { name: "Week" }).click(); return calendar(page); };

test("a fresh visit opens Week and Today shows the to-do list", async ({ page }) => {
  const cal = await open(page, "Today");
  await expect(page.locator('details[data-widget="calendar"]')).toHaveCount(1);
  for (const name of ["Up next", "Due soon", "Class changes", "Today", "Find a room", "Clubs & events"]) await expect(page.getByRole("region", { name, exact: true })).toHaveCount(0);
  await expect(cal.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
  await cal.getByRole("tab", { name: "To-do" }).click();
  await expect(cal.getByRole("tab", { name: "To-do" })).toHaveAttribute("aria-selected", "true");
  await expect(cal.getByRole("region", { name: "To-do list" })).toBeVisible();
});

test("to-do descriptions survive quick add, calendar editing, briefing and reload", async ({ page }) => {
  const cal = await open(page);
  await cal.getByRole("tab", { name: "To-do" }).click();
  const list = cal.getByRole("region", { name: "To-do list" });
  await list.getByRole("textbox", { name: "New to-do" }).fill("Prepare interview");
  await list.getByRole("textbox", { name: /^Description/ }).fill("Bring portfolio and questions");
  await list.getByLabel(/^Due date/).fill("2026-11-24");
  await list.getByRole("button", { name: "Add this to-do" }).click();
  await expect(list.getByText("Bring portfolio and questions")).toBeVisible();
  await expect(list.getByRole("textbox", { name: /^Description/ })).toHaveValue("");

  await cal.getByRole("tab", { name: "Week" }).click();
  await cal.getByRole("button", { name: /^To-do: Prepare interview/ }).click();
  const editor = page.getByRole("dialog", { name: "Edit entry" });
  await expect(editor.getByRole("textbox", { name: /^Description/ })).toHaveValue("Bring portfolio and questions");
  await editor.getByRole("textbox", { name: /^Description/ }).fill("Bring updated portfolio");
  await editor.getByRole("button", { name: "Save" }).click();

  await page.locator(".brief-blocks > button").filter({ hasText: "To-do" }).click();
  const briefing = page.getByRole("dialog");
  await expect(briefing.getByRole("listitem").filter({ hasText: "Prepare interview" }).locator(".brief-todo-description")).toHaveText("Bring updated portfolio");
  await briefing.getByRole("button", { name: "Close briefing" }).click();
  await page.reload({ waitUntil: "networkidle" });
  await cal.locator(":scope > summary").click();
  await cal.getByRole("tab", { name: "To-do" }).click();
  await expect(list.getByText("Bring updated portfolio")).toBeVisible();
});

test("to-do list warns when a due time falls during class", async ({ page }) => {
  const cal = await open(page);
  await cal.getByRole("tab", { name: "To-do" }).click();
  const list = cal.getByRole("region", { name: "To-do list" });
  await list.getByRole("textbox", { name: "New to-do" }).fill("Submit notes");
  await list.getByLabel(/^Due date/).fill("2026-11-23");
  await list.getByLabel(/^Due time/).fill("10:30");
  await expect(list.getByRole("status")).toContainText("Due during CST1101 Lecture");
  await list.getByRole("button", { name: "Add this to-do" }).click();
  const task = list.getByRole("button", { name: /^Submit notes,/ });
  await expect(task).toContainText("Due during CST1101 Lecture");
  await task.click();
  const editor = page.getByRole("dialog", { name: "Edit entry" });
  await expect(editor.getByRole("status")).toContainText("Due during CST1101 Lecture");
  await editor.getByLabel(/^Due time/).fill("12:00");
  await expect(editor.getByRole("status")).toHaveCount(0);
});

test("Week view marks a to-do due during a lecture", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(() => {
    const key = "xmum-compass:v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.todos = [{ id: "interview", title: "Interview", due: "2026-11-24", time: "09:00", done: false }];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  const cal = await open(page);
  const task = cal.getByRole("button", { name: /To-do: Interview.*due during a scheduled item/ });
  await expect(task).toBeVisible();
  await expect(task.locator("..")).toHaveCSS("background-color", "rgb(215, 233, 251)");
  await expect(task.locator("svg")).toBeVisible();
});

test("the week grid shows the classes, a Now line, the strip, an overdue notice and the cancelled class in words", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00+08:00"));
  const cal = await open(page);
  await expect(cal.getByRole("listitem", { name: "Now, 13:20" })).toHaveCount(1);
  await expect(cal.getByRole("button", { name: /^Class: MAT1101 Tutorial, 14:00 to 16:00, Cancelled$/ })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Class: CST1101 Lecture, 10:00 to 12:00$/ })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Deadline: Lab 6: Loops & Arrays, 23:59$/ })).toBeVisible();
  await expect(cal.getByText("1 overdue", { exact: true })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Deadline: Vocabulary Quiz 4/ })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Campus event: Hack-day/ })).toBeVisible();
});

test("blocks that overlap in time sit side by side, never on top of each other", async ({ page }) => {
  await page.addInitScript(() => {
    try { const k = "xmum-compass:v1"; const s = JSON.parse(localStorage.getItem(k) ?? "{}"); s.personalEvents = [{ id: "pe-x", title: "Dentist", start: "2026-11-23T10:30:00+08:00", end: "2026-11-23T11:30:00+08:00" }]; localStorage.setItem(k, JSON.stringify(s)); } catch {}
  });
  const cal = await open(page);
  const a = await cal.getByRole("button", { name: /^Class: CST1101 Lecture, 10:00 to 12:00, overlaps another scheduled item$/ }).boundingBox();
  const b = await cal.getByRole("button", { name: /^Calendar entry: Dentist/ }).boundingBox();
  expect(a && b).toBeTruthy();
  expect(a!.x + a!.width <= b!.x + 1 || b!.x + b!.width <= a!.x + 1, "the two blocks share the day column without covering each other").toBe(true);
});

test("overlapping scheduled blocks are marked in the week grid", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "xmum-compass:v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.personalEvents = [{ id: "meeting", title: "Meeting", start: "2026-11-23T10:30:00+08:00", end: "2026-11-23T11:30:00+08:00" }];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  const cal = await open(page);
  await expect(cal.getByRole("button", { name: /Class: CST1101 Lecture.*overlaps another scheduled item/ })).toBeVisible();
  await expect(cal.getByRole("button", { name: /Calendar entry: Meeting.*overlaps another scheduled item/ })).toBeVisible();
});

test("Previous, Next and Today move the week, and a fee date opens a popup that leads to Finance", async ({ page }) => {
  const cal = await open(page);
  await cal.getByRole("button", { name: "Next week" }).click();
  await expect(cal.getByRole("heading", { name: "Mon 30 Nov to Sun 6 Dec" })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Midterm: MAT1101/ })).toBeVisible();
  await cal.getByRole("button", { name: "Previous week" }).click();
  await expect(cal.getByRole("heading", { name: "Mon 23 Nov to Sun 29 Nov" })).toBeVisible();
  await cal.getByRole("button", { name: "Next week" }).click();
  await cal.getByRole("button", { name: "Today" }).click();
  await expect(cal.getByRole("heading", { name: "Mon 23 Nov to Sun 29 Nov" })).toBeVisible();
  await cal.getByRole("button", { name: "Next week" }).click();
  await cal.getByRole("button", { name: /^Fee due: Tuition instalment 2/ }).click();
  await expect(page).not.toHaveURL(/section=finance/);
  const popup = page.getByRole("dialog", { name: /^Fee due: Tuition instalment 2/ });
  await expect(popup).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await cal.getByRole("button", { name: /^Fee due: Tuition instalment 2/ }).click();
  await popup.getByRole("link", { name: /Open Finance/ }).click();
  await expect(page).toHaveURL(/section=finance/);
});

test("Month shows the weeks, reaches the January exams, and choosing a day opens its week", async ({ page }) => {
  const cal = await open(page);
  await cal.getByRole("tab", { name: "Month" }).click();
  await expect(cal.getByRole("heading", { name: "November 2026" })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Tue 24 Nov, \d+ items?\. Open this week$/ })).toBeVisible();
  await cal.getByRole("button", { name: "Next month" }).click();
  await expect(cal.getByRole("heading", { name: "December 2026" })).toBeVisible();
  await cal.getByRole("button", { name: "Next month" }).click();
  await expect(cal.getByRole("heading", { name: "January 2027" })).toBeVisible();
  await cal.getByRole("button", { name: /^Tue 5 Jan, 1 item/ }).click();
  await expect(cal.getByRole("tab", { name: "Week" })).toHaveAttribute("aria-selected", "true");
  await expect(cal.getByRole("heading", { name: "Mon 4 Jan to Sun 10 Jan" })).toBeVisible();
  await expect(cal.getByRole("button", { name: /^Final exam: CST1101/ })).toBeVisible();
});

test("a saved reminder shows up marked as saved in this browser", async ({ page }) => {
  await page.addInitScript(() => {
    try { const k = "xmum-compass:v1"; const s = JSON.parse(localStorage.getItem(k) ?? "{}"); s.reminders = [{ id: "r-cal", title: "Bring ID to the library", at: "2026-11-24T08:30:00+08:00" }]; localStorage.setItem(k, JSON.stringify(s)); } catch {}
  });
  const cal = await open(page);
  await expect(cal.getByRole("button", { name: /^Reminder: Bring ID to the library.*saved in this browser\. Edit$/ })).toBeVisible();
});

test("no view scrolls sideways on a 320 px phone, and the week shows three days", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const cal = await open(page);
  const fits = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    const wide = await cal.evaluate((el) => [...el.querySelectorAll("*")].filter((c) => c.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map((c) => `${c.tagName}.${String(c.className).slice(0, 40)}`));
    expect(wide).toEqual([]);
  };
  await expect(cal.getByRole("heading", { name: "Mon 23 Nov to Wed 25 Nov" })).toBeVisible();
  await fits();
  await cal.getByRole("tab", { name: "Month" }).click();
  await expect(cal.getByRole("heading", { name: "November 2026" })).toBeVisible();
  await fits();
  await cal.getByRole("tab", { name: "To-do" }).click();
  await expect(cal.getByRole("region", { name: "To-do list" })).toBeVisible();
  await fits();
});

for (const day of [20, 22]) {
  test(`overdue reminder on Dec ${day} keeps every deadline accessible on phones`, async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.setFixedTime(new Date(`2026-12-${day}T09:00:00+08:00`));
    await page.goto("/today", { waitUntil: "networkidle" });
    const cal = calendar(page);
    if (!(await cal.evaluate((el: HTMLDetailsElement) => el.open))) await cal.locator(":scope > summary").click();
    await cal.getByRole("tab", { name: "Week" }).click();
    const notice = cal.getByRole("region", { name: "Overdue items" });
    await expect(notice).toContainText(day === 20 ? "1 overdue" : "3 overdue");
    await notice.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.screenshot({ path: info.outputPath("phone.png") });
    if (day === 22) {
      await expect(notice.getByRole("button")).toHaveCount(0);
      await notice.locator("summary").press("Enter");
      await expect(notice.getByRole("button")).toHaveCount(3);
      await expect(notice.getByText("Tuition instalment 2")).toBeVisible();
      await expect(notice.getByText("Group Presentation Slides")).toBeVisible();
      await page.screenshot({ path: info.outputPath("expanded.png") });
    }
    await notice.getByRole("button", { name: /Vocabulary Quiz 4/ }).press("Enter");
    await expect(page.getByRole("dialog").filter({ hasText: "Vocabulary Quiz 4" })).toBeVisible();
  });
}
