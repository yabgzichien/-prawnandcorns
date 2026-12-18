import assert from "node:assert/strict";
import test from "node:test";
import { withoutLeadingCourtesy } from "../src/lib/courtesy.ts";
import { isCampusInfoQuestion } from "../src/lib/knowledge/offline.ts";

test("a question that opens with thanks or a greeting is routed without it", () => {
  assert.equal(withoutLeadingCourtesy("Thanks, when does the library open?"), "when does the library open?");
  assert.equal(withoutLeadingCourtesy("Hi! What is due this week?"), "What is due this week?");
  assert.equal(withoutLeadingCourtesy("ok so, where is my next class?"), "where is my next class?");
});

test("a message that is only thanks, or thanks for something, is left alone", () => {
  assert.equal(withoutLeadingCourtesy("Thanks for helping me"), "Thanks for helping me");
  assert.equal(withoutLeadingCourtesy("Thanks!"), "Thanks!");
  assert.equal(withoutLeadingCourtesy("Thank you, bye"), "Thank you, bye");
  assert.equal(withoutLeadingCourtesy("Great work on the plan"), "Great work on the plan");
});

test("questions about the MBA and diplomas go to the public page search", () => {
  assert.equal(isCampusInfoQuestion("How long does the MBA take to finish?"), true);
  assert.equal(isCampusInfoQuestion("Is there a diploma in business?"), true);
  assert.equal(isCampusInfoQuestion("When is my MBA class?"), false);
});
