import assert from "node:assert/strict";
import test from "node:test";
import { connectSystems, getConnections } from "../src/lib/connectors/connections.ts";
import { ONBOARDING_KEY, STUDENT_NAME_KEY, WELCOME_BRIEFING_KEY, readWelcomeBriefing, writeWelcomeBriefing, cleanStudentName, clearOnboarding, readOnboarding, readStudentName, writeOnboarding, writeStudentName } from "../src/lib/onboarding.ts";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    data,
  };
}
const blocked = () => ({
  getItem: () => { throw new Error("blocked"); },
  setItem: () => { throw new Error("blocked"); },
  removeItem: () => { throw new Error("blocked"); },
});

test("starts as none, remembers done and skipped, and ignores unknown values", () => {
  const s = memoryStorage();
  assert.equal(readOnboarding(s), "none");
  assert.equal(writeOnboarding("skipped", s), true);
  assert.equal(readOnboarding(s), "skipped");
  assert.equal(writeOnboarding("done", s), true);
  assert.equal(readOnboarding(s), "done");
  assert.equal(readOnboarding(memoryStorage({ [ONBOARDING_KEY]: "maybe" })), "none");
  clearOnboarding(s);
});

test("clearing brings the first-run step back", () => {
  const s = memoryStorage();
  writeOnboarding("done", s);
  clearOnboarding(s);
  assert.equal(readOnboarding(s), "none");
  assert.equal(s.data.has(ONBOARDING_KEY), false);
});

test("blocked storage keeps the answer for this page session and says it was not saved", () => {
  assert.equal(writeOnboarding("skipped", blocked()), false);
  assert.equal(readOnboarding(blocked()), "skipped");
  clearOnboarding(blocked());
  assert.equal(readOnboarding(blocked()), "none");
});

test("connectSystems writes every chosen system once and keeps earlier tokens", () => {
  const s = memoryStorage();
  const first = connectSystems(["moodle", "ac"], "2026-11-27T09:00:00.000Z", s)!;
  assert.deepEqual(Object.keys(first).sort(), ["ac", "moodle"]);
  const again = connectSystems(["moodle", "finance", "mail"], "2026-11-27T09:05:00.000Z", s)!;
  assert.deepEqual(Object.keys(again).sort(), ["ac", "finance", "mail", "moodle"]);
  assert.equal(again.moodle?.token, first.moodle?.token);
  assert.equal(Object.keys(getConnections(s)).length, 4);
});

test("connectSystems reports failure instead of success when storage is blocked or nothing is chosen", () => {
  assert.equal(connectSystems(["moodle"], "2026-11-27T09:00:00.000Z", blocked()), null);
  assert.equal(connectSystems([], "2026-11-27T09:00:00.000Z", memoryStorage()), null);
  assert.equal(connectSystems(["moodle"], "2026-11-27T09:00:00.000Z", null), null);
});

test("the demo name is cleaned, saved, cleared by an empty name and by Reset demo", () => {
  assert.equal(cleanStudentName("  Sam\u0000  Lee\n "), "Sam Lee");
  assert.equal(cleanStudentName("<b>Sam</b>"), "b Sam /b");
  assert.equal(cleanStudentName("x".repeat(60)).length, 40);
  assert.equal(cleanStudentName(42), "");

  const s = memoryStorage();
  assert.equal(readStudentName(s), null);
  assert.equal(writeStudentName("  Sam Lee ", s), true);
  assert.equal(readStudentName(s), "Sam Lee");
  assert.equal(writeStudentName("", s), true);
  assert.equal(readStudentName(s), null);

  writeStudentName("Sam", s);
  writeOnboarding("done", s);
  clearOnboarding(s);
  assert.equal(s.data.has(STUDENT_NAME_KEY), false);
  assert.equal(readStudentName(s), null);
});

test("blocked storage keeps the name for this page session only", () => {
  assert.equal(writeStudentName("Sam", blocked()), false);
  assert.equal(readStudentName(blocked()), "Sam");
  clearOnboarding(blocked());
  assert.equal(readStudentName(blocked()), null);
});

test("welcome delivery is opt-in to the completed flow and cleared by Reset demo", () => {
  const s = memoryStorage({ [ONBOARDING_KEY]: "done" });
  assert.equal(readWelcomeBriefing(s), "none");
  writeWelcomeBriefing("pending", s);
  assert.equal(readWelcomeBriefing(s), "pending");
  writeWelcomeBriefing("delivered", s);
  assert.equal(readWelcomeBriefing(s), "delivered");
  clearOnboarding(s);
  assert.equal(s.data.has(WELCOME_BRIEFING_KEY), false);
  assert.equal(readWelcomeBriefing(s), "none");
});
