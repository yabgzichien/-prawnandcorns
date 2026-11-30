import assert from "node:assert/strict";
import test from "node:test";
import { reservedByOthers, roomRemark, slotStatus } from "../src/lib/library/availability.ts";
import { floorPlan } from "../src/lib/library/plan.ts";
import { bookableDates, bookingId, cancelDeadline, checkBooking, checkCancel, hasStarted, sanitizeBookings, sanitizeCancelledBookings, SLOTS, slotWindow } from "../src/lib/library/policy.ts";
import { detectBookingDate, getMyLibraryBookings, isMyBookingsQuery, tryUndoLibraryBooking } from "../src/lib/library/bookings.ts";
import { resolveContextualTurn, createSessionMemory } from "../src/lib/agent-memory.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { CATEGORIES, LIBRARY_ROOMS, LIBRARY_ROOM_BY_ID, roomCount } from "../src/lib/library/rooms.ts";
import { libraryRooms } from "../src/lib/world/payloads.ts";
import { mockRespond } from "../src/lib/world/mock-http.ts";
import { HDR_EVENTS } from "../src/lib/world/headers.ts";
import { buildWorld } from "../src/lib/world/world.ts";
import { ROOM_BY_CODE } from "../src/lib/data/campus.ts";

process.env.COMPASS_MOCK_DELAY_MS = "0";
const NOW = new Date("2026-11-23T13:20:00+08:00"); // the demo clock

test("the catalog matches the library: 43 rooms in four kinds, with the real capacities", () => {
  assert.equal(LIBRARY_ROOMS.length, 43);
  assert.deepEqual(CATEGORIES.map((c) => LIBRARY_ROOMS.filter((r) => r.category === c).length), [14, 14, 12, 3]);
  const caps = new Map<number, number>();
  for (const r of LIBRARY_ROOMS) caps.set(r.capacity, (caps.get(r.capacity) ?? 0) + 1);
  assert.deepEqual([...caps].sort((a, b) => a[0] - b[0]), [[2, 28], [4, 14], [10, 1]]);
  assert.equal(new Set(LIBRARY_ROOMS.map((r) => r.id)).size, 43);
  assert.equal(LIBRARY_ROOM_BY_ID.SSR3.minPax, 5);
  assert.deepEqual(roomCount("group"), 12);
  assert.ok(LIBRARY_ROOMS.filter((r) => r.level === 3).every((r) => r.category === "success" && r.wing === "West"));
  assert.ok(LIBRARY_ROOMS.filter((r) => r.category === "silent").every((r) => r.wing === "North" && r.level === 2));
});

test("every library room can be found on the campus map, inside block A3", () => {
  for (const room of LIBRARY_ROOMS) {
    const found = ROOM_BY_CODE[room.id];
    assert.ok(found, `${room.id} is missing from the campus directory`);
    assert.equal(found.place, "A3");
    assert.equal(found.floor, `Level ${room.level}`);
  }
});

test("the booking window is today plus two days, in Malaysian time, on the demo clock", () => {
  assert.deepEqual(bookableDates(NOW), ["2026-11-23", "2026-11-24", "2026-11-25"]);
  assert.deepEqual(bookableDates(new Date("2026-11-23T23:30:00+08:00")), ["2026-11-23", "2026-11-24", "2026-11-25"]);
  assert.deepEqual(bookableDates(new Date("2026-11-23T16:30:00Z")), ["2026-11-24", "2026-11-25", "2026-11-26"], "00:30 the next day in Malaysia");
  assert.equal(SLOTS.length, 6);
  assert.deepEqual(slotWindow("2026-11-24", 3), { start: "2026-11-24T15:00:00+08:00", end: "2026-11-24T17:00:00+08:00" });
});

test("today only the slots that have not started can be booked (15:00, 17:00, 19:00 at 13:20)", () => {
  const bookable = SLOTS.filter((s) => checkBooking({ roomId: "N201", date: "2026-11-23", slot: s.index }, [], NOW).ok).map((s) => s.start);
  assert.deepEqual(bookable, ["15:00", "17:00", "19:00"]);
  assert.equal(hasStarted("2026-11-23", 2, NOW), true, "13:00 began 20 minutes ago");
});

