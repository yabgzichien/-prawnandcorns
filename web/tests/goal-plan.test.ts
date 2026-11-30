import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import { busyOn } from "../src/lib/eventfit/check.ts";
import { freeIntervalsOn, freeMinutesOn, planGoal } from "../src/lib/goals/plan.ts";
import { sanitizeGoals, sanitizePreferences } from "../src/lib/goals/sanitize.ts";
import { DEFAULT_PREFERENCES, type Goal, type Preferences } from "../src/lib/goals/types.ts";
import { tasksWithGoals } from "../src/lib/planning-demo.ts";
import { tryConfirmStudyPlan, asMalaysiaIso } from "../src/lib/planning.ts";
import { classBlocksFrom } from "../src/lib/planning-demo.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { toMinutes } from "../src/lib/events/checks.ts";

const sources = { thisWeek: CLASSES, assignments: ASSIGNMENTS };
const goal = (over: Partial<Goal> = {}): Goal => ({ id: "g-slides", title: "My part of the group slides", deadline: "2026-11-26T18:00:00+08:00", effortMinutes: 180, createdAt: "2026-11-23T13:20:00+08:00", ...over });
const badminton: Preferences = { ...DEFAULT_PREFERENCES, protectedBlocks: [{ id: "p1", label: "Badminton", days: [1, 3], start: "17:00", end: "19:00" }] };

test("free time removes classes and a routine block only on the days it applies", () => {
  // Tuesday 24 Nov and Wednesday 25 Nov
  const tueBusy = busyOn("2026-11-24", sources);
  assert.ok(tueBusy.length > 0, "the demo timetable has classes on Tuesday");
  for (const [s, e] of freeIntervalsOn("2026-11-24", badminton, sources)) {
    for (const b of tueBusy) assert.ok(e <= toMinutes(b.start) || s >= toMinutes(b.end), `free ${s}-${e} overlaps ${b.label}`);
    assert.ok(e <= 17 * 60 || s >= 19 * 60, "badminton Tuesday 17:00 to 19:00 stays free");
  }
  const wedWith = freeMinutesOn("2026-11-25", badminton, sources);
  const wedWithout = freeMinutesOn("2026-11-25", DEFAULT_PREFERENCES, sources);
  assert.equal(wedWith, wedWithout, "Wednesday has no badminton block");
});

test("a goal plan meets every rule: window, buffer, no overlaps, exact effort, routine kept", () => {
  const plan = planGoal({ goal: goal(), prefs: badminton, sources });
  assert.equal(plan.feasible, true);
  assert.equal(plan.shortfallMinutes, 0);
  const total = plan.sessions.reduce((n, s) => n + (Date.parse(s.end) - Date.parse(s.start)) / 60_000, 0);
  assert.equal(total, 180);
  const latest = Date.parse(goal().deadline) - 3 * 3_600_000;
  for (const s of plan.sessions) {
    assert.ok(Date.parse(s.end) <= latest, `${s.id} ends after deadline minus buffer`);
    assert.ok(Date.parse(s.start) >= DEMO_NOW.getTime(), "nothing in the past");
    const date = s.start.slice(0, 10);
    const a = toMinutes(s.start.slice(11, 16));
    const b = toMinutes(s.end.slice(11, 16));
    assert.ok(a >= 9 * 60 && b <= 21 * 60, "inside 09:00 to 21:00");
    for (const x of busyOn(date, sources)) assert.ok(b <= toMinutes(x.start) || a >= toMinutes(x.end), `${s.id} overlaps ${x.label}`);
    const weekday = (new Date(`${date}T12:00:00+08:00`).getUTCDay() + 6) % 7;
    if (weekday === 1 || weekday === 3) assert.ok(b <= 17 * 60 || a >= 19 * 60, `${s.id} sits on badminton`);
  }
  for (let i = 1; i < plan.sessions.length; i++) assert.ok(plan.sessions[i - 1].end <= plan.sessions[i].start, "sessions do not overlap each other");
  assert.equal(plan.rationale.length, plan.sessions.length);
  assert.ok(plan.protectedKept.some((p) => p.startsWith("Badminton")));
  assert.ok(plan.trace.length >= 4);
});

