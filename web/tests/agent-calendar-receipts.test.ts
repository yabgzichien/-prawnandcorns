import assert from "node:assert/strict";
import { test } from "node:test";
import { commitCalendarEntry, readCalendarReceipts, MAX_CALENDAR_RECEIPTS } from "../src/lib/agent-harness/calendar-receipts.ts";
import { eventFromDraft, type EntryDraft } from "../src/lib/plans/entries.ts";
import type { PersonalEvent } from "../src/lib/updates/types.ts";

const key = "xmum-compass:v1";
const draft: EntryDraft = { kind: "event", title: " Group meeting ", date: "2026-12-10", start: "14:00", end: "15:00", place: " A3-601 " };
const action = "DEMO-0000:conv-1:17:0";
const initial = { personalEvents: [] as PersonalEvent[], calendarReceipts: [], preferences: { demo: true } };
function fixture() {
  let raw = JSON.stringify(initial);
  let writes = 0;
  const storage = { getItem: () => raw, setItem: (_key: string, value: string) => { writes++; raw = value; } };
  const commit = (d = draft, id = action, expected = initial) => commitCalendarEntry(() => storage, key, expected, expected, id, d, () => 123);
  return { storage, commit, writes: () => writes, snapshot: () => JSON.parse(raw), seed: (value: unknown) => { raw = JSON.stringify(value); } };
}

test("Add creates one canonical event and approval receipt in the same snapshot", () => {
  const f = fixture();
  const result = f.commit();
  assert.ok(result.ok);
  assert.equal(result.reused, false);
  assert.equal(f.writes(), 1);
  const saved = f.snapshot();
  assert.deepEqual(saved.personalEvents, [eventFromDraft(draft, "pe-agent-" + action)]);
  assert.deepEqual(saved.calendarReceipts, [result.receipt]);
  assert.deepEqual(saved.preferences, initial.preferences);
});

test("double click and reload reuse the original independently verified receipt", () => {
  const f = fixture();
  const first = f.commit();
  const second = f.commit();
  assert.ok(first.ok && second.ok);
  assert.equal(second.reused, true);
  assert.deepEqual(first.receipt, second.receipt);
  assert.equal(f.writes(), 1);
});

test("a changed draft cannot reuse the original approved action", () => {
  const f = fixture();
  assert.ok(f.commit().ok);
  assert.equal(f.commit({ ...draft, title: "Different meeting" }).ok, false);
  assert.equal(f.writes(), 1);
});

test("another card can intentionally create the same calendar event", () => {
  const f = fixture();
  assert.ok(f.commit().ok);
  assert.ok(f.commit(draft, "DEMO-0000:conv-2:17:0", f.snapshot()).ok);
  assert.equal(f.snapshot().personalEvents.length, 2);
});

test("deletion or Undo leaves a receipt and prevents old-card replay", () => {
  const f = fixture();
  assert.ok(f.commit().ok);
  f.seed({ ...f.snapshot(), personalEvents: [] });
  assert.equal(f.commit().ok, false);
  assert.equal(f.writes(), 1);
  assert.equal(f.snapshot().personalEvents.length, 0);
});

test("an edited calendar event cannot be overwritten by retrying a historic action", () => {
  const f = fixture();
  assert.ok(f.commit().ok);
  const saved = f.snapshot();
  saved.personalEvents[0].title = "Edited in calendar";
  f.seed(saved);
  assert.equal(f.commit().ok, false);
  assert.equal(f.snapshot().personalEvents[0].title, "Edited in calendar");
});

test("storage failure before commit reports failure without a false receipt", () => {
  const f = fixture();
  f.storage.setItem = () => { throw new Error("quota"); };
  assert.equal(f.commit().ok, false);
  assert.deepEqual(f.snapshot().calendarReceipts, []);
});

test("a storage adapter returning success without saving is not verification", () => {
  const f = fixture();
  f.storage.setItem = () => {};
  assert.equal(f.commit().ok, false);
  assert.deepEqual(f.snapshot().personalEvents, []);
});

test("a throw after commit recovers only from independently matching readback", () => {
  const f = fixture();
  const write = f.storage.setItem;
  f.storage.setItem = (k, v) => { write(k, v); throw new Error("interrupted"); };
  assert.ok(f.commit().ok);
  assert.equal(f.snapshot().personalEvents.length, 1);
});

test("unavailable readback never claims success and later readback avoids another write", () => {
  const f = fixture();
  const read = f.storage.getItem;
  let reads = 0;
  f.storage.getItem = () => { if (++reads === 2) throw new Error("unavailable"); return read(); };
  assert.equal(f.commit().ok, false);
  const recovered = f.commit();
  assert.ok(recovered.ok);
  assert.equal(recovered.reused, true);
  assert.equal(f.writes(), 1);
});

test("stale calendar state is rejected before write", () => {
  const f = fixture();
  f.seed({ ...initial, personalEvents: [eventFromDraft(draft, "pe-other")] });
  assert.equal(f.commit().ok, false);
  assert.equal(f.writes(), 0);
});

test("malformed receipt ledger is not silently reset", () => {
  const f = fixture();
  f.seed({ ...initial, calendarReceipts: [{ version: 1 }] });
  assert.equal(f.commit().ok, false);
  assert.equal(f.writes(), 0);
  assert.equal(readCalendarReceipts(null), null);
  assert.deepEqual(readCalendarReceipts(undefined), []);
});

test("rejects edit IDs, other entry kinds, invalid date or time, and invalid action identifiers", () => {
  const f = fixture();
  for (const bad of [{ ...draft, id: "pe-existing" }, { ...draft, kind: "todo" as const }, { ...draft, date: "2026-02-30" }, { ...draft, end: "13:00" }]) {
    assert.equal(f.commit(bad).ok, false);
  }
  assert.equal(f.commit(draft, "x".repeat(121)).ok, false);
  assert.equal(f.writes(), 0);
});

test("receipt capacity never evicts older action identities", () => {
  const f = fixture();
  const receipts = Array.from({ length: MAX_CALENDAR_RECEIPTS }, (_, i) => ({
    version: 1, actionId: "old-" + i, approvedAt: 123, entry: eventFromDraft(draft, "pe-agent-old-" + i),
  }));
  const snapshot = { ...initial, calendarReceipts: receipts };
  f.seed(snapshot);
  assert.equal(commitCalendarEntry(() => f.storage, key, { ...snapshot, calendarReceipts: readCalendarReceipts(receipts) }, snapshot, action, draft).ok, false);
  assert.equal(f.writes(), 0);
  assert.equal(f.snapshot().calendarReceipts.length, MAX_CALENDAR_RECEIPTS);
});
