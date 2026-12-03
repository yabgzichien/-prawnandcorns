import assert from "node:assert/strict";
import test from "node:test";
import { studyOpportunity } from "../src/lib/sync/study-opportunity.ts";
import { campusDataFrom } from "../src/lib/sync/view.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { sync, ALL } from "./campus-helpers.ts";

async function fixture() {
  const base = await sync([], null);
  const next = await sync(["cancel-lecture-makeup"], base.snapshot);
  const change = next.changes.find(c => c.itemId === "ac:class:c10")!;
  const data = campusDataFrom(next.snapshot.items, next.snapshot.account, ALL);
  return { change, input: { thisWeek: data.classes, assignments: data.assignments, studySessions: [], personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } };
}

test("cancellation suggests only inside freed time and respects deadline buffer", async () => {
  const { change, input } = await fixture();
  const result = studyOpportunity(change, input)!;
  assert.ok(result);
  assert.equal(result.courseCode, "ENG1101");
  assert.equal(result.session.taskId, "a5");
  assert.ok(Date.parse(result.session.start) >= Date.parse("2026-11-27T09:00:00+08:00"));
  assert.ok(Date.parse(result.session.end) <= Date.parse("2026-11-27T11:00:00+08:00"));
  assert.equal(studyOpportunity(change, { ...input, studySessions: [result.session] }), null);
  assert.equal(studyOpportunity(change, input, new Date("2026-11-27T11:00:00+08:00")), null);
  assert.equal(studyOpportunity(change, { ...input, thisWeek: input.thisWeek.map(c => c.id === "c10" ? { ...c, status: "normal" } : c) }), null);
});

test("protected time, other commitments, and completed work prevent unwanted suggestions", async () => {
  const { change, input } = await fixture();
  const blocked = { id: "busy", title: "Personal commitment", start: "2026-11-27T09:00:00+08:00", end: "2026-11-27T11:00:00+08:00" };
  assert.equal(studyOpportunity(change, { ...input, personalEvents: [blocked] }), null);
  assert.equal(studyOpportunity(change, { ...input, preferences: { ...DEFAULT_PREFERENCES, protectedBlocks: [{ id: "rest", label: "Rest", days: [4], start: "09:00", end: "11:00" }] } }), null);
  assert.equal(studyOpportunity(change, { ...input, submitted: input.assignments.map(a => a.id) }), null);
});
