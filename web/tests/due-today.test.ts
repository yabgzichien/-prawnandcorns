import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { isDueTodayQuery, todayDeadlines } from "../src/lib/calendar/due-today.ts";

test("only direct due-today questions use the focused reply", () => {
  for (const query of ["What is due today?", "Hi! What's due today?", "今天有什么要交？", "今日有哪些作業要交？"]) assert.equal(isDueTodayQuery(query), true, query);
  for (const query of ["What is due this week?", "今天有什么活动？", "What is due today and tomorrow?", "Is lab 6 due today?"]) assert.equal(isDueTodayQuery(query), false, query);
});

test("Moodle demo date, deadline and status use Malaysia time", () => {
  const [lab, ...other] = todayDeadlines(ASSIGNMENTS, []);
  assert.equal(lab.title, "Lab 6: Loops & Arrays");
  assert.equal(lab.time, "23:59");
  assert.equal(lab.passed, false);
  assert.deepEqual(other, []);
  assert.equal(todayDeadlines(ASSIGNMENTS, ["a1"])[0].markedHere, true);
  assert.equal(todayDeadlines(ASSIGNMENTS, [], new Date("2026-11-23T15:59:30Z"))[0].passed, true);
  assert.equal(todayDeadlines(ASSIGNMENTS, [], new Date("2026-11-23T16:00:00Z")).some(a => a.id === "a1"), false);
  assert.deepEqual(todayDeadlines([{ ...ASSIGNMENTS[1], status: "submitted" }], []), []);
});

test("unmarked submissions lead; exact Moodle deadline, then grade weight break ties", () => {
  const a = ASSIGNMENTS[1];
  const items = [a, { ...a, id: "earliest", due: "2026-11-23T16:30:00+08:00" }, { ...a, id: "weighted", weight: 10 }];
  assert.deepEqual(todayDeadlines(items, []).map(a => a.id), ["earliest", "weighted", "a1"]);
  assert.deepEqual(todayDeadlines(items, ["earliest"]).map(a => a.id), ["weighted", "a1", "earliest"]);
});