test("one slot per person per day, nothing beyond three days, no unknown rooms", () => {
  const mine = [{ id: bookingId("N201", "2026-11-24", 3), roomId: "N201", date: "2026-11-24", slot: 3 }];
  const second = checkBooking({ roomId: "S222", date: "2026-11-24", slot: 4 }, mine, NOW);
  assert.ok(!second.ok && /one two-hour slot per day/.test(second.error));
  const same = checkBooking({ roomId: "N201", date: "2026-11-24", slot: 3 }, mine, NOW);
  assert.ok(!same.ok && /already booked this slot/.test(same.error));
  assert.ok(checkBooking({ roomId: "S222", date: "2026-11-25", slot: 4 }, mine, NOW).ok, "a different day is fine");
  assert.ok(!checkBooking({ roomId: "S222", date: "2026-11-26", slot: 0 }, [], NOW).ok, "four days ahead");
  assert.ok(!checkBooking({ roomId: "S222", date: "2026-11-22", slot: 5 }, [], NOW).ok, "yesterday");
  assert.ok(!checkBooking({ roomId: "ZZ999", date: "2026-11-24", slot: 0 }, [], NOW).ok);
  assert.ok(!checkBooking({ roomId: "N201", date: "2026-11-24", slot: 6 }, [], NOW).ok);
  assert.ok(!checkBooking({ roomId: "N201", date: "tomorrow", slot: 1 }, [], NOW).ok);
});

test("a booking can be cancelled until 15 minutes after it starts", () => {
  const b = { id: "x", roomId: "N201", date: "2026-11-23", slot: 2 }; // started 13:00
  assert.equal(cancelDeadline(b).toISOString(), "2026-11-23T05:15:00.000Z");
  assert.ok(checkCancel(b, new Date("2026-11-23T13:14:59+08:00")).ok);
  assert.ok(checkCancel(b, new Date("2026-11-23T13:15:00+08:00")).ok);
  assert.equal(checkCancel(b, new Date("2026-11-23T13:15:00.001+08:00")).ok, false);
  const late = checkCancel(b, new Date("2026-11-23T13:20:00+08:00"));
  assert.ok(!late.ok && /15 minutes after they start/.test(late.error));
  assert.ok(checkCancel({ ...b, date: "2026-11-24" }, NOW).ok);
});

test("saved bookings are cleaned: unknown rooms, duplicates per day and junk are dropped", () => {
  const out = sanitizeBookings([
    { roomId: "N201", date: "2026-11-24", slot: 1 }, { roomId: "S222", date: "2026-11-24", slot: 2 },
    { roomId: "NOPE", date: "2026-11-25", slot: 1 }, { roomId: "N202", date: "bad", slot: 1 }, { roomId: "N202", date: "2026-11-25", slot: 9 }, null, "x",
  ]);
  assert.deepEqual(out.map((b) => b.id), ["lb-N201-2026-11-24-1"]);
  assert.deepEqual(sanitizeBookings("junk"), []);
});

test("availability is deterministic, about half full, busier in the afternoon and for group rooms", () => {
  const sample = (pick: (r: (typeof LIBRARY_ROOMS)[number]) => boolean, slot: number) => {
    const rooms = LIBRARY_ROOMS.filter(pick);
    return rooms.filter((r) => reservedByOthers(r, "2026-11-24", slot)).length / rooms.length;
  };
  assert.equal(reservedByOthers(LIBRARY_ROOMS[0], "2026-11-24", 3), reservedByOthers(LIBRARY_ROOMS[0], "2026-11-24", 3));
  let total = 0, reserved = 0;
  for (const date of ["2026-11-23", "2026-11-24", "2026-11-25"]) for (const room of LIBRARY_ROOMS) for (const s of SLOTS) { total++; if (reservedByOthers(room, date, s.index)) reserved++; }
  assert.ok(reserved / total > 0.25 && reserved / total < 0.6, `reserved share ${reserved / total}`);
  assert.ok(sample(() => true, 3) > sample(() => true, 0), "3pm is busier than 9am across three days of hashing");
  const open3pm = LIBRARY_ROOMS.filter((r) => !reservedByOthers(r, "2026-11-24", 3)).length;
  assert.ok(open3pm >= 8, `only ${open3pm} rooms free tomorrow at 15:00, which makes a poor demo`);
});

