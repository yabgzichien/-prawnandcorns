import { test, expect, type Page } from "@playwright/test";

test.use({ channel: "chromium", launchOptions: process.platform === "darwin" ? { args: ["--use-angle=metal"] } : {} });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-20T10:45:00+08:00"));
});

async function openChat(page: Page) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Ask Compass", exact: true }).click();
  const chat = page.getByLabel("Compass assistant", { exact: true });
  const ask = async (prompt: string) => {
    await chat.getByRole("textbox", { name: "Message Compass" }).fill(prompt);
    await chat.getByRole("button", { name: "Send", exact: true }).click();
  };
  return { chat, ask };
}

test("rehearsal: cite the exam rules and decline to guess the Wi-Fi password", async ({ page }, info) => {
  const { chat, ask } = await openChat(page);
  await ask("What items can I bring into the exam hall?");
  const source = chat.getByRole("region", { name: "Sources from public XMUM pages" }).first();
  await expect(source).toContainText(/fetched on/i);
  await expect(chat).toContainText(/Stationery[\s\S]*Student ID[\s\S]*Water bottles/i);
  await page.screenshot({ path: info.outputPath("handbook.png") });
  await ask("What is the campus wifi password?");
  await expect(chat.getByText("Not found in public pages")).toBeVisible();
  await expect(chat.getByRole("link", { name: /Draft an email to the IT Office/i })).toBeVisible();
  await page.screenshot({ path: info.outputPath("wifi.png") });
});

test("rehearsal: closed library room and an editable club application", async ({ page, context }, info) => {
  const { chat, ask } = await openChat(page);
  const consolePage = await context.newPage();
  await consolePage.goto("/demo/library", { waitUntil: "networkidle" });
  await consolePage.getByRole("listitem").filter({ hasText: /Close silent study room N205/ }).getByRole("button", { name: "Trigger" }).click();
  await ask("Book silent study room N205 tomorrow at 3pm");
  const rooms = chat.getByRole("region", { name: "Library rooms you can book" });
  await expect(rooms).toContainText(/N205: Under maintenance/i);
  await expect(rooms).toContainText(/Mon.*21 Dec/);
  await expect(rooms.getByRole("button", { name: /book/i }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("closure.png") });
  await ask("Book 2 classrooms and 30 plastic chairs for our Cybersecurity Club workshop on 31 December from 4pm to 8pm for 50 people");
  const event = chat.getByRole("region", { name: "Club event application ready to review" });
  await expect(event).toContainText("Not submitted");
  await event.getByRole("button", { name: "Review and submit" }).click();
  const form = page.getByRole("dialog", { name: "Club event application" });
  await expect(form).toBeVisible();
  await expect(form.getByLabel("Organising club or clubs")).toHaveValue("Cybersecurity Club");
  await expect(form.locator('input[type="date"]').first()).toHaveValue("2026-12-31");
  await page.screenshot({ path: info.outputPath("application.png") });
});

test("rehearsal: combined classes and deadlines in typed backup", async ({ page }) => {
  const { chat, ask } = await openChat(page);
  await ask("Hey Compass, what classes do I have tomorrow and what assignments are due soon?");
  await expect(chat).toContainText(/Monday 21 Dec.*CST1101 at 10:00 in A2-203.*Group Presentation Slides/i, { timeout: 15000 });
});

test("rehearsal: review a changed class, assignment and ambiguous quiz without saving", async ({ page, context }, info) => {
  test.setTimeout(120000);
  await page.goto("/connections", { waitUntil: "networkidle" });
  for (const name of ["Moodle", "Academic Centre", "University email"]) {
    const region = page.getByRole("region", { name });
    await region.getByRole("button", { name: "Connect", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(region.getByText(/Last read at/)).toBeVisible();
  }
  const { chat, ask } = await openChat(page);
  const control = await context.newPage();
  await control.goto("/demo", { waitUntil: "networkidle" });
  for (const title of [/Add a new Moodle assignment/, /Cancel Friday's ENG1101 lecture/, /Send an unclear email/]) {
    await control.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: "Trigger", exact: true }).click();
  }
  await expect(chat).toContainText("Lab 4: Flip-Flops Worksheet", { timeout: 20000 });
  await expect(chat).toContainText(/ENG1101.*Thursday/i);
  await expect(chat).toContainText("The email gives no exact date.", { timeout: 20000 });
  await page.screenshot({ path: info.outputPath("automatic.png") });
  await ask("What changed on campus, and what does the new email mean for my schedule?");
  await expect(chat).toContainText("Nothing is saved until you approve", { timeout: 15000 });
  await expect(chat).toContainText(/quiz/i);
  await expect(chat).toContainText(/exact date|day not given|next week/i);
  await expect(page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") || "{}").studySessions ?? [])).resolves.toHaveLength(0);
  await page.screenshot({ path: info.outputPath("updates.png") });
});

test("rehearsal: typed backup opens the library to A1 route and 3D", async ({ page }, info) => {
  test.setTimeout(90000);
  const { ask } = await openChat(page);
  await ask("I'm lost near the library. How do I walk to Block A1?");
  await expect(page.getByRole("region", { name: "Walking navigation" })).toContainText(/A1/i, { timeout: 15000 });
  await expect(page.locator('[data-walk-route="2d"]')).toBeVisible();
  await page.getByRole("tab", { name: "3d" }).click();
  await expect(page.locator('[data-map-layer="3d"][aria-hidden="false"] canvas')).toBeVisible({ timeout: 35000 });
  await page.screenshot({ path: info.outputPath("map-3d.png") });
});

test("rehearsal: class overlap needs a separate choice before a room is saved", async ({ page }, info) => {
  await page.clock.setFixedTime(new Date("2026-12-14T13:20:00+08:00"));
  const { chat, ask } = await openChat(page);
  await ask("Book a library study room for 2 people tomorrow at 3pm");
  const room = chat.getByRole("region", { name: "Library rooms you can book" }).getByRole("listitem").first();
  await expect(room).toContainText(/Overlaps CST1103.*14:00 to 16:00/);
  const book = room.getByRole("button", { name: "Book", exact: true });
  await book.click();
  await room.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByLabel("Updated dashboard")).toHaveCount(0);
  await book.click();
  await page.screenshot({ path: info.outputPath("conflict.png") });
  await room.getByRole("button", { name: "Book anyway" }).click();
  await expect(page.getByLabel("Saved on this day")).toContainText("15:00 to 17:00");
});
