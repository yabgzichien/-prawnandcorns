import { test } from "node:test";
import assert from "node:assert/strict";
import { canAnswer, collectGuidedAnswers, nextGuidedQuestion, previousGuidedQuestion, setGuidedAnswer, startGuidedFlow, type GuidedQuestionFlow } from "../src/lib/guided-questions.ts";

const flow: GuidedQuestionFlow = { id: "example", questions: [
  { id: "course", prompt: "Which course?", options: ["SWE204", "SWE306"] },
  { id: "date", prompt: "Preferred date?", required: false },
] };

test("required questions cannot be skipped or answered with whitespace", () => {
  const initial = startGuidedFlow();
  assert.equal(nextGuidedQuestion(flow, initial, true), initial);
  assert.equal(nextGuidedQuestion(flow, initial), initial);
  assert.equal(canAnswer(flow.questions[0], "   "), false);
});

test("going back preserves answers, custom answers remain possible", () => {
  const initial = setGuidedAnswer(startGuidedFlow(), flow.questions[0], "Other course");
  const next = nextGuidedQuestion(flow, initial);
  assert.equal(next.index, 1);
  assert.equal(previousGuidedQuestion(next).answers.course, "Other course");
});

test("optional skip explicitly clears old answer and never invents data", () => {
  let state = nextGuidedQuestion(flow, setGuidedAnswer(startGuidedFlow(), flow.questions[0], "SWE204"));
  state = setGuidedAnswer(state, flow.questions[1], "Friday");
  state = nextGuidedQuestion(flow, state, true);
  assert.equal(state.reviewing, true);
  assert.deepEqual(collectGuidedAnswers(flow, state)?.map((a) => a.answer), ["SWE204", null]);
  assert.equal(previousGuidedQuestion(state).index, 1);
});

test("cannot collect before review or with an invalid required field", () => {
  assert.equal(collectGuidedAnswers(flow, startGuidedFlow()), null);
  assert.equal(collectGuidedAnswers(flow, { ...startGuidedFlow(), reviewing: true }), null);
});

test("closed choice fields reject arbitrary values", () => {
  const question = { ...flow.questions[0], allowCustom: false };
  assert.equal(canAnswer(question, "SWE306"), true);
  assert.equal(canAnswer(question, "Other"), false);
});
