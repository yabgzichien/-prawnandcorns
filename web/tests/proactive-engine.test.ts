import assert from "node:assert/strict";
import test from "node:test";
import { proactiveActions, parseDismissed, dismissAction } from "../src/lib/sync/proactive-engine.ts";
import { campusDataFrom } from "../src/lib/sync/view.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { sync, ALL } from "./campus-helpers.ts";
import type { Notification } from "../src/lib/notifications.ts";

async function fixture() {
  const base = await sync([], null);
  const next = await sync(["shorten-problem-set-deadline", "cancel-lecture-makeup", "new-moodle-assignment"], base.snapshot);
  const data = campusDataFrom(next.snapshot.items, next.snapshot.account, ALL);
  const ctx = { live: ALL, failed: [], plan: { thisWeek: data.classes, assignments: data.assignments, studySessions: [{ id: "saved-math", taskId: "a3", title: "Problem Set 5", start: "2026-11-25T13:00:00+08:00", end: "2026-11-25T14:00:00+08:00" }], personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } };
  const added = next.changes.find(c => c.itemId === "moodle:deadline:a7")!;
  const follow: Notification = { key: `followup:assignment:${added.id}`, assignmentChangeId: added.id, icon: "deadline", source: "Compass follow-up", text: "Review your study time", href: "/assignments", at: "2026-12-03T09:00:00Z", action: true, review: false };
  return { changes: next.changes, ctx, follow };
}

test("repair outranks follow-up and opportunity; a follow-up replaces the redundant initial suggestion", async () => {
  const { changes, ctx, follow } = await fixture();
  const original = proactiveActions(changes, [], ctx);
  assert.deepEqual(original.map(a => a.kind), ["repair", "assignment", "opportunity"]);
  const queue = proactiveActions([...changes, ...changes], [follow, follow], ctx);
  assert.deepEqual(queue.map(a => a.kind), ["repair", "followup", "opportunity"]);
  assert.equal(queue.length, new Set(queue.map(a => a.key)).size);
  const dismissed = dismissAction([], queue[0].key);
  assert.equal(proactiveActions(changes, [follow], ctx, dismissed)[0].kind, "followup");
  assert.deepEqual(proactiveActions(changes, [follow], { ...ctx, live: [] }), []);
  assert.deepEqual(proactiveActions(changes, [follow], { ...ctx, failed: ["moodle"] }), []);
});

test("dismissal history survives serialization, rejects malformed keys and is bounded", () => {
  assert.deepEqual(parseDismissed("not json"), []);
  assert.deepEqual(parseDismissed('["assignment:a","assignment:a",null,"bad","opportunity:b"]'), ["assignment:a", "opportunity:b"]);
  let keys: string[] = [];
  for (let i = 0; i < 220; i++) keys = dismissAction(keys, `repair:${i}`);
  assert.equal(keys.length, 200);
  assert.equal(keys[0], "repair:20");
  assert.deepEqual(parseDismissed(JSON.stringify(keys)), keys);
});