test("library events fill and close rooms and show a remark; the base world has none", () => {
  const base = buildWorld([]);
  const room = LIBRARY_ROOM_BY_ID.N205;
  assert.deepEqual(base.library.blocks, []);
  const closed = buildWorld(["library-room-maintenance"]);
  assert.equal(slotStatus(closed.library, room, "2026-11-24", 2).status, "closed");
  assert.equal(slotStatus(closed.library, room, "2026-11-24", 2).remark, "Under maintenance");
  assert.equal(roomRemark(closed.library, room, "2026-11-24"), "Under maintenance");
  assert.equal(roomRemark(closed.library, room, "2026-11-26"), undefined, "outside the three days");
  assert.equal(roomRemark(closed.library, LIBRARY_ROOM_BY_ID.N206, "2026-11-24"), undefined);

  const full = buildWorld(["library-group-rooms-full"]);
  for (const r of LIBRARY_ROOMS.filter((x) => x.category === "group")) {
    for (const slot of [2, 3, 4]) assert.equal(slotStatus(full.library, r, "2026-11-24", slot).status, "reserved");
  }
  assert.notEqual(slotStatus(full.library, LIBRARY_ROOM_BY_ID.N201, "2026-11-24", 3).remark, "x");

  const rush = buildWorld(["library-evening-rush"]);
  for (const r of LIBRARY_ROOMS) for (const slot of [4, 5]) assert.equal(slotStatus(rush.library, r, "2026-11-24", slot).status, "reserved", `${r.id} slot ${slot}`);
  assert.ok(LIBRARY_ROOMS.some((r) => slotStatus(rush.library, r, "2026-11-24", 3).status === "available"), "the afternoon is untouched");
});

test("the library mock API answers per day, rebuilds the world from the header and rejects bad dates", async () => {
  const ask = (date: string, events = "") => mockRespond(new Request("http://localhost/api/mock/library/rooms", { headers: { [HDR_EVENTS]: events } }), "library", (w) => libraryRooms(w, date));
  const ok = await ask("2026-11-24", "library-room-maintenance");
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-compass-data"), "fictional-demo");
  const body = await ok.json();
  assert.equal(body.rooms.length, 43);
  assert.equal(body.slots.length, 6);
  const n205 = body.rooms.find((r: { id: string }) => r.id === "N205");
  assert.equal(n205.remark, "Under maintenance");
  assert.ok(n205.slots.every((s: { status: string }) => s.status === "closed"));
  assert.equal((await ask("nope")).status, 404);
  assert.equal((await ask("2026-13-45")).status, 404);
});

test("the floor plan places every room once, inside the drawing, and level 2 has four wings", () => {
  for (const level of [2, 3] as const) {
    const plan = floorPlan(level);
    const ids = plan.rooms.map((r) => r.id);
    assert.deepEqual([...ids].sort(), LIBRARY_ROOMS.filter((r) => r.level === level).map((r) => r.id).sort());
    for (const r of plan.rooms) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= plan.width && r.y + r.h <= plan.height, `${r.id} is inside the drawing`);
  }
  assert.equal(floorPlan(2).wings.length, 4);
});

import { parseRoomRequest, searchRooms } from "../src/lib/library/search.ts";

