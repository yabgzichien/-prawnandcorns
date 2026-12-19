import test from "node:test";
import assert from "node:assert/strict";
import { parseRoomRequest } from "../src/lib/library/search.ts";
import { bookableDates } from "../src/lib/library/policy.ts";

test("Live resolves a unique spoken number and tomorrow in Malaysia", t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-19T10:45:00+08:00") });
  const room = parseRoomRequest("Hello, can you help me to book a 205 for tomorrow?");
  assert.equal(room.date, "2026-12-20");
  assert.equal(room.roomId, "N205");
  assert.equal(room.isRoomRequest, true);
  t.mock.timers.setTime(Date.parse("2026-12-31T16:00:00Z"));
  assert.deepEqual(bookableDates(), ["2027-01-01","2027-01-02","2027-01-03"]);
});

import { clockAnswer, roomChange } from "../src/lib/library/live.ts";
import { findRooms } from "../src/lib/library/search.ts";
import { buildWorld } from "../src/lib/world/world.ts";
import { libraryRooms } from "../src/lib/world/payloads.ts";

test("current Malaysian day and time agree with Intl regardless of host timezone", () => {
  const now = new Date();
  const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { ...options, timeZone: "Asia/Kuala_Lumpur" }).format(now);
  const date = fmt({year:"numeric", month:"2-digit", day:"2-digit"});
  const time = fmt({hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
  assert.equal(bookableDates(now)[0], date);
  assert.ok(clockAnswer("What time is now?", now)?.includes(time));
  assert.ok(clockAnswer("What day is today?", now)?.includes(date));
});

test("same-day conflict never becomes a second booking on another day", async () => {
  const now = new Date("2026-12-19T10:45:00+08:00");
  const original = { id: "original", roomId: "N202", date: "2026-12-20", slot: 0 };
  const result = await findRooms(async () => assert.fail("must not request other days"),
    parseRoomRequest("book a study room tomorrow", now), [original], now);
  assert.deepEqual(result.options, []);
  assert.match(result.reason!, /N202.*unchanged/);
  const world = buildWorld(["library-room-maintenance"], now);
  const load = async (date: string) => libraryRooms(world, date)!;
  const other = { ...original, id: "other", roomId: "N203", date: "2026-12-21" };
  const both = [other, original];
  const ambiguous = await roomChange("switch my booking", both, undefined, load, now);
  assert.equal(ambiguous.option, undefined);
  const blocked = await roomChange("switch from N202 to N205", both, original.id, load, now);
  assert.equal(blocked.option, undefined);
  assert.match(blocked.answer, /N205.*remains N202/);
  for (const code of ["N2O5", "N 2 oh 5"]) {
    const response = await roomChange("Can you make it to " + code + "?", both, original.id, load, now);
    assert.equal(response.option, undefined);
    assert.match(response.answer, /N205.*remains N202/);
  }
  const changed = await roomChange("switch to N204", both, original.id, load, now);
  assert.deepEqual(changed.option, { roomId: "N204", date: "2026-12-20", slot: 0 });
});

import { repeatsRoomSwap } from "../src/lib/library/live.ts";

test("only a question repeating the same swap can retain its proposal", () => {
  const summary = "Switch the local demo booking from N201 on 2026-12-20 from 09:00 to 11:00 to N202 at the same time?";
  const user = "Nothing. Just help me to change the classroom they are from just now to another classroom.";
  const question = "Right, should I switch from room N201 to N202 tomorrow at 9 AM?";
  const repeats = (text: string, reply: string) => repeatsRoomSwap(summary, text, reply, new Date("2026-12-19T19:38:00+08:00"));
  assert.equal(repeats(user, question), true);
  for (const changed of ["N203", "N201"]) assert.equal(repeats(user, question.replace("N202", changed)), false);
  for (const changed of ["10 AM", "9 PM", "3 PM"]) assert.equal(repeats(user, question.replace("9 AM", changed)), false);
  assert.equal(repeats(user, question.replace("tomorrow", "Monday")), false);
  assert.equal(repeats("What day is today?", question), false);
  assert.equal(repeats(user, "Should I switch from N202 to N201 tomorrow at 9 AM?"), false);
  assert.equal(repeats(user, "I have switched from N201 to N202."), false);
  assert.equal(repeats(user + " Tomorrow afternoon.", question), false);
  assert.equal(repeats(user + " At 3pm.", question), false);
});

import { sanitizeBookings } from "../src/lib/library/policy.ts";

test("ordinary reservations retain party and slot through lookup, even with another booking", async () => {
  const now = new Date("2026-12-19T10:45:00+08:00");
  const world = buildWorld([], now);
  const load = async (date: string) => libraryRooms(world, date)!;
  const bookings = sanitizeBookings([
    { roomId: "E231", date: "2026-12-20", slot: 2, people: 4 },
    { roomId: "S221", date: "2026-12-21", slot: 1, people: 2 },
  ]);
  const [recent, other] = bookings;
  const swap = (text: string, id?: string) => roomChange(text, bookings, id, load, now);
  const result = await swap("Okay, I changed my mind. I want to change to another room. Can you help me with that?", recent.id);
  assert.equal(result.option?.people, 4);
  assert.equal(result.option?.slot, 2);
  assert.notEqual(result.option?.roomId, recent.roomId);
  assert.equal((await swap("Switch to N201", recent.id)).option, undefined);
  assert.equal((await swap("Move my booking for the day after tomorrow")).original, other);
  assert.equal((await swap("Switch from S221", recent.id)).original, other);
  assert.equal((await swap("Somewhere else please")).option, undefined);
  assert.equal((await swap("Somewhere else please", "removed")).option, undefined);
});

import { readVoiceCampusTool } from "../src/lib/voice-campus-tools.ts";

test("Live clock reads Malaysia midnight on every invocation without timetable access", t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-19T15:59:00Z") });
  const read = () => readVoiceCampusTool("get_malaysia_clock", {} as Parameters<typeof readVoiceCampusTool>[1]) as { localTime: string; tomorrowWeekday: string };
  assert.equal(read().localTime, "23:59 Malaysia time");
  assert.equal(read().tomorrowWeekday, "Sunday");
  t.mock.timers.setTime(Date.parse("2026-12-19T16:00:00Z"));
  assert.equal(read().localTime, "00:00 Malaysia time");
  assert.equal(read().tomorrowWeekday, "Monday");
});