test("the same inputs give the same plan", () => {
  assert.deepEqual(planGoal({ goal: goal(), prefs: badminton, sources }), planGoal({ goal: goal(), prefs: badminton, sources }));
});

test("work is spread over days when there is room", () => {
  const plan = planGoal({ goal: goal({ deadline: "2026-11-29T18:00:00+08:00", effortMinutes: 240 }), prefs: DEFAULT_PREFERENCES, sources });
  assert.equal(plan.feasible, true);
  const days = new Set(plan.sessions.map((s) => s.start.slice(0, 10)));
  assert.ok(days.size >= 2, "four hours over six days should not land on one day");
});

test("a goal that cannot fit says by how much and offers options that really fit", () => {
  const tight = goal({ deadline: "2026-11-24T12:00:00+08:00", effortMinutes: 600 });
  const plan = planGoal({ goal: tight, prefs: badminton, sources });
  assert.equal(plan.feasible, false);
  assert.ok(plan.shortfallMinutes > 0 && plan.shortfallMinutes <= 600);
  for (const option of plan.options) {
    const again = planGoal({ goal: tight, prefs: option.prefs, sources, skipOptions: true });
    assert.equal(again.shortfallMinutes, 0, `option ${option.id} should fit`);
  }
});

test("a plan never removes a routine block on its own", () => {
  const tight = goal({ deadline: "2026-11-24T12:00:00+08:00", effortMinutes: 600 });
  const plan = planGoal({ goal: tight, prefs: badminton, sources });
  assert.equal(plan.options.every((o) => o.id.startsWith("release-") ? true : o.prefs.protectedBlocks.length === 1), true);
  assert.ok(plan.sessions.every((s) => { const a = toMinutes(s.start.slice(11, 16)); const b = toMinutes(s.end.slice(11, 16)); const w = (new Date(`${s.start.slice(0, 10)}T12:00:00+08:00`).getUTCDay() + 6) % 7; return !(w === 1 || w === 3) || b <= 17 * 60 || a >= 19 * 60; }));
});

test("every session the planner returns passes the confirm gate", () => {
  const g = goal();
  const plan = planGoal({ goal: g, prefs: badminton, sources });
  const result = tryConfirmStudyPlan(plan.sessions.slice(0, 12), [], tasksWithGoals(ASSIGNMENTS, [g]), classBlocksFrom(CLASSES), [], asMalaysiaIso(DEMO_NOW.getTime()), { maxProposed: 12 });
  assert.equal(result.ok, true, result.ok ? "" : result.error);
});

test("goal sessions survive sanitising and are known to the shared task list", () => {
  const g = goal();
  const [clean] = sanitizeGoals([g, { id: "bad" }, "x", null]);
  assert.deepEqual(clean, g);
  assert.equal(sanitizeGoals([{ ...g, effortMinutes: 99999 }]).length, 0);
  assert.equal(tasksWithGoals(ASSIGNMENTS, [g]).find((t) => t.id === g.id)?.due, g.deadline);
  assert.equal(tasksWithGoals(ASSIGNMENTS, [{ ...g, id: "a1" }]).filter((t) => t.id === "a1").length, 1, "a goal cannot shadow an assignment id");
});

test("preferences are clamped and cleaned", () => {
  const p = sanitizePreferences({ studyWindow: { start: "06:00", end: "23:30" }, protectedBlocks: [{ id: "x", label: "<b>Gym</b>", days: [0, 9, 2], start: "17:00", end: "16:00" }, { id: "ok", label: "Gym", days: [0, 2], start: "17:00", end: "18:30" }], blockMinutes: { min: 500, max: 20 }, bufferHours: 400 });
  assert.deepEqual(p.studyWindow, { start: "09:00", end: "21:00" });
  assert.equal(p.protectedBlocks.length, 1);
  assert.equal(p.protectedBlocks[0].id, "ok");
  assert.ok(p.blockMinutes.min <= p.blockMinutes.max);
  assert.ok(p.bufferHours <= 24);
  assert.deepEqual(sanitizePreferences(null), DEFAULT_PREFERENCES);
});
