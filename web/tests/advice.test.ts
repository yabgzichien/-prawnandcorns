import assert from "node:assert/strict";
import test from "node:test";
import { assessCommitment, parseCommitmentQuestion } from "../src/lib/advice/commitment.ts";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import { checkEventFit } from "../src/lib/eventfit/check.ts";
import { assessEntry } from "../src/lib/plans/assess.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

const sources = { thisWeek: CLASSES, assignments: ASSIGNMENTS };
const ask = (t: string) => parseCommitmentQuestion(t, DEMO_NOW);
const judge = (t: string, over: Record<string, unknown> = {}) => assessCommitment({ request: { ...ask(t), ...over }, sources });

test("the feedback question is read as a commitment question, with a stated assumption", () => {
  const r = ask("Is it a good idea for me to become a committee member for Robotics Night on 24 December? Will it clash with my assignments?");
  assert.equal(r.isQuestion, true);
  assert.equal(r.title, "Robotics Night");
  assert.equal(r.date, "2026-12-24");
  assert.equal(r.hoursAssumed, true);
  assert.equal(r.hoursPerWeek, 3);
  assert.ok(r.assumptions[0].includes("assumed"));
});

test("questions about other things are not commitment questions", () => {
  for (const t of ["Can I go to the career fair on Thursday 2pm to 5pm", "What's due this week?", "Should I join the Robotics Night event on 24 December 6pm to 9pm?", "Which clubs fit coding?", "I have a meeting this Thursday from 3pm to 5pm"]) {
    assert.equal(ask(t).isQuestion, false, t);
  }
  assert.equal(ask("Should I take on a part-time job every Wednesday 2 to 6pm?").isQuestion, true);
  assert.equal(ask("Should I take on a part-time job every Wednesday 2 to 6pm?").hoursPerWeek, 4);
});

test("an hours a week answer replaces the assumption", () => {
  const r = ask("Should I join the hackathon committee? It takes about 5 hours a week");
  assert.equal(r.hoursPerWeek, 5);
  assert.equal(r.hoursAssumed, false);
});

test("all three verdicts can be reached on the demo data, with the numbers behind them", () => {
  // With 18 credits, Week 10 has under 6 spare hours until Lab 6 and Quiz 3 are in, so "fits" needs them submitted.
  const light = assessCommitment({ request: ask("Should I join the hackathon committee? About 1 hour a week"), sources, submitted: ["a1", "a2"] });
  assert.equal(light.verdict, "fits", light.reasons.join(" | "));
  assert.ok(light.weeks.every((w) => w.slackAfter >= 6));

  const heavy = judge("Should I join the hackathon committee? It takes about 3 hours a week");
  assert.equal(heavy.verdict, "trade-offs", heavy.reasons.join(" | "));
  assert.ok(heavy.weeks.some((w) => w.slackAfter >= 0 && w.slackAfter < 6));
  assert.ok(heavy.weeks.every((w) => w.slackAfter >= 0));

  const over = judge("Should I join the hackathon committee? It takes about 14 hours a week");
  assert.equal(over.verdict, "overloaded", over.reasons.join(" | "));
  assert.ok(over.weeks.some((w) => w.slackAfter < 0));

  const clash = judge("Should I join the committee for the career fair on Thursday 17 December 2pm to 5pm? About 1 hour a week");
  assert.equal(clash.verdict, "overloaded");
  assert.ok(clash.collisions.length > 0);
});

test("the week with four deadlines is tighter than a quiet week", () => {
  const a = judge("Should I join the hackathon committee? About 2 hours a week");
  assert.ok(a.weeks[0].owedHours > a.weeks[a.weeks.length - 1].owedHours);
  assert.ok(a.weeks[0].slackAfter < a.weeks[a.weeks.length - 1].slackAfter);
});

test("a longer commitment never gets a better verdict", () => {
  const rank = { fits: 0, "trade-offs": 1, overloaded: 2 } as const;
  let last = 0;
  for (const hours of [1, 2, 3, 5, 8, 12, 16, 20]) {
    const r = rank[judge("Should I join the hackathon committee?", { hoursPerWeek: hours, hoursAssumed: false }).verdict];
    assert.ok(r >= last, `${hours} hours improved the verdict`);
    last = r;
  }
});

test("a meeting on the day of an exam gets a warning, because the exam was earlier the same day", () => {
  const fit = checkEventFit({ date: "2026-12-24", start: "18:00", end: "21:00" }, { thisWeek: CLASSES, assignments: ASSIGNMENTS });
  assert.ok(fit.warnings.some((w) => /earlier the same day/.test(w.text)), fit.warnings.map((w) => w.text).join(" | "));
  const advice = judge("Is it a good idea to become a committee member for Robotics Night on 24 December 6pm to 9pm?");
  assert.ok(advice.pressure.some((p) => /earlier the same day/.test(p)));
  assert.notEqual(advice.verdict, "fits");
});

test("entry assessment names the clash, finds checked alternatives, and lists displaced study", () => {
  const clash = assessEntry({ date: "2026-12-17", start: "14:00", end: "16:00" }, sources, DEFAULT_PREFERENCES, DEMO_NOW);
  assert.equal(clash.verdict, "clash");
  assert.match(clash.headline, /CST1103 Lab/);
  assert.equal(clash.alternatives.length, 3);
  for (const alt of clash.alternatives) {
    const again = assessEntry({ date: alt.date, start: alt.start, end: alt.end }, sources, DEFAULT_PREFERENCES, DEMO_NOW);
    assert.notEqual(again.verdict, "clash", `${alt.date} ${alt.start} should be free`);
  }
  const free = assessEntry({ date: "2026-12-16", start: "19:00", end: "20:00" }, sources, DEFAULT_PREFERENCES, DEMO_NOW);
  assert.equal(free.verdict === "free" || free.verdict === "tight", true);
  const session = { id: "s1", taskId: "a2", title: "Quiz 3", start: "2026-12-15T16:00:00+08:00", end: "2026-12-15T17:00:00+08:00" };
  const onSession = assessEntry({ date: "2026-12-15", start: "16:30", end: "17:30" }, { ...sources, studySessions: [session] }, DEFAULT_PREFERENCES, DEMO_NOW);
  assert.equal(onSession.displaces.length, 1);
  assert.equal(onSession.displaces[0].id, "s1");
  assert.equal(assessEntry({ date: "2026-12-11", start: "10:00", end: "11:00" }, sources, DEFAULT_PREFERENCES, DEMO_NOW).verdict, "past");
  assert.equal(assessEntry({ date: "", start: "", end: "" }, sources).verdict, "incomplete");
});
