import assert from "node:assert/strict";
import test from "node:test";
import { composeEmail } from "../src/lib/email.ts";
import { DEPARTMENTS } from "../src/lib/data/life.ts";
import { draftTicket } from "../src/lib/aska.ts";
import { addGuidedAnswers, emailQuestions, reviewMessage, resolveTicketLocation, reviewTicketMessage, needsOnset, needsSymptom } from "../src/lib/communication.ts";

test("fee extension does not invent other requests or dates", () => {
  const finance = DEPARTMENTS.find(d => d.id === "finance")!;
  const draft = composeEmail(finance, "I would like to request a tuition payment extension until 31 December 2026");
  assert.match(draft.body, /31 December 2026/);
  assert.doesNotMatch(draft.body, /accepted payment methods|outstanding amount|different instalment plan/);
});
test("guidance adapts to missing intent and skips known details", () => {
  assert.ok(emailQuestions("my fees").some(q => q.id === "request"));
  assert.ok(emailQuestions("request a tuition payment extension").some(q => q.id === "deadline"));
  assert.equal(emailQuestions("request a tuition payment extension until 31 December 2026").length, 0);
  assert.equal(emailQuestions("I can't log in to Moodle").length, 0);
});
test("review rejects blanks, template placeholders and unresolvable recipient", () => {
  assert.ok(reviewMessage("", "Hello").length);
  assert.ok(reviewMessage("Request", "Hello [block and room number]").length);
  assert.equal(reviewMessage("Request", "Could you confirm the deadline?").length, 0);
});
test("repair draft does not promise access, and missing location is resolved on review", () => {
  const draft = draftTicket("My toilet is blocked")!;
  assert.doesNotMatch(draft.description, /I can let them in|class timetable/);
  const body = resolveTicketLocation(draft.description, "D4", "305");
  assert.match(body, /D4-305/);
  assert.equal(reviewMessage(draft.title, body).length, 0);
});

test("answers become explicit requests and generic help is clarified", () => {
  const need = "I need help with my fees";
  const questions = emailQuestions(need);
  assert.ok(questions.some(q => q.id === "request"));
  assert.match(addGuidedAnswers(need, questions, {request: "Confirm the amount due"}), /Could you please confirm the amount due\?/);
  assert.equal(needsSymptom("The aircon is broken and leaking"), false);
  assert.equal(needsSymptom("The aircon is broken"), true);
  assert.equal(needsOnset("The aircon stopped cooling since yesterday"), false);
});
test("ticket review catches contradictory rooms and updates the generated location", () => {
  const draft = draftTicket("The aircon in D3-512 is leaking")!;
  const description = resolveTicketLocation(draft.description, "D4", "305");
  assert.match(description, /staying in D4-305/);
  assert.ok(reviewTicketMessage(draft.title, description, "D4", "305").length);
  assert.equal(reviewTicketMessage(draft.title, draft.description, "D3", "512").length, 0);
});