test("a request in plain words is understood: day, time, people and room kind", () => {
  const a = parseRoomRequest("Book a study room for 2 tomorrow at 3pm", NOW);
  assert.deepEqual([a.isRoomRequest, a.date, a.slots, a.people], [true, "2026-11-24", [3], 2]);
  const b = parseRoomRequest("I need a group discussion room for four people this evening", NOW);
  assert.deepEqual([b.isRoomRequest, b.date, b.slots, b.people, b.category], [true, "2026-11-23", [4, 5], 4, "group"]);
  const c = parseRoomRequest("any silent study room free on Wednesday morning?", NOW);
  assert.deepEqual([c.isRoomRequest, c.date, c.slots, c.category], [true, "2026-11-25", [0, 1], "silent"]);
  const d = parseRoomRequest("find me a room for a presentation with 8 people day after tomorrow at 15:00 in the library room", NOW);
  assert.deepEqual([d.date, d.slots, d.people], ["2026-11-25", [3], 8]);
  assert.equal(parseRoomRequest("book a study room", NOW).date, "2026-11-23", "today when no day is said");
  assert.equal(parseRoomRequest("study room at 7am", NOW).slots.length, 0, "the library opens at 09:00");
});

test("things that are not about a library room are left alone", () => {
  for (const text of ["Where is A3-G01?", "Help me plan my week", "Is my 2pm class still on?", "The air-con in my room is leaking", "What's due this week?", "my hostel room has a leak", "I like robotics and photography", "Draft an email to Finance"]) {
    assert.equal(parseRoomRequest(text, NOW).isRoomRequest, false, text);
  }
});

test("room search offers the smallest room that fits, near the time asked, and respects the rules", async () => {
  const day = (events: string[], date = "2026-11-24") => mockRespond(new Request("http://x/", { headers: { [HDR_EVENTS]: events.join(",") } }), "library", (w) => libraryRooms(w, date)).then((r) => r.json());
  const open = await day([]);
  const two = searchRooms(open, { slots: [3], people: 2, category: null }, [], NOW);
  assert.ok(two.length > 0 && two.length <= 4);
  assert.ok(two.every((o) => LIBRARY_ROOM_BY_ID[o.roomId].capacity === 2), "two people get a two-person room, not a group room");
  assert.ok(two.every((o) => o.slot === 3));
  assert.equal(new Set(two.map((o) => o.roomId)).size, two.length, "a spread of rooms");
  const five = searchRooms(open, { slots: [], people: 5, category: null }, [], NOW);
  assert.ok(five.every((o) => o.roomId === "SSR3"), "only student success room 3 takes five");
  const group = searchRooms(open, { slots: [3], people: 4, category: "group" }, [], NOW);
  assert.ok(group.every((o) => LIBRARY_ROOM_BY_ID[o.roomId].category === "group"));
  // the student already has a booking that day: nothing may be offered
  const mine = [{ id: "x", roomId: "N201", date: "2026-11-24", slot: 0 }];
  assert.deepEqual(searchRooms(open, { slots: [3], people: 2, category: null }, mine, NOW), []);
  // an event can fill the afternoon
  const rush = await day(["library-evening-rush"]);
  assert.deepEqual(searchRooms(rush, { slots: [4], people: 2, category: null }, [], NOW).filter((o) => o.slot === 4), [], "nothing at 17:00");
  assert.ok(searchRooms(rush, { slots: [4], people: 2, category: null }, [], NOW).every((o) => Math.abs(o.slot - 4) <= 1), "never wanders far from the time asked");
  // closed and already-started slots are never offered
  const closed = await day(["library-room-maintenance"]);
  assert.ok(!searchRooms(closed, { slots: [], people: 2, category: "silent" }, [], NOW, 20).some((o) => o.roomId === "N205"));
  const today = await day([], "2026-11-23");
  assert.ok(searchRooms(today, { slots: [], people: 2, category: null }, [], NOW, 50).every((o) => o.slot >= 3), "13:20: nothing before 15:00");
});

