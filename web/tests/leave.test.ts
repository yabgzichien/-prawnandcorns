import assert from "node:assert/strict";
import test from "node:test";
import { checkLeave, classesMissed, detectLeaveReason, draftLeave, isLeaveRequest, leaveWarnings, nextSlipId, parseLeaveDates, sanitizeSlips, slipFrom } from "../src/lib/leave.ts";

const proof = { name: "mc.pdf", size: 120_000 };
const NOW = new Date("2026-11-23T13:20:00+08:00"); // Monday

test("messages about being away from class are recognised, others are not", () => {
  for (const t of [
    "I cannot attend class to day because I am sick, help me apply for a sick leave",
    "apply for sick leave tomorrow", "I can't go to lectures on Friday, I have a fever", "my grandmother passed away, I need to miss class",
    "I need a medical certificate slip", "how do I apply for emergency leave", "I will be absent from class tomorrow",
  ]) assert.equal(isLeaveRequest(t), true, t);
  for (const t of [
    "What's due this week?", "Draft an email to Finance about my fee instalment", "leave a review for the cafe", "Is my 2pm class still on?",
    "the air-con in my room is not working", "Where is A3-601?", "can I join the robotics club",
  ]) assert.equal(isLeaveRequest(t), false, t);
});

test("the reason is read from the message", () => {
  assert.equal(detectLeaveReason("I am sick"), "sick");
  assert.equal(detectLeaveReason("my uncle passed away, funeral on Friday"), "bereavement");
  assert.equal(detectLeaveReason("family emergency at home"), "emergency");
  assert.equal(detectLeaveReason("I want to skip"), null);
});

test("dates default to today and are marked as assumed", () => {
  assert.deepEqual(parseLeaveDates("I am sick", NOW), { start: "2026-11-23", end: "2026-11-23", assumed: true });
  assert.deepEqual(parseLeaveDates("cannot attend class to day", NOW), { start: "2026-11-23", end: "2026-11-23", assumed: false });
  assert.deepEqual(parseLeaveDates("sick leave tomorrow", NOW), { start: "2026-11-24", end: "2026-11-24", assumed: false });
  assert.deepEqual(parseLeaveDates("sick leave on friday", NOW), { start: "2026-11-27", end: "2026-11-27", assumed: false });
  assert.deepEqual(parseLeaveDates("sick for 3 days from tomorrow", NOW), { start: "2026-11-24", end: "2026-11-26", assumed: false });
  assert.deepEqual(parseLeaveDates("away 2026-12-02 to 2026-12-01", NOW), { start: "2026-12-01", end: "2026-12-02", assumed: false });
});

test("the draft starts without proof and keeps the student's words", () => {
  const { draft, datesAssumed } = draftLeave("I cannot attend class to day because I am sick, help me apply for a sick leave", NOW);
  assert.equal(draft.reason, "sick");
  assert.equal(draft.proof, null);
  assert.equal(draft.start, "2026-11-23");
  assert.equal(datesAssumed, false);
  assert.match(draft.note, /^I cannot attend class to day because I am sick/);
  assert.doesNotMatch(draft.note, /help me/);
});

test("a Monday leave lists the Monday classes and flags the cancelled one", () => {
  const m = classesMissed("2026-11-23", "2026-11-23");
  assert.deepEqual(m.map((x) => x.session.id), ["c1", "c2", "c3"]);
  assert.deepEqual(m.map((x) => x.cancelled), [false, true, false]);
});

test("a weekend or a day with no class lists nothing, and a week lists every weekday", () => {
  assert.equal(classesMissed("2026-11-28", "2026-11-29").length, 0);
  assert.equal(classesMissed("2026-11-23", "2026-11-27").length, 11);
  assert.equal(classesMissed("2026-11-27", "2026-11-23").length, 0);
});

test("a leave slip does not excuse a deadline or an exam, and says so", () => {
  const w = leaveWarnings("2026-11-24", "2026-11-25");
  assert.ok(w.some((x) => x.kind === "deadline" && /Quiz 3/.test(x.text)));
  assert.ok(leaveWarnings("2026-12-03", "2026-12-03").some((x) => x.kind === "exam" && /midterm/.test(x.text)));
  assert.equal(leaveWarnings("2026-11-28", "2026-11-29").length, 0);
});

test("a slip needs a reason, sensible dates and proof", () => {
  const ok = { reason: "sick" as const, start: "2026-11-23", end: "2026-11-23", note: "I am sick with a fever", proof };
  assert.deepEqual(checkLeave(ok, NOW), []);
  assert.equal(checkLeave({ ...ok, proof: null }, NOW)[0].field, "proof");
  assert.match(checkLeave({ ...ok, proof: null }, NOW)[0].message, /medical certificate/);
  assert.equal(checkLeave({ ...ok, note: " " }, NOW)[0].field, "note");
  assert.equal(checkLeave({ ...ok, end: "2026-11-20" }, NOW)[0].field, "dates");
  assert.equal(checkLeave({ ...ok, end: "2026-12-20" }, NOW)[0].field, "dates");
  assert.equal(checkLeave({ ...ok, start: "2026-10-01", end: "2026-10-01" }, NOW)[0].field, "dates");
  assert.equal(checkLeave({ ...ok, proof: { name: "mc.exe", size: 10 } }, NOW)[0].field, "proof");
  assert.equal(checkLeave({ ...ok, proof: { name: "mc.pdf", size: 6 * 1024 * 1024 } }, NOW)[0].field, "proof");
  assert.match(checkLeave({ ...ok, reason: "bereavement", proof: null }, NOW)[0].message, /supporting document/);
});

test("a saved slip remembers the classes it covers, never the cancelled one, and survives a reload only if valid", () => {
  const slip = slipFrom({ reason: "sick", start: "2026-11-23", end: "2026-11-23", note: "Fever", proof }, "LV-1001", "2026-11-23T13:20:00+08:00");
  assert.deepEqual(slip.missed.map((m) => m.classId), ["c1", "c3"]);
  assert.equal(nextSlipId([slip]), "LV-1002");
  assert.deepEqual(sanitizeSlips([slip, slip, { ...slip, id: "bad" }, { ...slip, id: "LV-1002", proof: null }, { ...slip, id: "LV-1003", start: "nope" }]), [slip]);
  assert.deepEqual(sanitizeSlips("x"), []);
});
