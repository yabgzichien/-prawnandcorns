import { test, expect, type Page } from "@playwright/test";
import { showTodayCards } from "./support";

import { HDR_EVENTS, parseIdList } from "../src/lib/world/headers";
import { buildWorld } from "../src/lib/world/world";
import { libraryRooms } from "../src/lib/world/payloads";

test.beforeEach(async ({ context, page }) => {
  await showTodayCards(context);
  const fixture = new Date("2026-11-23T13:20:00+08:00");
  await page.clock.setFixedTime(fixture);
  await context.route("**/api/mock/library/rooms?*", async route => {
    const events = parseIdList(route.request().headers()[HDR_EVENTS]);
    if (!events.length) return route.continue();
    const date = new URL(route.request().url()).searchParams.get("date")!;
    await route.fulfill({ json: libraryRooms(buildWorld(events, fixture), date) });
  });
});

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false });

/**
 * Library availability is a fixed pattern, so these tests pick slots known to be free on the demo clock
 * (Monday 23 Nov 13:20): N205 09:00 and N206 13:00 on Wednesday 25 Nov.
 */
async function openLibrary(page: Page) {
  await page.goto("/library", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Study rooms" })).toBeVisible();
  await page.getByRole("tab", { name: /Wed.*25 Nov/ }).click();
}

async function bookN205(page: Page) {
  await openLibrary(page);
  await page.getByRole("button", { name: "N205, 09:00 to 11:00, available" }).click();
  const dialog = page.getByRole("dialog", { name: "Book N205" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm booking" }).click();
  await expect(dialog).toBeHidden();
}

test("book a room with the map pulled out, hit the one-per-day rule, then cancel", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openLibrary(page);

  await page.getByRole("button", { name: "N205, 09:00 to 11:00, available" }).click();
  const dialog = page.getByRole("dialog", { name: "Book N205" });
  await expect(dialog.getByText("A3 Library, Floor 2, North wing")).toBeVisible();
  await expect(dialog.getByRole("application", { name: /Interactive campus map/ })).toBeVisible();
  await expect(dialog.getByRole("img", { name: /Schematic floor plan, Floor 2\. Room N205 is in the North wing/ })).toBeVisible();
  await expect(dialog.getByRole("link", { name: /Open the full campus map/ })).toHaveAttribute("href", /focus=N205/);
  await dialog.getByRole("button", { name: "Confirm booking" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: /Booked Silent study room N205/ })).toBeVisible();

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings);
  expect(saved).toMatchObject([{ id: "lb-N205-2026-11-25-0", roomId: "N205", date: "2026-11-25", slot: 0 }]);

  // a second slot on the same day is refused by the rules
  await page.getByRole("button", { name: "N206, 13:00 to 15:00, available" }).click();
  const second = page.getByRole("dialog", { name: "Book N206" });
  await expect(second.getByRole("alert")).toContainText(/one two-hour slot per day/);
  await expect(second.getByRole("button", { name: "Confirm booking" })).toBeDisabled();
  await second.getByRole("button", { name: "Not now" }).click();

  await page.getByRole("tab", { name: /My bookings \(1\)/ }).click();
  const mine = page.getByRole("list", { name: "My library bookings" });
  await expect(mine).toContainText("Silent study room N205");
  await expect(mine).toContainText("Wed 25 Nov, 09:00 to 11:00");
  await mine.getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("No rooms booked")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings)).toEqual([]);
  expect(errors).toEqual([]);
});

test("the booking shows on Home and is saved across a reload", async ({ page }) => {
  await bookN205(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /My bookings \(1\)/ }).click();
  await expect(page.getByRole("list", { name: "My library bookings" })).toContainText("N205");
  // Today shows saved bookings in the Master calendar (Week view opens by default).
  await page.goto("/", { waitUntil: "networkidle" });
  const calendar = page.locator('details[data-widget="calendar"]');
  await calendar.locator(":scope > summary").click();
  await expect(calendar.getByText(/N205/).first()).toBeVisible();
});

test("when the library closes a room the student booked, the booking is flagged in Compass", async ({ page, context }) => {
  await bookN205(page);
  const consolePage = await context.newPage();
  await consolePage.goto("/demo/library", { waitUntil: "networkidle" });
  await consolePage.getByRole("button", { name: /Wed 25 Nov/ }).click();
  await expect(consolePage.getByLabel("N205 09:00 to 11:00, booked by your student")).toBeVisible();
  await consolePage.getByRole("listitem").filter({ hasText: /Close silent study room N205/ }).getByRole("button", { name: "Trigger" }).click();

  await page.getByRole("tab", { name: /My bookings \(1\)/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: /library has closed this room/ })).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole("button", { name: "Find another room" })).toBeVisible();
});

