import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { goalFromReading, parseGoalRequest, readingFromGoalArgs } from "../src/lib/goals/request.ts";
import { parsePlanRequest } from "../src/lib/plans/parse.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

const read = (t: string) => parseGoalRequest(t, DEMO_NOW, ASSIGNMENTS);

test("the feedback sentence is a goal with a Thursday deadline and no effort yet", () => {
  const r = read("I need to finish my part of the group presentation slides by Thursday. When should I work on it? I want time for badminton.");
  assert.equal(r.isGoal, true);
  assert.equal(r.deadline, "2026-11-26T18:00:00+08:00");
  assert.equal(r.effortMinutes, 0);
  assert.deepEqual(r.missing, ["effort"]);
  assert.equal(r.assignmentId, "a5");
  assert.match(r.title, /group presentation slides/i);
  assert.ok(r.notes.some((n) => n.includes("18:00")));
});

test("effort and a clock time are read from the words", () => {
  const r = read("I need 3 hours to finish my essay by Friday 5pm");
  assert.equal(r.isGoal, true);
  assert.equal(r.effortMinutes, 180);
  assert.equal(r.deadline, "2026-11-27T12:00:00+08:00", "the essay is due at noon on Moodle, which is earlier than 5pm");
  assert.equal(r.assignmentId, "a4");
  assert.equal(read("write my cover letter by Thursday 5pm, 2 hours").deadline, "2026-11-26T17:00:00+08:00");
  assert.equal(read("write the report by Thursday, about 90 minutes").effortMinutes, 90);
  assert.equal(read("finish the lab report by Thursday, half an hour").effortMinutes, 30);
});

test("an assignment that is due earlier on Moodle caps the deadline", () => {
  const r = read("finish my reflective essay draft by Sunday, 2 hours");
  assert.equal(r.deadline, ASSIGNMENTS.find((a) => a.id === "a4")!.due);
  assert.ok(r.notes.some((n) => n.includes("Moodle")));
});

test("things that are not goals stay out", () => {
  for (const t of ["remind me to finish my essay by Thursday", "Help me plan my week around my deadlines", "What's due this week?", "Is my 2pm class still on?", "I have a meeting this Thursday from 3pm to 5pm", "Can I go to the career fair on Thursday 2 to 5pm", "Which clubs fit coding?", "Should I join the Robotics Night committee?"]) {
    assert.equal(read(t).isGoal, false, t);
  }
});

test("the old to-do route no longer swallows a goal question", () => {
  const goal = "I need to finish my part of the group slides by Thursday. When should I work on it?";
  assert.equal(read(goal).isGoal, true);
  assert.equal(read("remind me to buy a calculator tomorrow").isGoal, false);
  assert.equal(parsePlanRequest("remind me to buy a calculator tomorrow").isRequest, true);
});

test("a goal needs a deadline, effort and a future time before it exists", () => {
  assert.equal(goalFromReading(read("finish my part of the group slides by Thursday")), null);
  const g = goalFromReading(read("finish my part of the group slides by Thursday, 3 hours"));
  assert.ok(g);
  assert.equal(g.effortMinutes, 180);
  assert.ok(g.id.startsWith("g-"));
  assert.equal(goalFromReading({ ...read("finish my essay by Thursday, 2 hours"), deadline: "2020-01-01T10:00:00+08:00" }), null);
});

test("model arguments that are malformed fall back to the student's words", () => {
  const words = "finish my part of the group slides by Thursday, 3 hours";
  const r = readingFromGoalArgs({ title: "<script>", deadline: "not a date", effortMinutes: 999999 }, words, DEMO_NOW, ASSIGNMENTS);
  assert.equal(r.effortMinutes, 180);
  assert.equal(r.deadline, "2026-11-26T18:00:00+08:00");
  assert.doesNotMatch(r.title, /script/);
  const good = readingFromGoalArgs({ effortMinutes: 120, deadline: "2026-11-25T12:00:00+08:00" }, "finish my slides", DEMO_NOW, ASSIGNMENTS);
  assert.equal(good.effortMinutes, 120);
  assert.equal(good.deadline, "2026-11-25T12:00:00+08:00");
});