test("existing library booking queries are distinguished from new reservations and other domains", () => {
  for (const q of [
    "What time did I book the room?",
    "I booked a room just now but forgot where and when",
    "What rooms have I booked today?",
    "What time did I book the study room?",
    "Which room did I book?",
    "Show my library bookings",
    "Show my cancelled bookings",
    "Do I have any upcoming room bookings?",
  ]) {
    assert.equal(isMyBookingsQuery(q), true, `expected existing-booking lookup: ${q}`);
    assert.equal(parseRoomRequest(q, NOW).isRoomRequest, false, `must not route to new booking search: ${q}`);
  }

  for (const q of [
    "I forgot when my assignment is due",
    "I forgot where my next class is",
    "I forgot where A3-204 is",
    "I forgot when my dentist appointment is",
    "Where is my next lecture?",
    "When is Lab 6 due?",
    "Show my calendar today",
    "Book a study room for 2 tomorrow at 3pm",
    "Can I reserve a silent study room tonight?",
    "Find me a group room for 4 tomorrow",
    "Book 3 classrooms and 30 chairs for our club event",
    "Where is A3-G01?",
  ]) {
    assert.equal(isMyBookingsQuery(q), false, `expected non-lookup without context: ${q}`);
    assert.equal(isMyBookingsQuery(q, { hasBookingContext: true }), false, `expected non-lookup even with booking context: ${q}`);
  }

  assert.equal(isMyBookingsQuery("I forgot where and when it is"), false, "ambiguous follow-up without booking context stays false");
  assert.equal(isMyBookingsQuery("I forgot where and when it is", { hasBookingContext: true }), true, "valid follow-up with booking context resolves");
});

