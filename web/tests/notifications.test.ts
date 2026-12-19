import assert from "node:assert/strict";
import test from "node:test";
import { buildNotifications, parseStore, relTime, type NotifInput } from "../src/lib/notifications.ts";

const base: NotifInput = {
  changes: [], acknowledged: [], tickets: [], askaUpdates: {}, replacements: [], answers: {}, applications: [], decisions: {}, store: {},
  now: "2026-12-23T10:00:00.000Z", replacementText: (r) => `replacement ${r.id}`,
};
const ticket = { id: "DEMO-AS-0001", title: "Air-conditioner: not cooling", submittedAt: "2026-12-23T09:00:00+08:00" } as never;
const rpl = (over: object) => ({ id: "DEMO-RPL-0001", stamp: "s1", status: "asking", updatedAt: "2026-12-23T09:30:00.000Z", ...over }) as never;

test("a technician visit becomes a notification with its time and keeps its first-seen time", () => {
  const input = { ...base, tickets: [ticket], askaUpdates: { "DEMO-AS-0001": { status: "Technician scheduled" as const, visit: { start: "2026-12-24T14:00:00+08:00", end: "2026-12-24T16:00:00+08:00" } } } };
  const [n] = buildNotifications(input);
  assert.equal(n.icon, "technician");
  assert.match(n.text, /Technician scheduled: Thu 24 Dec, 14:00 to 16:00/);
  assert.equal(n.action, false);
  const seen = buildNotifications({ ...input, store: { [n.key]: { at: "2026-12-23T08:00:00.000Z" } } })[0];
  assert.equal(seen.at, "2026-12-23T08:00:00.000Z");
});

test("a replacement poll needs action until the student answers it", () => {
  assert.equal(buildNotifications({ ...base, replacements: [rpl({})] })[0].action, true);
  const answered = { "DEMO-RPL-0001": { stamp: "s1", works: {}, at: "x" } };
  assert.equal(buildNotifications({ ...base, replacements: [rpl({})], answers: answered })[0].action, false);
  assert.equal(buildNotifications({ ...base, replacements: [rpl({ stamp: "s2" })], answers: answered })[0].action, true);
});

test("a submitted ticket with no help desk answer is not a notification, and the list is newest first", () => {
  assert.equal(buildNotifications({ ...base, tickets: [ticket], askaUpdates: { "DEMO-AS-0001": { status: "Submitted" as const } } }).length, 0);
  const list = buildNotifications({ ...base, replacements: [rpl({ id: "DEMO-RPL-0001", updatedAt: "2026-12-23T08:00:00.000Z" }), rpl({ id: "DEMO-RPL-0002", updatedAt: "2026-12-23T09:00:00.000Z" })] });
  assert.deepEqual(list.map((n) => n.key.split(":")[1]), ["DEMO-RPL-0002", "DEMO-RPL-0001"]);
});

test("relative times read like the macOS notification list", () => {
  const now = new Date(2026, 11, 2, 10, 20);
  assert.equal(relTime(new Date(2026, 11, 2, 10, 20, 10).toISOString(), now), "Just now");
  assert.equal(relTime(new Date(2026, 11, 2, 9, 30).toISOString(), now), "50m ago");
  assert.equal(relTime(new Date(2026, 11, 2, 0, 27).toISOString(), now), "00:27");
  assert.equal(relTime(new Date(2026, 11, 1, 20, 23).toISOString(), now), "Yesterday, 20:23");
  assert.equal(relTime(new Date(2026, 10, 21, 9, 5).toISOString(), now), "21 Nov, 09:05");
});

test("a damaged store is ignored", () => {
  assert.deepEqual(parseStore("not json"), {});
  assert.deepEqual(parseStore("[]"), {});
  assert.deepEqual(parseStore('{"a":{"at":"x","read":true},"b":5}'), { a: { at: "x", read: true } });
});
