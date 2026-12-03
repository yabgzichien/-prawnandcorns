import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareGuidedCommunication, finishGuidedCommunication } from "../src/lib/guided-communication.ts";

test("extension request asks only for missing information", () => {
  const request = prepareGuidedCommunication("Help me request an assignment extension");
  assert.ok(request);
  assert.equal(request.kind, "email");
  assert.ok(request.flow.questions.some(q => q.id === "course"));
  assert.equal(request.flow.questions.find(q => q.id === "deadline")?.inputType, "date");
  const complete = prepareGuidedCommunication("Email Academic Affairs to request an extension for CST1101 assignment until December 10, 2026 because of overlapping deadlines");
  assert.equal(complete?.flow.questions.length ?? 0, 0);
});

test("AskA answers produce the actual ticket with confirmed room and symptoms", () => {
  const request = prepareGuidedCommunication("My air-conditioner is not working");
  assert.ok(request);
  assert.deepEqual(request.flow.questions.map(q => q.id), ["location", "symptom", "onset"]);
  const answers = request.flow.questions.map(q => ({ questionId: q.id, prompt: q.prompt, answer: q.id === "location" ? "D3-512" : q.id === "symptom" ? "Not cooling" : null }));
  const result = finishGuidedCommunication(request, answers);
  assert.equal(result?.kind, "aska");
  if (result?.kind !== "aska") assert.fail("Expected ticket");
  assert.equal(result.draft.block, "D3");
  assert.equal(result.draft.room, "512");
  assert.match(result.draft.description, /Not cooling/i);
  assert.equal(finishGuidedCommunication(request, answers.map(a => a.questionId === "location" ? { ...a, answer: "unknown" } : a)), null);
});

test("email continuation produces a reviewable draft without asking for the same deadline again", () => {
  const request = prepareGuidedCommunication("Help me write an email to Academic Affairs asking for an assignment extension");
  assert.ok(request);
  const answers = request.flow.questions.map(q => ({ questionId: q.id, prompt: q.prompt, answer: q.id === "course" ? "CST1101 Assignment 1" : q.id === "deadline" ? "2026-12-10" : q.id === "reason" ? "Overlapping deadlines" : "Academic Affairs Office" }));
  const result = finishGuidedCommunication(request, answers);
  assert.equal(result?.kind, "email");
  if (result?.kind !== "email") assert.fail("Expected email");
  assert.equal(result.draft.to.id, "aao");
  assert.match(result.draft.body, /CST1101 Assignment 1/);
  assert.match(result.draft.body, /December 10, 2026/);
  assert.equal(prepareGuidedCommunication("Show my classes today"), null);
});
