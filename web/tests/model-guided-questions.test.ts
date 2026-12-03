import assert from "node:assert/strict";
import test from "node:test";
import { makeModelGuidedRequest, formatModelContinuation } from "../src/lib/model-guided-questions.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";

const questions = [
  { prompt: "What day works for you?", options: ["Monday", "Tuesday"], required: true },
  { prompt: "How much time can you spend?", options: ["30 minutes", "1 hour"], required: true },
];

test("validates bounded model questions and continuation without losing answers", () => {
  const request = makeModelGuidedRequest("Help plan a study session", questions);
  assert.ok(request);
  const answers = request.flow.questions.map((q, i) => ({ questionId: q.id, prompt: q.prompt, answer: i ? "30 minutes" : "Tuesday" }));
  const result = formatModelContinuation(request, answers);
  assert.match(result ?? "", /Help plan a study session/);
  assert.match(result ?? "", /Tuesday/);
  assert.match(result ?? "", /30 minutes/);
  assert.equal(formatModelContinuation(request, answers.slice(1)), null);
  assert.equal(makeModelGuidedRequest("test", [{ prompt: "What is your password?" }, questions[0]]), null);
  assert.ok(makeModelGuidedRequest("test", [questions[0]]));
  assert.equal(makeModelGuidedRequest("test", [questions[0], questions[0]]), null);
});

test("model clarification pauses tool loop before other proposed actions", async () => {
  const request = makeModelGuidedRequest("Help plan a study session", questions)!;
  const calls: string[] = [];
  let modelCalls = 0;
  const result = await runGeminiToolLoop({
    prompt: request.original, apiKey: "fake",
    fetcher: async () => {
      modelCalls++;
      return Response.json({ candidates: [{ content: { role: "model", parts: [
        { functionCall: { name: "propose_study_plan", args: {} } },
        { functionCall: { name: "ask_guided_questions", args: { questions } } },
      ] } }] });
    },
    executeTool: async name => {
      calls.push(name);
      return { value: { pending: true }, summary: "Waiting for answers", card: { kind: "model-questions", request } };
    },
  });
  assert.deepEqual(calls, ["ask_guided_questions"]);
  assert.equal(modelCalls, 1);
  assert.equal(result.cards[0]?.kind, "model-questions");
});

test("a single useful typed clarification is allowed and retains the control type", () => {
  const request = makeModelGuidedRequest("Help me choose a meeting day", [{ prompt: "Which date?", inputType: "date", required: true }]);
  assert.ok(request);
  assert.equal(request.flow.questions[0].inputType, "date");
  const answers = [{ questionId: "q1", prompt: "Which date?", answer: "2026-12-10" }];
  assert.match(formatModelContinuation(request, answers) ?? "", /2026-12-10/);
  assert.equal(formatModelContinuation(request, [{ ...answers[0], answer: "2026-02-30" }]), null);
  assert.equal(makeModelGuidedRequest("test", [{ prompt: "Which date?", inputType: "arbitrary-html" }]), null);
});

test("model can select time, quantity, choice and clarification confirmation controls", () => {
  const request = makeModelGuidedRequest("Find a suitable room", [
    { prompt: "Start time?", inputType: "time" },
    { prompt: "Number of people?", inputType: "number", min: 1, max: 8 },
    { prompt: "Preferred location?", inputType: "choice", options: ["Library", "Anywhere"] },
    { prompt: "Prefer a quiet space?", inputType: "confirmation" },
  ]);
  assert.ok(request);
  assert.deepEqual(request.flow.questions.map(q => q.inputType), ["time", "number", "choice", "confirmation"]);
  assert.deepEqual(request.flow.questions[3].options, ["Yes", "No"]);
  const answers = request.flow.questions.map((q, i) => ({ questionId: q.id, prompt: q.prompt, answer: ["14:30", "3", "Library", "Yes"][i] }));
  assert.ok(formatModelContinuation(request, answers));
  assert.equal(formatModelContinuation(request, answers.map((a, i) => i === 1 ? { ...a, answer: "9" } : a)), null);
  assert.equal(formatModelContinuation(request, answers.map((a, i) => i === 0 ? { ...a, answer: "25:99" } : a)), null);
  assert.equal(formatModelContinuation(request, answers.map((a, i) => i === 3 ? { ...a, answer: "maybe" } : a)), null);
});
