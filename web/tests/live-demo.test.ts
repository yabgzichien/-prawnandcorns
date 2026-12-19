import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isCampusInfoQuestion, offlineAnswer } from "../src/lib/knowledge/offline.ts";
import { loadIndex, searchKnowledge } from "../src/lib/knowledge/search.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { parseEventRequest } from "../src/lib/events/request.ts";
import { findRooms, parseRoomRequest } from "../src/lib/library/search.ts";
import { buildWorld } from "../src/lib/world/world.ts";
import { libraryRooms } from "../src/lib/world/payloads.ts";

const index = loadIndex(JSON.parse(readFileSync(new URL("../knowledge/index.json", import.meta.url), "utf8")));
test("handbook answers keep lists intact and use the undergraduate programme", async () => {
  for (const [query, pattern] of [
    ["What items can I bring into the exam hall?", /stationery[\s\S]*student id[\s\S]*water bottles/i],
    ["How do I defer my studies?", /Admissions Office/i],
    ["Which school offers artificial intelligence?", /School of Artificial Intelligence and Robotics/i],
  ] as const) {
    assert.ok(isCampusInfoQuestion(query), query);
    const text = offlineAnswer(query, await searchKnowledge(query, index)) ?? "";
    assert.match(text, pattern);
    assert.match(text, /\[1\]/);
  }
});
test("network setup and personal contact requests are different from public answers", async () => {
  for (const query of ["What is the campus wifi password?", "What is my lecturer's personal phone number?"]) {
    assert.ok(isCampusInfoQuestion(query));
    const r = await searchKnowledge(query, index, { vector: async () => { throw Error("unexpected lookup"); } });
    assert.equal(r.coverage, "none");
    assert.equal(r.results.length, 0);
    if (query.includes("wifi")) assert.equal(r.suggestedOffice, "it");
  }
  assert.ok((await searchKnowledge("how do I connect to the campus wifi", index)).results.length);
});
test("the requested room is preferred and maintenance is explained before offering another", async () => {
  const prompt = "Book silent study room N205 tomorrow at 3pm";
  const ctx = sanitizeDemoContext({ library: { events: ["library-room-maintenance"] } });
  const run = createDemoExecutor({ prompt, context: ctx, apiKey: "", model: "test" });
  const { card } = await run("find_library_rooms", { request: prompt });
  assert.ok(card?.kind === "rooms");
  assert.match(card.summary, /N205.*maintenance/i);
  assert.ok(card.alternatives && card.options.length && card.options.every(o => o.roomId !== "N205"));
  const day = libraryRooms(buildWorld(), "2026-12-15")!;
  assert.equal(day.rooms.length, 43);
  const free = day.rooms.find(r => r.id === "N205")!.slots.find(s => s.status === "available")!;
  const found = await findRooms(async () => day, { ...parseRoomRequest(prompt), slots: [free.index] }, []);
  assert.equal(found.options[0].roomId, "N205");
});
test("a spoken starting landmark cannot replace the destination", async () => {
  const prompt = "I'm lost near the library. How do I walk to Block A1?";
  const run = createDemoExecutor({ prompt, context: sanitizeDemoContext({}), apiKey: "", model: "test" });
  const { card } = await run("find_demo_room", { query: "Block A1", navigate: true });
  assert.ok(card?.kind === "room" && card.navigate);
  assert.equal(card.from, "A3-LIB");
  assert.equal(card.place.id, "A1");
});
test("club application keeps the named organiser and both resource quantities", () => {
  const req = parseEventRequest("Book 2 classrooms and 30 plastic chairs for our Cybersecurity Club workshop on 31 December from 4pm to 8pm for 50 people");
  assert.equal(req.organisers, "Cybersecurity Club");
  assert.deepEqual([req.roomCount, req.participants, req.start, req.end, req.date], [2, 50, "16:00", "20:00", "2026-12-31"]);
  assert.deepEqual(req.items, [{ itemId: "plastic-chair", qty: 30 }]);
});

import { roomConflicts } from "../src/lib/library/overlap.ts";
import { buildTimeline } from "../src/lib/calendar/timeline.ts";
import { CLASSES } from "../src/lib/data/academics.ts";

test("room warnings show all conflicting commitments, ignore cancelled classes and exclude adjacent times", () => {
  const date = "2026-11-24";
  const rows = buildTimeline({ classes: CLASSES, assignments: [], submitted: [], dues: [], currency: "MYR",
    personalEvents: [{ id: "demo", title: "Team review", start: date + "T16:00:00+08:00", end: date + "T17:00:00+08:00" }] });
  assert.match(roomConflicts(date, 3, rows), /CST1103.*14:00 to 16:00.*Team review/);
  assert.equal(roomConflicts(date, 4, rows), "");
  assert.equal(roomConflicts(date, 3, rows.map(i => i.kind === "class" ? { ...i, state: "cancelled" } : i)), "Team review (16:00 to 17:00)");
});
