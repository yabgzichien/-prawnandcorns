import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import { buildDailyBriefing } from "../src/lib/briefing.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { suggestTodayPlan } from "../src/lib/today-plan.ts";
import { tryConfirmStudyPlan } from "../src/lib/planning.ts";
import { tasksFrom, classBlocksFrom } from "../src/lib/planning-demo.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

const context = { classes: CLASSES, assignments: ASSIGNMENTS, studySessions: [], personalEvents: [], bookings: [], submitted: [], now: DEMO_NOW };
const propose = (c: Parameters<typeof suggestTodayPlan>[1] = context, prefs = DEFAULT_PREFERENCES) => suggestTodayPlan(buildDailyBriefing(c), c, prefs);

test("Today suggests a contiguous checked focus block, free time and transition before class", () => {
  const p = propose()!;
  assert.ok(p);
  assert.equal(p.session.taskId, "a1");
  assert.deepEqual(p.segments.map(s => [s.kind, s.start.slice(11,16), s.end.slice(11,16), s.minutes]), [
    ["study", "13:20", "14:20", 60], ["free", "14:20", "15:50", 90], ["buffer", "15:50", "16:00", 10],
  ]);
  const approved = tryConfirmStudyPlan([p.session], [], tasksFrom(ASSIGNMENTS), classBlocksFrom(CLASSES), p.blocked, DEMO_NOW.toISOString());
  assert.equal(approved.ok, true);
  if (approved.ok) assert.deepEqual(approved.sessions, [p.session]);
  assert.equal(propose({ ...context, studySessions: [p.session] }), null);
});

test("Today respects protected routines, personal plans, study windows and deadlines", () => {
  const prefs = { ...DEFAULT_PREFERENCES, protectedBlocks: [{ id: "lunch", label: "Lunch", days: [0], start: "13:20", end: "14:00" }], studyWindow: { start: "09:00", end: "16:00" } };
  const p = propose(context, prefs)!;
  assert.ok(p);
  assert.equal(p.session.start.slice(11,16), "14:00");
  const c = { ...context, personalEvents: [{ id: "busy", title: "Meeting", start: "2026-11-23T14:00:00+08:00", end: "2026-11-23T15:55:00+08:00" }] };
  assert.equal(propose(c, prefs), null);
  assert.equal(propose(context, { ...DEFAULT_PREFERENCES, studyWindow: { start: "09:00", end: "13:40" } }), null);
  const soon = { ...context, assignments: ASSIGNMENTS.map(a => a.id === "a1" ? { ...a, due: "2026-11-23T15:00:00+08:00" } : a) };
  assert.equal(propose(soon), null);
});

test("Today refuses a conflicting day and does not propose completed work", () => {
  const c = { ...context, personalEvents: [{ id: "conflict", title: "Meeting", start: "2026-11-23T16:00:00+08:00", end: "2026-11-23T17:00:00+08:00" }] };
  assert.equal(propose(c), null);
  assert.equal(propose({ ...context, submitted: ASSIGNMENTS.map(a => a.id) }), null);
});
