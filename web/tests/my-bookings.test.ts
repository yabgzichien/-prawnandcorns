import assert from "node:assert/strict";
import test from "node:test";
import { isMyBookingsQuery } from "../src/lib/library/bookings.ts";
import { bookingsAnswer, describeBookings, parseBookingsQuestion } from "../src/lib/library/mine.ts";
import { bookingId, MAX_SAVED_BOOKINGS, sanitizeBookings, type LibraryBooking } from "../src/lib/library/policy.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";

const b = (roomId: string, date: string, slot: number): LibraryBooking => ({ id: bookingId(roomId, date, slot), roomId, date, slot });

test("each saved booking says when, where and whether it can still be cancelled (demo clock is Mon 23 Nov 13:20)", () => {
  const views = describeBookings([b("N205", "2026-11-24", 1), b("E231", "2026-11-23", 3), b("S222", "2026-11-22", 0)]);
  assert.deepEqual(views.map((v) => v.roomId), ["S222", "E231", "N205"], "earliest first, history included");
  const [past, soon, later] = views;
  assert.equal(past.status, "past");
  assert.equal(past.canCancel, false);
  assert.match(past.cancelNote ?? "", /15 minutes after they start/);
  assert.equal(soon.status, "upcoming");
  assert.equal(soon.dateLabel, "Mon 23 Nov");
  assert.equal(`${soon.start} to ${soon.end}`, "15:00 to 17:00");
  assert.equal(soon.cancelUntil, "15:15");
  assert.match(soon.where, /^Level \d, \w+ wing$/, "location comes from the room list");
  assert.equal(later.dateLabel, "Tue 24 Nov");
  assert.ok(later.canCancel);
});

test("a slot that has started but not ended is happening now, and is past the 15 minute cancel window", () => {
  const [v] = describeBookings([b("N205", "2026-11-23", 2)]);
  assert.equal(v.status, "in_progress");
  assert.equal(v.canCancel, false);
});

test("questions about an existing booking are recognised, including the ones that failed in the assistant", () => {
  for (const text of [
    "what is the time that I book the room",
    "I booked a room just now but I forgot what time and where did I book",
    "Show my bookings", "what is my booking history", "do I have any room booked tomorrow", "when is my library booking", "where did I book",
  ]) { assert.equal(parseBookingsQuestion(text).isQuestion, true, text); assert.equal(isMyBookingsQuery(text), true, text); }
});

test("cancelling is recognised, and a class cancellation is not a booking", () => {
  for (const text of ["cancel my booking", "Cancel my library room booking please", "I want to cancel the room I booked"]) { assert.deepEqual(parseBookingsQuestion(text), { isQuestion: true, cancel: true }, text); assert.equal(isMyBookingsQuery(text), true, text); }
  for (const text of ["is my class cancelled", "cancel the lecture on Friday", "my event was cancelled"]) { assert.equal(parseBookingsQuestion(text).isQuestion, false, text); assert.equal(isMyBookingsQuery(text), false, text); }
});

test("new booking requests are never taken for questions about old ones", () => {
  for (const text of [
    "Book a study room for 2 tomorrow at 3pm", "can I book a room tomorrow", "I want to book a library room", "how do I book a study room",
    "find me a silent room at 5pm", "when can I book a room", "I need to book a room for tomorrow afternoon",
  ]) { assert.equal(parseBookingsQuestion(text).isQuestion, false, text); assert.equal(isMyBookingsQuery(text), false, text); }
});

test("dashboard layout commands about bookings are not questions about bookings", () => {
  for (const text of ["Hide my bookings", "Move my bookings to the top", "Add my bookings to home", "put my bookings widget first", "remove the bookings widget from my dashboard"]) { assert.equal(parseBookingsQuestion(text).isQuestion, false, text); assert.equal(isMyBookingsQuery(text), false, text); }
});

test("the plain answer names the room and time, says what it cannot see, and never claims a cancel", () => {
  const none = bookingsAnswer([], false);
  assert.match(none, /no library room bookings/);
  assert.match(none, /can't see it/);
  const one = bookingsAnswer(describeBookings([b("N205", "2026-11-24", 1)]), true);
  assert.match(one, /\*\*N205\*\*, Tue 24 Nov, 11:00 to 13:00/);
  assert.match(one, /I never cancel anything for you/);
  assert.doesNotMatch(one, new RegExp(`[${[0xb7, 0x2022, 0x2013, 0x2014].map((c) => String.fromCharCode(c)).join("")}]`), "copy rules: no middle dots, bullets or long dashes");
});

test("booking history is kept: more than six bookings survive a save and reload", () => {
  const days = Array.from({ length: 12 }, (_, i) => `2026-11-${String(10 + i).padStart(2, "0")}`);
  const kept = sanitizeBookings(days.map((date) => ({ roomId: "N201", date, slot: 1 })));
  assert.equal(kept.length, 12);
  assert.ok(MAX_SAVED_BOOKINGS >= 30);
});

test("the Gemini bookings tool reads only what the student saved, changes nothing and offers a card", async () => {
  const exec = (bookings: unknown[], prompt = "x") => createDemoExecutor({ prompt, context: sanitizeDemoContext({ library: { events: [], bookings } }), apiKey: "", model: "gemini-2.5-flash" });
  const none = await exec([])("get_my_library_bookings", {});
  assert.equal((none.value as { activeCount: number }).activeCount, 0);
  assert.equal(none.card?.kind, "bookings");
  if (none.card?.kind === "bookings") assert.equal(none.card.result.items.length, 0);
  const out = await exec([{ roomId: "N205", date: "2026-11-24", slot: 1 }, { roomId: "ZZ", date: "bad", slot: 9 }], "cancel my booking")("get_my_library_bookings", {});
  const v = out.value as { activeCount: number; saved: boolean; bookings: { roomId: string; startTime: string; endTime: string; status: string; canCancel: boolean }[] };
  assert.equal(v.activeCount, 1, "junk is dropped");
  assert.equal(v.saved, false);
  assert.deepEqual(v.bookings.map((x) => [x.roomId, x.startTime, x.endTime, x.status, x.canCancel]), [["N205", "11:00", "13:00", "upcoming", true]]);
  assert.equal(out.card?.kind, "bookings");
  if (out.card?.kind === "bookings") assert.deepEqual(out.card.result.items.map((b) => b.id), ["lb-N205-2026-11-24-1"]);
  assert.match((out.value as { note: string }).note, /Nothing was modified/);
});
