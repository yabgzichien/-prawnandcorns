import assert from "node:assert/strict";
import test from "node:test";
import { addHabitSignals, bandOf, habitSignalsFromReview, learnedHabit, MAX_HABIT_SIGNALS, preferencesForHabit, readHabits, recordHabits, sanitizeHabits, HABITS_KEY, type HabitSignal } from "../src/lib/habits.ts";
import { buildProactiveChat } from "../src/lib/sync/proactive-chat.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import type { Fix } from "../src/lib/updates/types.ts";
import { ALL, contextAfter, sync } from "./campus-helpers.ts";

const AT = "2026-11-23T10:00:00Z";
const starter: Fix = { id: "proactive-study", type: "add_study_session", sessionId: "s1", taskId: "a7", title: "Lab 4", start: "2026-11-23T13:30:00+08:00", end: "2026-11-23T14:30:00+08:00", reason: "", source: "" };

test("bands follow Malaysia local time", () => {
  assert.equal(bandOf("2026-11-23T09:00:00+08:00"), "morning");
  assert.equal(bandOf("2026-11-23T13:30:00+08:00"), "afternoon");
  assert.equal(bandOf("2026-11-23T19:00:00+08:00"), "evening");
  assert.equal(bandOf("nonsense"), null);
});

test("an edit to the evening is learned; untouched or same-band edits teach nothing new", () => {
  const evening = { ...starter, start: "2026-11-23T19:00:00+08:00", end: "2026-11-23T20:00:00+08:00" } as Fix;
  assert.deepEqual(habitSignalsFromReview({ proposed: [starter], effective: [evening], chosen: new Set(["proactive-study"]), rejectedAll: false, at: AT }),
    [{ kind: "accepted", at: AT }, { kind: "moved", from: "afternoon", to: "evening", at: AT }]);
  const later = { ...starter, start: "2026-11-23T15:00:00+08:00", end: "2026-11-23T16:00:00+08:00" } as Fix;
  assert.deepEqual(habitSignalsFromReview({ proposed: [starter], effective: [later], chosen: new Set(["proactive-study"]), rejectedAll: false, at: AT }), [{ kind: "accepted", at: AT }]);
});

test("unticking or rejecting a starter session counts as declined; other fix types teach nothing", () => {
  const reminder: Fix = { id: "r", type: "add_reminder", title: "Pay", at: "2026-11-24T09:00:00+08:00", reason: "", source: "" };
  assert.deepEqual(habitSignalsFromReview({ proposed: [starter, reminder], effective: [starter, reminder], chosen: new Set(["r"]), rejectedAll: false, at: AT }), [{ kind: "declined", at: AT }]);
  assert.deepEqual(habitSignalsFromReview({ proposed: [starter], effective: [starter], chosen: new Set(["proactive-study"]), rejectedAll: true, at: AT }), [{ kind: "declined", at: AT }]);
});

test("the latest move wins, and two declines in a row stop starter sessions until one is accepted", () => {
  const moved = (to: "morning" | "evening"): HabitSignal => ({ kind: "moved", from: "afternoon", to, at: AT });
  assert.deepEqual(learnedHabit([moved("morning"), moved("evening")]), { band: "evening", skipStarter: false });
  assert.equal(learnedHabit([{ kind: "declined", at: AT }, { kind: "declined", at: AT }]).skipStarter, true);
  assert.equal(learnedHabit([{ kind: "declined", at: AT }, { kind: "declined", at: AT }, { kind: "accepted", at: AT }]).skipStarter, false);
  assert.deepEqual(learnedHabit([]), { band: null, skipStarter: false });
});

test("a learned window stays inside the student's own window", () => {
  assert.deepEqual(preferencesForHabit(DEFAULT_PREFERENCES, "evening")?.studyWindow, { start: "17:00", end: "21:00" });
  assert.deepEqual(preferencesForHabit({ ...DEFAULT_PREFERENCES, studyWindow: { start: "09:00", end: "18:30" } }, "evening")?.studyWindow, { start: "17:00", end: "18:30" });
  assert.equal(preferencesForHabit({ ...DEFAULT_PREFERENCES, studyWindow: { start: "09:00", end: "17:30" } }, "evening"), null);
});

test("stored signals are sanitised and bounded", () => {
  assert.deepEqual(sanitizeHabits([{ kind: "moved", from: "noon", to: "evening", at: AT }, { kind: "declined", at: "never" }, { kind: "hack", at: AT }, null]), []);
  let list: HabitSignal[] = [];
  for (let i = 0; i < 40; i++) list = addHabitSignals(list, [{ kind: "declined", at: AT }]);
  assert.equal(list.length, MAX_HABIT_SIGNALS);
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  assert.equal(recordHabits([{ kind: "moved", from: "afternoon", to: "evening", at: AT }], storage), true);
  assert.equal(readHabits(storage).length, 1);
  store.set(HABITS_KEY, "not json");
  assert.deepEqual(readHabits(storage), []);
});

async function starterWith(habits: HabitSignal[]) {
  const ctx = await contextAfter(["new-moodle-assignment"]);
  const snapshot = (await sync(["new-moodle-assignment"], (await sync([], null)).snapshot)).snapshot;
  const out = buildProactiveChat(ctx, { live: ALL, failed: [], habits, plan: { thisWeek: ctx.data.classes, assignments: ctx.data.assignments, studySessions: [], personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } }, snapshot, [], ctx.changes);
  return { out, session: out.proposal.fixes.find(f => f.type === "add_study_session") };
}

test("the next proactive plan follows the learned habit and says why", async () => {
  const plain = await starterWith([]);
  assert.equal(plain.session && bandOf((plain.session as Extract<Fix, { start: string }>).start), "afternoon");
  const learned = await starterWith([{ kind: "moved", from: "afternoon", to: "evening", at: AT }]);
  assert.ok(learned.session && learned.session.type === "add_study_session");
  assert.equal(bandOf(learned.session.start), "evening");
  assert.match(learned.session.reason, /^Last time you moved a study session to the evening, so I put this one in the evening too\./);
  assert.ok(learned.out.text.includes("Last time you moved a study session to the evening"));
});

test("after two declines Compass holds back the starter session and says so", async () => {
  const { out, session } = await starterWith([{ kind: "declined", at: AT }, { kind: "declined", at: AT }]);
  assert.equal(session, undefined);
  assert.ok(out.text.includes("You turned down my last two starter sessions"));
});
