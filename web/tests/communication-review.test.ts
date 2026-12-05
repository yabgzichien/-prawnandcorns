import assert from "node:assert/strict";
import test from "node:test";
import { localCommunicationReview, parseCommunicationReview, type ReviewInput, parseReviewInput } from "../src/lib/communication-review.ts";

const input: ReviewInput = { kind: "email", recipient: "Finance Office", subject: "Fee extension", body: "I would like to request a payment extension until 31 December 2026.", context: "Request an extension until 31 December 2026", answers: [] };

test("offline review distinguishes uncertainty from an error and never invents a deadline", () => {
  const result = localCommunicationReview({ ...input, body: "Please reply ASAP about this issue. I have attached the receipt." });
  assert.equal(result.source, "local");
  assert.ok(result.issues.some(i => i.code === "vague"));
  assert.ok(result.issues.some(i => i.code === "attachment"));
  assert.equal(result.suggestion, null);
});
test("model output is untrusted: reject a rewrite that changes numerical facts or includes placeholders", () => {
  const model = (body: string) => ({ issues: [], suggestion: { subject: "Payment extension", body }, questions: [] });
  assert.equal(parseCommunicationReview(model("I request an extension until 30 December 2026."), input)?.suggestion, null);
  assert.equal(parseCommunicationReview(model("I request an extension until [date]."), input)?.suggestion, null);
  assert.ok(parseCommunicationReview(model("Could you please extend my payment deadline to 31 December 2026?"), input)?.suggestion);
  assert.equal(parseCommunicationReview({ issues: "looks fine" }, input), null);
});
test("AI questions are bounded and use application-owned IDs", () => {
  const result = parseCommunicationReview({ issues: [], suggestion: null, questions: ["Which payment?", "Which payment?", "When is it due?", "What outcome?", "Who is it for?"] }, input)!;
  assert.deepEqual(result.questions.map(q => q.id), ["review-0", "review-1", "review-2"]);
});
test("remote review requires explicit fictional-data consent and bounded text", () => {
  assert.equal(parseReviewInput({ ...input, consent: false }), null);
  assert.equal(parseReviewInput({ ...input, consent: true, body: "x".repeat(5001) }), null);
  assert.equal(parseReviewInput({ ...input, consent: true })?.body, input.body);
});

test("a model cannot offer a rewrite while it still has unanswered questions", () => {
  const result = parseCommunicationReview({ issues: [], questions: ["Which payment?"], suggestion: { subject: input.subject, body: input.body } }, input);
  assert.equal(result?.suggestion, null);
});