test("get_my_library_bookings handles date filters, completed counts, most-recent vs next-scheduled, ambiguity, closed and empty states", async () => {
  const bToday = { id: bookingId("N201", "2026-11-23", 3), roomId: "N201", date: "2026-11-23", slot: 3, bookedAt: "2026-11-23T05:10:00.000Z" };
  const bTomorrow = { id: bookingId("S222", "2026-11-24", 4), roomId: "S222", date: "2026-11-24", slot: 4, bookedAt: "2026-11-23T05:15:00.000Z" };
  const bDayAfter = { id: bookingId("N203", "2026-11-25", 1), roomId: "N203", date: "2026-11-25", slot: 1, bookedAt: "2026-11-23T05:20:00.000Z" };
  const bCompleted = { id: bookingId("N202", "2026-11-23", 0), roomId: "N202", date: "2026-11-23", slot: 0 };
  const cancelled = [{ id: bookingId("N205", "2026-11-25", 2), roomId: "N205", date: "2026-11-25", slot: 2, cancelledAt: "2026-11-23T05:18:00.000Z" }];

  assert.equal(sanitizeCancelledBookings([...cancelled, { roomId: "NOPE", date: "bad", slot: 0, cancelledAt: "2026-11-23T05:18:00.000Z" }]).length, 1);

  assert.equal(detectBookingDate("What rooms have I booked today?", NOW), "2026-11-23");
  assert.equal(detectBookingDate("Show my booking tomorrow", NOW), "2026-11-24");
  assert.equal(detectBookingDate("Do I have a booking on Wednesday?", NOW), "2026-11-25");
  assert.equal(detectBookingDate("Bookings on 2026-11-24", NOW), "2026-11-24");

  const empty = getMyLibraryBookings({ bookings: [], cancelledBookings: [], now: NOW });
  assert.equal(empty.activeCount, 0);
  assert.equal(empty.completedCount, 0);
  assert.equal(empty.cancelledCount, 0);
  assert.equal(empty.items.length, 0);
  assert.match(empty.message, /do not have any library room bookings/i);

  // Mutually exclusive counts: 1 upcoming + 1 ended/completed + 1 cancelled
  const mixed = getMyLibraryBookings({ bookings: [bCompleted, bTomorrow], cancelledBookings: cancelled, now: NOW });
  assert.equal(mixed.activeCount, 1);
  assert.equal(mixed.upcomingCount, 1);
  assert.equal(mixed.completedCount, 1);
  assert.equal(mixed.cancelledCount, 1);
  const completedOnly = getMyLibraryBookings({ bookings: [bCompleted, bTomorrow], cancelledBookings: cancelled, filter: "completed", now: NOW });
  assert.deepEqual(completedOnly.items.map((i) => [i.roomId, i.status]), [["N202", "completed"]]);
  const upcomingOnly = getMyLibraryBookings({ bookings: [bCompleted, bTomorrow], cancelledBookings: cancelled, filter: "upcoming", now: NOW });
  assert.deepEqual(upcomingOnly.items.map((i) => [i.roomId, i.status]), [["S222", "upcoming"]]);

  // Date filter: today returns empty when only tomorrow is booked, while keeping activeCount
  const todayMismatch = getMyLibraryBookings({ bookings: [bTomorrow], date: "2026-11-23", now: NOW });
  assert.equal(todayMismatch.items.length, 0);
  assert.equal(todayMismatch.activeCount, 1);
  assert.match(todayMismatch.message, /no library room bookings for Today, Mon 23 Nov/i);
  const tomorrowMatch = getMyLibraryBookings({ bookings: [bTomorrow, bDayAfter], date: "2026-11-24", now: NOW });
  assert.deepEqual(tomorrowMatch.items.map((i) => i.roomId), ["S222"]);

  // Most recently booked vs next scheduled distinction + ambiguity with singular prompt
  const multi = getMyLibraryBookings({
    bookings: [bTomorrow, bDayAfter],
    query: "What time did I book the room?",
    now: NOW,
  });
  assert.equal(multi.nextScheduledBooking?.roomId, "S222");
  assert.equal(multi.mostRecentBooking?.roomId, "N203");
  assert.equal(multi.ambiguous, true);
  assert.match(multi.message, /Next scheduled: S222/);
  assert.match(multi.message, /Most recently booked: N203/);

  const recent = getMyLibraryBookings({ bookings: [bCompleted, bTomorrow, bDayAfter], filter: "recent", now: NOW });
  assert.equal(recent.items[0].roomId, "N203", "most recently booked slot surfaces first");
  assert.equal(recent.items[2].status, "completed", "ended slot is classified as completed");

  const closed = getMyLibraryBookings({ bookings: [{ id: bookingId("N205", "2026-11-25", 0), roomId: "N205", date: "2026-11-25", slot: 0 }], events: ["library-room-maintenance"], now: NOW });
  assert.equal(closed.items[0].closedRemark, "Under maintenance");

  // Multiple active bookings + ambiguous pronoun follow-up prompts clarification without mutating
  const memWithBookings = { ...createSessionMemory(), activeIntent: "my-bookings", entities: { ...createSessionMemory().entities, lastCardKind: "bookings" } };
  const ambiguousFollowUp = resolveContextualTurn("cancel it", memWithBookings, {
    classes: [],
    assignments: [],
    studySessions: [],
    personalEvents: [],
    bookings: [bTomorrow, bDayAfter],
    submitted: [],
    now: NOW,
  });
  assert.equal(ambiguousFollowUp.intentOverride, "clarify");
  assert.equal(ambiguousFollowUp.clarification?.options.length, 2);

  const exec = createDemoExecutor({
    prompt: "What rooms have I booked today?",
    context: sanitizeDemoContext({ library: { events: [], bookings: [bToday, bTomorrow], cancelledBookings: cancelled } }),
    apiKey: "",
    model: "gemini-2.5-flash",
  });
  const toolOut = await exec("get_my_library_bookings", {});
  assert.equal(toolOut.card?.kind, "bookings");
  if (toolOut.card?.kind === "bookings") {
    assert.equal(toolOut.card.result.dateFilter, "2026-11-23");
    assert.deepEqual(toolOut.card.result.items.map((i) => i.roomId), ["N201"]);
  }

  for (const question of ["What time did I book the room?", "I booked a room just now but forgot where and when"]) {
    assert.equal(isMyBookingsQuery(question), true);
    assert.equal(parseRoomRequest(question, NOW).isRoomRequest, false);
    const resolved = resolveContextualTurn(question, createSessionMemory(), {
      classes: [],
      assignments: [],
      studySessions: [],
      personalEvents: [],
      bookings: [bToday],
      submitted: [],
      now: NOW,
    });
    assert.equal(resolved.resetTopic, true);
    const qExec = createDemoExecutor({
      prompt: resolved.resolvedPrompt,
      context: sanitizeDemoContext({ library: { events: [], bookings: [bToday], cancelledBookings: cancelled } }),
      apiKey: "",
      model: "gemini-2.5-flash",
    });
    const out = await qExec("get_my_library_bookings", {});
    assert.equal(out.card?.kind, "bookings");
    if (out.card?.kind === "bookings") {
      assert.equal(out.card.result.items[0].roomId, "N201");
      assert.equal(out.card.result.items[0].startTime, "15:00");
      assert.equal(out.card.result.items[0].endTime, "17:00");
    }
  }
});

