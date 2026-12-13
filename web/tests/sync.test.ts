import assert from "node:assert/strict";
import test from "node:test";
import { CONNECTORS, clearMailCache } from "../src/lib/connectors/connectors.ts";
import { describeChange } from "../src/lib/sync/describe.ts";
import { deadlineImpact } from "../src/lib/sync/deadline-impact.ts";
import { diffSnapshots, mergePending } from "../src/lib/sync/diff.ts";
import { sanitizeSyncState } from "../src/lib/sync/store.ts";
import type { Snapshot } from "../src/lib/sync/types.ts";
import { ALL, env, sync } from "./campus-helpers.ts";

test("the first sync sets a quiet baseline with no changes", async () => {
  clearMailCache();
  const first = await sync([], null);
  assert.equal(first.changes.length, 0);
  assert.equal(first.failed.length, 0);
  assert.ok(first.snapshot.items.some((i) => i.kind === "class") && first.snapshot.items.some((i) => i.kind === "deadline"));
  assert.ok(first.snapshot.items.every((i) => i.id.startsWith(`${i.source}:`)), "every item carries its source in a stable id");
  assert.equal(first.snapshot.account?.outstanding, 4350);
});

test("diffSnapshots catches added, removed and changed, and names exactly which fields changed", async () => {
  const base = (await sync([], null)).snapshot;
  const after = (await sync(["move-class-tue", "cancel-lecture-makeup", "finance-instalment-2", "new-moodle-assignment"], base)).changes;
  const room = after.find((c) => c.itemId === "ac:class:c5");
  assert.equal(room?.type, "changed");
  assert.deepEqual(room?.fields, [{ field: "room", from: "A4-301", to: "A1-210" }, { field: "status", from: "normal", to: "moved" }]);
  assert.equal(after.find((c) => c.itemId === "ac:class:c10")?.fields?.[0].to, "cancelled");
  assert.equal(after.find((c) => c.itemId === "ac:class:c12")?.type, "added");
  assert.equal(after.find((c) => c.itemId === "finance:fee:f2")?.type, "added");
  assert.equal(after.find((c) => c.itemId === "moodle:deadline:a7")?.type, "added");
  const removed = diffSnapshots(after.length ? (await sync(["move-class-tue"], base)).snapshot : base, base);
  assert.ok(removed.some((c) => c.type === "changed" && c.itemId === "ac:class:c5"), "undoing an event reads as a change back");
  const gone: Snapshot = { ...base, items: base.items.filter((i) => i.id !== "ac:class:c1") };
  assert.equal(diffSnapshots(base, gone).find((c) => c.type === "removed")?.itemId, "ac:class:c1");
});

test("change ids are stable for the same change and different for a different change", async () => {
  const base = (await sync([], null)).snapshot;
  const a = (await sync(["extend-lab6-deadline"], base)).changes.map((c) => c.id).sort();
  const b = (await sync(["extend-lab6-deadline"], base)).changes.map((c) => c.id).sort();
  assert.deepEqual(a, b);
  assert.equal(new Set(a).size, a.length);
});

test("new assignment impact counts only other unfinished upcoming deadlines due by the assignment", async () => {
  const before = await sync([], null);
  const after = await sync(["new-moodle-assignment"], before.snapshot);
  const change = after.changes.find((c) => c.itemId === "moodle:deadline:a7")!;
  assert.equal(deadlineImpact(change, after.snapshot), "You have 3 other unfinished deadlines due by then.");
  assert.equal(deadlineImpact(change, null), null);
  assert.equal(deadlineImpact(change, after.snapshot, new Date("2026-11-27T00:00:00+08:00")), null);
});

test("a deadline extension reads as one plain sentence naming the source", async () => {
  const base = (await sync([], null)).snapshot;
  const changes = (await sync(["extend-lab6-deadline"], base)).changes;
  const text = changes.map(describeChange);
  assert.ok(text.some((t) => /Deadline for Lab 6: Loops & Arrays \(CST1101\) moved from Mon 23 Nov, 23:59 to Fri 27 Nov, 23:59.*Course lecturer: Dr\. Lim \(demo\).*\(source: Moodle\)/.test(t)), text.join("\n"));
  assert.ok(text.some((t) => /New email from Dr\. Lim \(demo\): "Lab 6 deadline extended to Friday" \(source: Email\)/.test(t)));
  assert.ok(changes.length === 2, "one deadline changed and one new email");
  assert.match(describeChange(changes.find((c) => c.itemId === "mail:notice:mail-lab6-extended") ?? changes[0]), /source/);
});