test("a fully booked evening: no room is offered at 17:00 tomorrow", async ({ page, context }) => {
  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await consolePage.getByRole("listitem").filter({ hasText: /evening rush/ }).getByRole("button", { name: "Trigger" }).click();
  await page.goto("/library", { waitUntil: "networkidle" });
  await page.getByRole("tab", { name: /Tue.*24 Nov/ }).click();
  for (const tab of ["Silent", "Study", "Group", "Success"]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    await expect(page.getByRole("button", { name: /17:00 to 19:00, available/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /19:00 to 21:00, available/ })).toHaveCount(0);
  }
  await page.getByRole("tab", { name: "Silent", exact: true }).click();
  await expect(page.getByRole("button", { name: /15:00 to 17:00, available/ }).first()).toBeVisible();
});

async function askCompass(page: Page, text: string) {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByLabel("Compass assistant", { exact: true });
  await dialog.getByTitle("Assistant settings", { exact: true }).click();
  await dialog.getByRole("button", { name: "Demo", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill(text);
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  return dialog;
}

test("asking Compass for a room offers free ones, books only when tapped, and links to the map", async ({ page }) => {
  const dialog = await askCompass(page, "Book a study room for 2 tomorrow at 3pm");
  const card = dialog.getByRole("region", { name: "Library rooms you can book" });
  await expect(card).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByText(/Tue 24 Nov, at 15:00, for 2/).first()).toBeVisible();
  await expect(dialog.getByText(/Nothing is booked until you tap/)).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings ?? [])).toEqual([]);

  await card.getByRole("button", { name: "Book" }).first().click();
  await expect(card.getByText("Booked", { exact: true })).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings);
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ date: "2026-11-24", slot: 3 });

  await card.getByRole("button", { name: "Review room" }).nth(1).click(); // main replaced the Map link with Review room
  const workspace = page.getByRole("region", { name: "Library booking workspace" }); // main opens a workspace, not a sheet
  await expect(workspace).toBeVisible();
  await expect(workspace.getByRole("heading", { name: /Silent study room N204/ })).toBeVisible();
});

test("a request the library cannot meet at that time says so and offers the closest rooms", async ({ page, context }) => {
  const consolePage = await context.newPage();
  await consolePage.goto("/demo", { waitUntil: "networkidle" });
  await consolePage.getByRole("listitem").filter({ hasText: /evening rush/ }).getByRole("button", { name: "Trigger" }).click();
  const dialog = await askCompass(page, "I need a silent study room tomorrow at 5pm for 1");
  await expect(dialog.getByRole("region", { name: "Library rooms you can book" })).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByText(/Nothing matched exactly/)).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Closest free rooms" })).toBeVisible();
});

test("existing library booking questions read live browser state and support empty, multiple and cancelled bookings", async ({ page }) => {
  // 1. Empty state
  const dialog = await askCompass(page, "What time did I book the room?");
  const emptyCard = dialog.getByRole("region", { name: "Your library room bookings" }).last();
  await expect(emptyCard).toBeVisible({ timeout: 15000 });
  await expect(emptyCard.getByText(/do not have any library room bookings/i)).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Library rooms you can book" })).toHaveCount(0);

  // 2. Book a room via the assistant card, then ask both exact reported questions without reloading
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("Book a study room for 2 tomorrow at 3pm");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const roomsCard = dialog.getByRole("region", { name: "Library rooms you can book" }).last();
  await expect(roomsCard).toBeVisible({ timeout: 15000 });
  await roomsCard.getByRole("button", { name: "Book" }).first().click();
  await expect(roomsCard.getByText("Booked", { exact: true })).toBeVisible();

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("What time did I book the room?");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const card1 = dialog.getByRole("region", { name: "Your library room bookings" }).nth(1);
  await expect(card1).toBeVisible({ timeout: 15000 });
  await expect(card1.getByText(/15:00 to 17:00/)).toBeVisible();
  await expect(card1.getByText(/Tomorrow, Tue 24 Nov/)).toBeVisible();
  await expect(dialog.getByRole("region", { name: "Library rooms you can book" })).toHaveCount(1);

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("I booked a room just now but forgot where and when");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const card2 = dialog.getByRole("region", { name: "Your library room bookings" }).nth(2);
  await expect(card2).toBeVisible({ timeout: 15000 });
  await expect(card2.getByText(/15:00 to 17:00/)).toBeVisible();

  // Date-specific query when booking is tomorrow, followed by expanding all dates
  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("What rooms have I booked today?");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const cardToday = dialog.getByRole("region", { name: "Your library room bookings" }).nth(3);
  await expect(cardToday).toBeVisible({ timeout: 15000 });
  await expect(cardToday.getByText(/no library room bookings for Today/i)).toBeVisible();
  await cardToday.getByRole("button", { name: "Show all dates" }).first().click();
  await expect(cardToday.getByText(/15:00 to 17:00/)).toBeVisible();

  // 3. Cancel from card (requires explicit confirmation) -> latest browser state reflects cancellation immediately
  await card2.getByRole("button", { name: "Cancel booking" }).click();
  await card2.getByRole("button", { name: "Confirm cancel" }).click();
  await expect(card2.getByText("0 active, 1 cancelled")).toBeVisible();

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("Show my cancelled bookings");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const card3 = dialog.getByRole("region", { name: "Your library room bookings" }).nth(4);
  await expect(card3).toBeVisible({ timeout: 15000 });
  await expect(card3.getByRole("button", { name: "Cancelled", pressed: true })).toBeVisible();
  await expect(card3.getByRole("listitem").getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(card3.getByText(/15:00 to 17:00/)).toBeVisible();
});

test("booking intent does not hijack assignment or timetable questions", async ({ page }) => {
  const dialog = await askCompass(page, "I forgot when my assignment is due");
  await expect(dialog.getByText(/Lab 6: Loops & Arrays/).first()).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByRole("region", { name: "Your library room bookings" })).toHaveCount(0);

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("I forgot where my next class is");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  await expect(dialog.getByText(/A3-601/).first()).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByRole("region", { name: "Your library room bookings" })).toHaveCount(0);
});

