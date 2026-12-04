import assert from "node:assert/strict";
import test from "node:test";
import { AUTO_SYNC_INTERVAL, startAutoSync } from "../src/lib/sync/auto-sync.ts";
import { sync } from "./campus-helpers.ts";
import { mergePending } from "../src/lib/sync/diff.ts";

function harness(run: () => void) {
  let now = 0, allowed = true, last = 0;
  let tick = () => {}, resume = () => {};
  const stop = startAutoSync(run, {
    now: () => now, lastSyncAt: () => last, canSync: () => allowed,
    every: (fn) => { tick = fn; return () => { tick = () => {}; }; },
    onResume: (fn) => { resume = fn; return () => { resume = () => {}; }; },
  });
  return { advance: (ms: number) => { now += ms; tick(); }, resume: () => resume(),
    allowed: (value: boolean) => { allowed = value; }, markSynced: () => { last = now; }, stop };
}

test("polls only after three minutes and suppresses a second simultaneous trigger", () => {
  let calls = 0;
  const h = harness(() => { calls++; });
  h.advance(AUTO_SYNC_INTERVAL - 1);
  assert.equal(calls, 0);
  h.advance(1);
  h.resume();
  assert.equal(calls, 1);
  h.advance(AUTO_SYNC_INTERVAL);
  assert.equal(calls, 2);
  h.stop();
  h.advance(AUTO_SYNC_INTERVAL);
  h.resume();
  assert.equal(calls, 2);
});

test("resumes a stale read when available again but not after a recent manual read", () => {
  let calls = 0;
  const h = harness(() => { calls++; });
  h.allowed(false);
  h.advance(AUTO_SYNC_INTERVAL * 2);
  assert.equal(calls, 0);
  h.allowed(true);
  h.resume();
  assert.equal(calls, 1);
  h.advance(AUTO_SYNC_INTERVAL - 1000);
  h.markSynced();
  h.advance(1000);
  h.resume();
  assert.equal(calls, 1);
  h.advance(AUTO_SYNC_INTERVAL);
  assert.equal(calls, 2);
  h.stop();
});

test("a scheduled read discovers a new mock Moodle assignment once without manual review", async () => {
  let snapshot = (await sync([], null)).snapshot;
  let pending: Awaited<ReturnType<typeof sync>>["changes"] = [];
  let job = Promise.resolve();
  const h = harness(() => {
    job = (async () => {
      const out = await sync(["new-moodle-assignment"], snapshot);
      snapshot = out.snapshot;
      pending = mergePending(pending, out.changes);
    })();
  });
  h.advance(AUTO_SYNC_INTERVAL);
  await job;
  assert.equal(pending.filter(c => c.itemId === "moodle:deadline:a7" && c.type === "added").length, 1);
  h.advance(AUTO_SYNC_INTERVAL);
  await job;
  assert.equal(pending.filter(c => c.itemId === "moodle:deadline:a7").length, 1);
  h.stop();
});
