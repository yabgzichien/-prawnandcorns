import assert from "node:assert/strict";
import test from "node:test";
import { planRepairs } from "../src/lib/sync/plan-repair.ts";
import { campusDataFrom } from "../src/lib/sync/view.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { sync, ALL } from "./campus-helpers.ts";
import type { StudySession } from "../src/lib/planning.ts";

async function fixture(events: string[], sessions: StudySession[]) {
  const base = await sync([], null);
  const next = await sync(events, base.snapshot);
  const data = campusDataFrom(next.snapshot.items, next.snapshot.account, ALL);
  return { changes: next.changes, input: { thisWeek: data.classes, assignments: data.assignments, studySessions: sessions, personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } };
}
const session = { id: "saved-math", taskId: "a3", title: "Problem Set 5", start: "2026-11-25T13:00:00+08:00", end: "2026-11-25T14:00:00+08:00" };

test("a shortened deadline produces a duration-preserving move, not a deletion", async () => {
  const { changes, input } = await fixture(["shorten-problem-set-deadline"], [session]);
  const [repair] = planRepairs(changes, input);
  assert.equal(repair.original, session);
  assert.ok(repair.fix);
  assert.equal(repair.fix.type, "move_study_session");
  assert.equal(Date.parse(repair.fix.end) - Date.parse(repair.fix.start), 3600_000);
  assert.ok(Date.parse(repair.fix.end) <= Date.parse("2026-11-24T17:00:00+08:00"));
  assert.equal(input.studySessions[0].start, session.start);
  assert.deepEqual(planRepairs(changes, { ...input, studySessions: [{ ...session, start: repair.fix.start, end: repair.fix.end }] }), []);
  const unavailable = { ...input, preferences: { ...DEFAULT_PREFERENCES, protectedBlocks: [{ id: "busy", label: "Unavailable", days: [0,1,2,3,4,5,6], start: "09:00", end: "21:00" }] } };
  assert.equal(planRepairs(changes, unavailable)[0].fix, null);
});

test("a make-up class triggers repair, but a room-only change or extension does not", async () => {
  const monday = { ...session, id: "monday", taskId: "a1", title: "Lab 6", start: "2026-11-23T14:00:00+08:00", end: "2026-11-23T15:00:00+08:00" };
  const { changes, input } = await fixture(["recovery-monday-makeup"], [monday]);
  const [repair] = planRepairs(changes, input);
  assert.match(repair.reason, /changed class/);
  assert.ok(repair.fix);
  assert.ok(Date.parse(repair.fix.end) <= Date.parse(monday.start) || Date.parse(repair.fix.start) >= Date.parse(monday.end));
  const extension = await fixture(["extend-lab6-deadline", "move-class-tue"], [monday]);
  assert.deepEqual(planRepairs(extension.changes, extension.input), []);
  assert.deepEqual(planRepairs(changes, { ...input, submitted: ["a1"] }), []);
});