test.describe("narrow screens", () => {
  test.use({ viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  test("the booking sheet and its map fit 320px", async ({ page }) => {
    await openLibrary(page);
    await page.getByRole("button", { name: "N205, 09:00 to 11:00, available" }).click();
    const dialog = page.getByRole("dialog", { name: "Book N205" });
    await expect(dialog.getByRole("img", { name: /Schematic floor plan/ })).toBeVisible();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(320);
    await dialog.getByRole("button", { name: "Not now" }).click();
    await expect(dialog).toBeHidden();
  });
});

test("asking what I booked reads the saved booking, and cancelling takes the student's own two taps", async ({ page }) => {
  const dialog = await askCompass(page, "Book a study room for 2 tomorrow at 3pm");
  const rooms = dialog.getByRole("region", { name: "Library rooms you can book" });
  await rooms.getByRole("button", { name: "Book" }).first().click();
  await expect(rooms.getByText("Booked", { exact: true })).toBeVisible();
  const bookings = () => page.evaluate(() => JSON.parse(localStorage.getItem("xmum-compass:v1") ?? "{}").bookings ?? []);
  expect(await bookings()).toHaveLength(1);

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("what is the time that I book the room");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  await expect(dialog.getByRole("region", { name: "Your library room bookings" }).getByText(/Tue 24 Nov, 15:00 to 17:00/)).toBeVisible({ timeout: 15000 });

  await dialog.getByRole("textbox", { name: "Message Compass" }).fill("I booked a room just now but I forgot what time and where did I book");
  await dialog.getByRole("button", { name: "Send", exact: true }).click();
  const mine = dialog.getByRole("region", { name: "Your library room bookings" }).last();
  await expect(mine).toBeVisible({ timeout: 15000 });
  await expect(mine.getByText(/Tue 24 Nov, 15:00 to 17:00/)).toBeVisible();
  await expect(mine.getByText("Upcoming", { exact: true }).last()).toBeVisible();
  await expect(mine.getByText("Cancel by 15:15 (Malaysia time).", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/saved in this browser/).first()).toBeVisible();

  // the first tap only asks; nothing is cancelled until the second
  await mine.getByRole("button", { name: "Cancel booking" }).click();
  expect(await bookings()).toHaveLength(1);
  await mine.getByRole("button", { name: "Keep", exact: true }).click();
  expect(await bookings()).toHaveLength(1);
  await mine.getByRole("button", { name: "Cancel booking" }).click();
  await mine.getByRole("button", { name: "Confirm cancel" }).click();
  await expect(mine.locator("li").getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(mine.getByText("Cancel by 15:15 (Malaysia time).", { exact: true })).toHaveCount(0);
  expect(await bookings()).toEqual([]);
});

test("booking cards explain the cancellation cutoff for each booking without offering expired actions", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await context.addInitScript(() => {
    const key = "xmum-compass:v1";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.bookings = [
      { roomId: "N205", date: "2026-11-23", slot: 2 },
      { roomId: "N201", date: "2026-11-24", slot: 3 },
      { roomId: "N202", date: "2026-11-22", slot: 0 },
    ];
    localStorage.setItem(key, JSON.stringify(saved));
  });
  const dialog = await askCompass(page, "Show my library bookings");
  const card = dialog.getByRole("region", { name: "Your library room bookings" });
  const expired = card.locator("li").filter({ hasText: "N205" });
  const future = card.locator("li").filter({ hasText: "N201" });
  const completed = card.locator("li").filter({ hasText: "N202" });
  await expect(expired.getByText("Cancellation closed at 13:15 (Malaysia time).", { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(expired.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  await expect(future.getByText("Cancel by 15:15 (Malaysia time).", { exact: true })).toBeVisible();
  await expect(future.getByRole("button", { name: "Cancel booking" })).toBeVisible();
  await expect(completed.getByText("Cancellation closed at 09:15 (Malaysia time).", { exact: true })).toBeVisible();
  await expect(completed.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  expect(await card.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
