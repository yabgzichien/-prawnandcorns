import assert from "node:assert/strict";
import test from "node:test";
import { suggestAssignmentSession } from "../src/lib/sync/assignment-plan.ts";
import { campusDataFrom } from "../src/lib/sync/view.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { sync, ALL } from "./campus-helpers.ts";

async function fixture() {
  const first = await sync([], null);
  const next = await sync(["new-moodle-assignment"], first.snapshot);
  const change = next.changes.find(c => c.itemId === "moodle:deadline:a7")!;
  const data = campusDataFrom(next.snapshot.items, next.snapshot.account, ALL);
  return { change, input: { thisWeek: data.classes, assignments: data.assignments, studySessions: [], personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } };
}

test("a new assignment gets one valid starter session linked to the actual assignment", async () => {
  const { change, input } = await fixture();
  const s = suggestAssignmentSession(change, input)!;
  assert.ok(s);
  assert.equal(s.taskId, "a7");
  assert.equal(Date.parse(s.end) - Date.parse(s.start), 60 * 60_000);
  assert.ok(Date.parse(s.start) >= DEMO_NOW.getTime());
  assert.ok(Date.parse(s.end) <= Date.parse(input.assignments.find(a => a.id === "a7")!.due) - 3 * 3600_000);
  assert.equal(suggestAssignmentSession(change, { ...input, studySessions: [s] }), null);
  assert.equal(suggestAssignmentSession(change, { ...input, submitted: ["a7"] }), null);
  assert.equal(suggestAssignmentSession(change, { ...input, assignments: input.assignments.filter(a => a.id !== "a7") }), null);
});

test("existing appointments and protected time affect the proposal, and no free time means no suggestion", async () => {
  const { change, input } = await fixture();
  const first = suggestAssignmentSession(change, input)!;
  const moved = suggestAssignmentSession(change, { ...input, personalEvents: [{ id: "busy", title: "Meeting", start: first.start, end: first.end }] })!;
  assert.ok(moved);
  assert.ok(Date.parse(moved.end) <= Date.parse(first.start) || Date.parse(moved.start) >= Date.parse(first.end));
  assert.equal(suggestAssignmentSession(change, { ...input, preferences: { ...DEFAULT_PREFERENCES, protectedBlocks: [{ id: "busy", label: "Unavailable", days: [0,1,2,3,4,5,6], start: "09:00", end: "21:00" }] } }), null);
});
