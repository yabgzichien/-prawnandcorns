import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import { dayOffSummary, isSickDayRequest, lecturerAddress, planDayOff, type DayOffSources } from "../src/lib/day-off.ts";
import { reviewMessage } from "../src/lib/communication.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";

const sources = (over: Partial<DayOffSources> = {}): DayOffSources => ({
  classes: CLASSES, assignments: ASSIGNMENTS, personalEvents: [], submitted: [],
  studySessions: [
    { id: "s-essay", taskId: "a4", title: "Reflective Essay: Draft", start: "2026-11-24T19:00:00+08:00", end: "2026-11-24T20:00:00+08:00" },
    { id: "s-other", taskId: "a4", title: "Reflective Essay: Draft", start: "2026-11-26T10:00:00+08:00", end: "2026-11-26T11:00:00+08:00" },
  ],
  bookings: [{ id: "b-tue", roomId: "SSR1", date: "2026-11-24", slot: 4 }, { id: "b-wed", roomId: "SSR1", date: "2026-11-25", slot: 4 }],
  ...over,
});

test("only first-person sickness on a day becomes a sick day", () => {
  for (const t of ["I'm sick tomorrow", "I have a fever today", "I'll be on MC tomorrow", "I am unwell and cannot attend class on Tuesday"]) assert.equal(isSickDayRequest(t), true, t);
  for (const t of ["is the clinic open?", "book a library room tomorrow", "my friend is sick", "where is the doctor"]) assert.equal(isSickDayRequest(t), false, t);
});

test("one sentence covers the slip, the lecturers, study sessions and bookings on that day only", () => {
  const plan = planDayOff("I'm sick tomorrow", sources());
  assert.equal(plan.days, "Tue 24 Nov");
  assert.deepEqual({ ...plan.leave, note: undefined }, { reason: "sick", start: "2026-11-24", end: "2026-11-24", note: undefined, proof: null });
  assert.equal(plan.classCount, 2);
  assert.deepEqual(plan.mails.map((m) => m.to.email).sort(), ["dr.ooi@demo.invalid", "prof.chen@demo.invalid"]);
  for (const m of plan.mails) assert.deepEqual(reviewMessage(m.subject, m.body), [], "a mail with a placeholder would be refused");
  assert.equal(plan.moves.length, 1);
  const move = plan.moves[0];
  assert.equal(move.type, "move_study_session");
  assert.ok(move.type === "move_study_session" && move.start > "2026-11-25" && move.end <= "2026-11-27T12:00:00+08:00", "moved after the sick day and before the essay is due");
  assert.deepEqual(plan.bookings.map((b) => [b.id, b.canCancel]), [["b-tue", true]]);
  assert.ok(plan.warnings.some((w) => w.includes("Quiz 3")), "a deadline on the sick day is flagged, not moved");
});

test("a session with no free time before its deadline is offered as a drop, never past the deadline", () => {
  const plan = planDayOff("I'm sick tomorrow", sources({ studySessions: [{ id: "s-lab", taskId: "a2", title: "Quiz 3", start: "2026-11-24T16:00:00+08:00", end: "2026-11-24T17:00:00+08:00" }], bookings: [] }));
  assert.equal(plan.moves[0].type, "remove_study_session");
  assert.ok(!dayOffSummary(plan).includes("moved"));
});

test("the summary counts what is ready and how to approve", () => {
  const text = dayOffSummary(planDayOff("I'm sick tomorrow", sources()));
  assert.equal(text, "For Tue 24 Nov I prepared a leave slip, 2 emails to your lecturers, 1 study session moved and 1 library booking to cancel. You attach your doctor's medical certificate and approve once, and one Undo puts everything back.");
  assert.doesNotMatch(text, new RegExp("[\u00b7\u2014\u2013]"));
});

test("lecturer addresses follow the demo inbox and never a real domain", () => {
  assert.equal(lecturerAddress("Dr. Lim (demo)"), "dr.lim@demo.invalid");
  assert.equal(lecturerAddress("Ms. Rao (demo)"), "ms.rao@demo.invalid");
});

test("the model's leave tool returns the combined card for a sick day and nothing is saved", async () => {
  const context = sanitizeDemoContext({ studySessions: sources().studySessions, library: { events: [], bookings: sources().bookings } });
  const run = createDemoExecutor({ prompt: "I'm sick tomorrow", context, apiKey: "", model: "gemini-2.5-flash" });
  const result = await run("prepare_leave_slip", { request: "I'm sick tomorrow" });
  assert.equal(result.card?.kind, "day-off");
  assert.equal((result.value as { submitted: boolean }).submitted, false);
  const other = await run("prepare_leave_slip", { request: "My grandmother passed away, I cannot attend class tomorrow" });
  assert.equal(other.card?.kind, "leave");
});

test("bookings on the sick day reach the model's card label by room name", () => {
  const plan = planDayOff("I'm sick tomorrow", sources());
  assert.equal(plan.bookings[0].label, "Student success room 1, Tue 24 Nov, 17:00 to 19:00");
});
