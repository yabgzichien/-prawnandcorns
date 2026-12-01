import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { clubClashes } from "../src/lib/club-clash.ts";
import type { ClassSession } from "../src/lib/data/academics.ts";
import type { Club } from "../src/lib/data/life.ts";

const club = (id: string, meets: string): Club => ({ id, name: id, category: "Tech", blurb: "", meets, members: 10, recruiting: true, tags: [] });
const cls = (over: Partial<ClassSession>): ClassSession => ({ id: "c1", courseId: "cst1101", day: 2, start: "18:30", end: "20:30", kind: "Lecture", room: "A1-101", status: "normal", ...over });

test("a club meeting that overlaps a class is reported as a clash", () => {
  const out = clubClashes([club("robo", "Wed 19:00")], [cls({})]);
  assert.equal(out.length, 1);
  assert.equal(out[0].club.id, "robo");
  assert.equal(out[0].session.id, "c1");
});

test("a club that meets on another day, outside class hours, or only after a class ends is not a clash", () => {
  assert.equal(clubClashes([club("a", "Tue 19:00")], [cls({})]).length, 0);
  assert.equal(clubClashes([club("b", "Wed 21:00")], [cls({})]).length, 0);
  assert.equal(clubClashes([club("c", "Wed 20:30")], [cls({})]).length, 0);
});

test("a meeting that starts just before a class begins overlaps it, because meetings are assumed to last an hour", () => {
  assert.equal(clubClashes([club("d", "Wed 18:00")], [cls({})]).length, 1);
  assert.equal(clubClashes([club("e", "Wed 17:30")], [cls({})]).length, 0);
});

test("a cancelled class is not a clash, and an unreadable meeting time is skipped", () => {
  assert.equal(clubClashes([club("f", "Wed 19:00")], [cls({ status: "cancelled" })]).length, 0);
  assert.equal(clubClashes([club("g", "Sometimes after lunch")], [cls({})]).length, 0);
});

// The offline agent runs in the browser and cannot be imported here, so this guards its source text:
// no scripted step may claim a check it did not run.
const agentSource = readFileSync(new URL("../src/lib/agent.ts", import.meta.url), "utf8");

test("the offline agent has no check step that returns a fixed success message", () => {
  assert.doesNotMatch(agentSource, /Validated using application logic/);
  const checkSteps = agentSource.split("\n").filter((line) => /\btool(?:<[^>]*>)?\(\s*"[^"]*check[^"]*"/.test(line));
  assert.ok(checkSteps.length >= 3, "expected the check steps to be found");
  for (const line of checkSteps) {
    assert.doesNotMatch(line, /output:\s*"[^"]*"/, `a check step returns a fixed string: ${line.trim().slice(0, 120)}`);
    assert.doesNotMatch(line, /value:\s*true\b/, `a check step returns a fixed true: ${line.trim().slice(0, 120)}`);
  }
});

test("the offline study route validates its proposal with the real validator", () => {
  assert.match(agentSource, /schedule\.check_conflicts[\s\S]{0,400}validateStudySessions\(/);
});
