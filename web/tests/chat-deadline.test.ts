import assert from "node:assert/strict";
import test from "node:test";
import { chatDeadlineNudge } from "../src/lib/calendar/chat-deadline.ts";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

test("the blank chat picks a single open deadline in Malaysia's demo day", () => {
  const hint = chatDeadlineNudge(ASSIGNMENTS, [], [], true, DEMO_NOW);
  assert.equal(hint?.id, "a1");
  assert.equal(hint?.time, "23:59");
  assert.equal(chatDeadlineNudge(ASSIGNMENTS, ["a1"], [], true, DEMO_NOW), null);
  assert.equal(chatDeadlineNudge(ASSIGNMENTS, [], [], false, DEMO_NOW), null);
  assert.equal(chatDeadlineNudge(ASSIGNMENTS, [], [], true, new Date("2026-11-23T23:59:00+08:00")), null);
});

test("dismissal does not rotate in another task or hide a changed deadline", () => {
  const first = ASSIGNMENTS.find(a => a.id === "a1")!;
  const later = { ...first, id: "later", due: "2026-11-23T23:59:59+08:00" };
  const hint = chatDeadlineNudge([first, later], [], [], true, DEMO_NOW)!;
  assert.equal(chatDeadlineNudge([first, later], [], [hint.key], true, DEMO_NOW), null);
  const edited = { ...first, due: "2026-11-23T18:00:00+08:00" };
  assert.equal(chatDeadlineNudge([edited, later], [], [hint.key], true, DEMO_NOW)?.time, "18:00");
});