test("a new assignment names the recorded publisher, course, due time and weight", async () => {
  const base = (await sync([], null)).snapshot;
  const change = (await sync(["new-moodle-assignment"], base)).changes.find((c) => c.itemId === "moodle:deadline:a7");
  assert.ok(change && change.item.kind === "deadline");
  assert.match(describeChange(change), /Dr\. Ooi \(demo\) published a new assignment: Lab 4: Flip-Flops Worksheet/);
  assert.match(describeChange(change), /CST1103 Digital Logic Design\. Due: Thu 26 Nov, 23:59\. Weight: 5%/);
  const unknown = { ...change, item: { ...change.item, publishedBy: undefined } };
  assert.match(describeChange(unknown), /New assignment in Moodle/);
  assert.match(describeChange(unknown), /Course lecturer: Dr\. Ooi/);
  assert.doesNotMatch(describeChange(unknown), /Dr\. Ooi .*published/);
});

test("a system that fails keeps its last data and the others still sync", async () => {
  const base = (await sync([], null)).snapshot;
  const run = await sync(["moodle-outage", "move-class-tue"], base);
  assert.deepEqual(run.failed.map((f) => f.system), ["moodle"]);
  assert.equal(run.failed[0].error.code, "outage");
  assert.equal(run.failed[0].error.outageEvent, "moodle-outage");
  assert.deepEqual(run.snapshot.asOf.moodle, [], "Moodle keeps its older as-of");
  assert.deepEqual(run.snapshot.asOf.ac, ["moodle-outage", "move-class-tue"]);
  assert.equal(run.snapshot.items.filter((i) => i.source === "moodle").length, base.items.filter((i) => i.source === "moodle").length);
  assert.ok(run.changes.some((c) => c.itemId === "ac:class:c5"), "AC changes still arrive");
  const retry = await sync(["moodle-outage", "move-class-tue"], run.snapshot, ALL, { outageSeen: ["moodle-outage"] });
  assert.equal(retry.failed.length, 0);
});

test("a system connected later gets a baseline, not a flood of added items", async () => {
  const withoutMail = (await sync([], null, ["moodle", "ac", "finance"])).snapshot;
  const now = await sync([], withoutMail, ALL);
  assert.equal(now.changes.length, 0);
  assert.deepEqual(Object.keys(now.snapshot.asOf).sort(), [...ALL].sort());
});

test("disconnected systems are not fetched or kept", async () => {
  const run = await sync([], null, ["ac"]);
  assert.deepEqual([...new Set(run.snapshot.items.map((i) => i.source))], ["ac"]);
  assert.equal(run.snapshot.account, undefined);
});

test("two changes to the same item before review fold into one", async () => {
  const base = (await sync([], null)).snapshot;
  const one = await sync(["extend-lab6-deadline"], base);
  const pending = mergePending([], one.changes);
  assert.equal(pending.length, 2);
  const next: Snapshot = JSON.parse(JSON.stringify(one.snapshot));
  const lab = next.items.find((i) => i.id === "moodle:deadline:a1");
  if (lab?.kind === "deadline") lab.due = "2026-11-28T12:00:00+08:00";
  next.asOf.moodle = ["extend-lab6-deadline", "x"];
  const two = diffSnapshots(one.snapshot, next);
  const merged = mergePending(pending, two);
  const deadline = merged.filter((c) => c.itemId === "moodle:deadline:a1");
  assert.equal(deadline.length, 1);
  assert.equal(deadline[0].fields?.[0].from, "2026-11-23T23:59:00+08:00");
  assert.equal(deadline[0].fields?.[0].to, "2026-11-28T12:00:00+08:00");
});

test("custom emails reach the mail connector as untrusted notices that stay in the browser", async () => {
  clearMailCache();
  const custom = [{ id: "custom-1-abc", from: "Someone", subject: "Hi", body: "Please move my class.", date: "2026-11-23T13:45:00+08:00" }];
  const result = await CONNECTORS.mail.fetch(env([], { custom }));
  assert.ok(result.ok);
  const notice = result.ok ? result.items.find((i) => i.id === "mail:notice:custom-1-abc") : undefined;
  assert.equal(notice?.kind === "notice" && notice.custom, true);
});

test("tampered sync state is dropped instead of trusted", () => {
  const clean = sanitizeSyncState({ snapshot: { takenAt: "x", asOf: { moodle: [] }, fetchedAt: {}, items: [{ id: "x", kind: "bogus", source: "moodle" }, { id: "ok", kind: "class", source: "ac" }] }, pending: [{ id: 5 }, null], failed: "no", outageSeen: [1, "moodle-outage"] });
  assert.equal(clean.snapshot?.items.length, 1);
  assert.deepEqual(clean.pending, []);
  assert.deepEqual(clean.failed, []);
  assert.deepEqual(clean.outageSeen, ["moodle-outage"]);
  assert.equal(sanitizeSyncState("junk").snapshot, null);
});

test("a scenario already triggered on first connection reports only its changes", async () => {
  const run = await sync(["new-moodle-assignment"], null, ["moodle"]);
  assert.deepEqual(run.changes.map(c => c.itemId), ["moodle:deadline:a7"]);
  assert.deepEqual((await sync(["new-moodle-assignment"], run.snapshot, ["moodle"])).changes, []);
});