test("tryUndoLibraryBooking reports storage failure without mutating booking state", () => {
  const b = { id: bookingId("N201", "2026-11-24", 3), roomId: "N201", date: "2026-11-24", slot: 3 };
  const fail = tryUndoLibraryBooking({
    booking: b,
    currentBookings: [b],
    currentCancelled: [],
    cancelledAt: "2026-11-23T05:25:00.000Z",
    persist: () => false,
  });
  assert.equal(fail.ok, false);
  if (!fail.ok) assert.match(fail.error, /still saved/i);

  const ok = tryUndoLibraryBooking({
    booking: b,
    currentBookings: [b],
    currentCancelled: [],
    cancelledAt: "2026-11-23T05:25:00.000Z",
    persist: () => true,
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.bookings.length, 0);
    assert.equal(ok.cancelledBookings.length, 1);
    assert.equal(ok.cancelledBookings[0].id, b.id);
  }
});

test("booking date parsing supports historical and future dates beyond the 3-day reservation window", () => {
  assert.equal(detectBookingDate("What room did I book yesterday?", NOW), "2026-11-22");
  assert.equal(detectBookingDate("Show my booking from the day before yesterday", NOW), "2026-11-21");
  assert.equal(detectBookingDate("What rooms have I booked for Friday?", NOW), "2026-11-27");
  assert.equal(detectBookingDate("What room did I book for next Monday?", NOW), "2026-11-30");
  assert.equal(detectBookingDate("Did I book a room last Friday?", NOW), "2026-11-20");
  assert.equal(detectBookingDate("Did I book a room last Monday?", NOW), "2026-11-16");
  assert.equal(detectBookingDate("Show my booking on 27 Nov", NOW), "2026-11-27");
  assert.equal(detectBookingDate("Show my booking on 31 Feb", NOW), undefined);

  for (const q of ["What room did I book yesterday?", "What rooms have I booked for Friday?", "What room did I book for next Monday?"]) {
    assert.equal(isMyBookingsQuery(q), true, `expected lookup true: ${q}`);
  }

  const bToday = { id: bookingId("N201", "2026-11-23", 3), roomId: "N201", date: "2026-11-23", slot: 3 };
  const bYesterday = { id: bookingId("N202", "2026-11-22", 1), roomId: "N202", date: "2026-11-22", slot: 1 };
  const bFriday = { id: bookingId("S222", "2026-11-27", 2), roomId: "S222", date: "2026-11-27", slot: 2 };
  const bNextMonday = { id: bookingId("N203", "2026-11-30", 4), roomId: "N203", date: "2026-11-30", slot: 4 };
  const all = [bToday, bYesterday, bFriday, bNextMonday];

  const resYesterday = getMyLibraryBookings({ bookings: all, date: detectBookingDate("What room did I book yesterday?", NOW), now: NOW });
  assert.equal(resYesterday.items.length, 1);
  assert.equal(resYesterday.items[0].roomId, "N202");
  assert.equal(resYesterday.items[0].status, "completed");
  assert.equal(resYesterday.items[0].dateLabel, "Yesterday, Sun 22 Nov");

  const resFriday = getMyLibraryBookings({ bookings: all, date: detectBookingDate("What rooms have I booked for Friday?", NOW), now: NOW });
  assert.deepEqual(resFriday.items.map((i) => i.roomId), ["S222"]);

  const resNextMon = getMyLibraryBookings({ bookings: all, date: detectBookingDate("What room did I book for next Monday?", NOW), now: NOW });
  assert.deepEqual(resNextMon.items.map((i) => i.roomId), ["N203"]);
});
