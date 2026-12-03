import assert from "node:assert/strict";
import test from "node:test";
import { assignmentFollowUps, FOLLOW_UP_AFTER_MS } from "../src/lib/sync/assignment-followup.ts";
import { campusDataFrom } from "../src/lib/sync/view.ts";
import { ALL, sync } from "./campus-helpers.ts";
import type { NotifStore } from "../src/lib/notifications.ts";

async function fixture() {
  const first = await sync([], null);
  const next = await sync(["new-moodle-assignment"], first.snapshot);
  const change = next.changes.find(c => c.itemId === "moodle:deadline:a7")!;
  const data = campusDataFrom(next.snapshot.items, next.snapshot.account, ALL);
  const firstSeen = Date.parse("2026-12-03T09:00:00Z");
  const observedAt = new Date(firstSeen + FOLLOW_UP_AFTER_MS).toISOString();
  const store: NotifStore = { [`chg:${change.id}`]: { at: new Date(firstSeen).toISOString(), read: true } };
  return { change, firstSeen, input: { changes: [change], assignments: data.assignments, submitted: [], studySessions: [], store, observedAt } };
}

test("follow-up is delayed until 24 hours after discovery and keeps a stable identity and timestamp", async () => {
  const { input, firstSeen, change } = await fixture();
  assert.deepEqual(assignmentFollowUps({ ...input, observedAt: new Date(firstSeen + FOLLOW_UP_AFTER_MS - 1).toISOString() }), []);
  assert.deepEqual(assignmentFollowUps({ ...input, store: {} }), []);
  const [notification] = assignmentFollowUps(input);
  assert.equal(notification.assignmentChangeId, change.id);
  assert.match(notification.text, /Lab 4: Flip-Flops Worksheet/);
  assert.match(notification.text, /Thu 26 Nov, 23:59 MYT/);
  const later = assignmentFollowUps({ ...input, changes: [change, change], observedAt: new Date(firstSeen + FOLLOW_UP_AFTER_MS * 2).toISOString(), store: { ...input.store, [notification.key]: { at: notification.at, read: true } } });
  assert.deepEqual(later, [notification]);
});

test("follow-up stops when the assignment is completed, removed, overdue or has a valid upcoming study session", async () => {
  const { input } = await fixture();
  assert.deepEqual(assignmentFollowUps({ ...input, submitted: ["a7"] }), []);
  assert.deepEqual(assignmentFollowUps({ ...input, assignments: input.assignments.filter(a => a.id !== "a7") }), []);
  assert.deepEqual(assignmentFollowUps({ ...input, assignments: input.assignments.map(a => a.id === "a7" ? { ...a, status: "submitted" } : a) }), []);
  assert.deepEqual(assignmentFollowUps({ ...input, academicNow: new Date("2026-11-27T00:00:00+08:00") }), []);
  assert.deepEqual(assignmentFollowUps({ ...input, studySessions: [{ id: "saved", taskId: "a7", title: "Lab", start: "2026-11-24T18:00:00+08:00", end: "2026-11-24T19:00:00+08:00" }] }), []);
  assert.equal(assignmentFollowUps({ ...input, studySessions: [{ id: "late", taskId: "a7", title: "Lab", start: "2026-11-27T18:00:00+08:00", end: "2026-11-27T19:00:00+08:00" }] }).length, 1);
});

test("explicit demo acceleration is limited to the observed fictional assignment and retains approval checks", async () => {
  const { input, firstSeen, change } = await fixture();
  const early = { ...input, observedAt: new Date(firstSeen + 1000).toISOString() };
  assert.deepEqual(assignmentFollowUps({ ...early, demoElapsedChangeId: "wrong" }), []);
  const demo = { ...early, demoElapsedChangeId: change.id };
  assert.match(assignmentFollowUps(demo)[0].text, /Demo: 24 hours simulated/);
  assert.deepEqual(assignmentFollowUps({ ...demo, store: {} }), []);
  assert.deepEqual(assignmentFollowUps({ ...demo, submitted: ["a7"] }), []);
  assert.deepEqual(assignmentFollowUps({ ...demo, studySessions: [{ id: "saved", taskId: "a7", title: "Lab", start: "2026-11-24T18:00:00+08:00", end: "2026-11-24T19:00:00+08:00" }] }), []);
});
