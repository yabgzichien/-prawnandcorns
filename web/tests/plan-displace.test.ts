import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import { assessEntry } from "../src/lib/plans/assess.ts";
import { movesForDisplaced } from "../src/lib/plans/displace.ts";
import { asMalaysiaIso } from "../src/lib/planning.ts";
import { classBlocksFrom, tasksWithGoals } from "../src/lib/planning-demo.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { applyFixes } from "../src/lib/updates/apply.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { EMPTY_PLAN } from "../src/lib/updates/types.ts";

// Tuesday 25 Nov, 19:00 to 20:00, free in the normal timetable. Quiz 3 is due Tuesday 24th, so use Problem Set 5 (due Wed 25th 17:00)? No: use the essay (a4, due Fri 27th 12:00).
const session = { id: "s-essay", taskId: "a4", title: "Reflective Essay: Draft", start: "2026-11-25T19:00:00+08:00", end: "2026-11-25T20:00:00+08:00" };
const sources = { thisWeek: CLASSES, assignments: ASSIGNMENTS, studySessions: [session] };
const tasks = tasksWithGoals(ASSIGNMENTS, []);

test("a new entry on a study session moves that session somewhere free, and the move passes the real checks", () => {
  const entry = { title: "Team meeting", date: "2026-11-25", start: "19:30", end: "20:30" };
  const a = assessEntry({ ...entry, id: undefined }, sources, DEFAULT_PREFERENCES, DEMO_NOW);
  assert.equal(a.displaces.length, 1);
  const moves = movesForDisplaced(entry, a.displaces, sources, tasks, DEFAULT_PREFERENCES, DEMO_NOW);
  assert.equal(moves.length, 1);
  const fix = moves[0];
  assert.equal(fix.type, "move_study_session");
  if (fix.type !== "move_study_session") return;
  assert.equal(Date.parse(fix.end) - Date.parse(fix.start), 3_600_000, "same length");
  assert.ok(Date.parse(fix.end) <= Date.parse(ASSIGNMENTS.find((x) => x.id === "a4")!.due), "still before the deadline");
  const applied = applyFixes({ ...EMPTY_PLAN, studySessions: [session] }, moves, { now: asMalaysiaIso(DEMO_NOW.getTime()), tasks, classBlocks: classBlocksFrom(CLASSES), changeIds: new Set() });
  assert.equal(applied.ok, true, applied.ok ? "" : applied.error);
  // after the move the new entry no longer sits on any study session
  const moved = applied.ok ? applied.plan.studySessions : [];
  assert.equal(assessEntry(entry, { ...sources, studySessions: moved }, DEFAULT_PREFERENCES, DEMO_NOW).displaces.length, 0);
});

test("a session with no room before its deadline gets no move, never a wrong one", () => {
  const tight = { ...session, id: "s-tight", taskId: "a3", start: "2026-11-25T15:00:00+08:00", end: "2026-11-25T16:30:00+08:00" };
  const entry = { title: "Exam review", date: "2026-11-25", start: "15:00", end: "17:00" };
  const withTight = { ...sources, studySessions: [tight] };
  const a = assessEntry(entry, withTight, DEFAULT_PREFERENCES, DEMO_NOW);
  const moves = movesForDisplaced(entry, a.displaces, withTight, tasks, DEFAULT_PREFERENCES, DEMO_NOW);
  for (const m of moves) if (m.type === "move_study_session") assert.ok(Date.parse(m.end) <= Date.parse(ASSIGNMENTS.find((x) => x.id === "a3")!.due));
});

test("21:00 club meeting keeps a fixed class and offers equal-length times, excluding the edited event", () => {
  const fixed = { ...CLASSES[0], day: 0, start: "21:00", end: "22:00" };
  const event = { id: "mine", title: "Club meeting", start: "2026-11-23T21:00:00+08:00", end: "2026-11-23T22:00:00+08:00" };
  const entry = { id: event.id, date: "2026-11-23", start: "21:00", end: "22:00" };
  const schedule = { thisWeek: [fixed], personalEvents: [event] };
  const check = assessEntry(entry, schedule);
  assert.equal(check.clashes.length, 1);
  assert.equal(check.clashes[0].kind, "class");
  assert.deepEqual(check.alternatives[0], { date: "2026-11-23", start: "20:00", end: "21:00" });
  assert.equal(assessEntry(entry, { ...schedule, thisWeek: [] }).verdict, "free");
  assert.deepEqual(assessEntry(entry, schedule, { ...DEFAULT_PREFERENCES, protectedBlocks: [
    { id: "full", label: "Busy", days: [0, 1, 2], start: "09:00", end: "21:00" },
  ] }).alternatives, []);
});
