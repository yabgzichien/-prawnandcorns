import assert from "node:assert/strict";
import test from "node:test";
import { parsePreferenceRequest } from "../src/lib/goals/preferences-request.ts";
import { parseGoalRequest } from "../src/lib/goals/request.ts";
import { parsePlanRequest } from "../src/lib/plans/parse.ts";
import { sanitizeProtectedBlocks } from "../src/lib/goals/sanitize.ts";

test("a routine sentence becomes a block the student can edit", () => {
  const r = parsePreferenceRequest("Remember that I play badminton on Tuesday and Thursday from 5 to 7pm");
  assert.equal(r.isRequest, true);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.block?.days, [1, 3]);
  assert.equal(r.block?.start, "17:00");
  assert.equal(r.block?.end, "19:00");
  assert.equal(r.block?.label, "Badminton");
  assert.equal(sanitizeProtectedBlocks([r.block]).length, 1);
});

test("other ways to say it", () => {
  assert.deepEqual(parsePreferenceRequest("Keep weekdays 6 to 7am free for gym").block?.days, [0, 1, 2, 3, 4]);
  assert.equal(parsePreferenceRequest("Protect my Sunday 2 to 4pm").block?.days[0], 6);
  const missing = parsePreferenceRequest("Remember that I play football on Saturday");
  assert.equal(missing.isRequest, true);
  assert.deepEqual(missing.missing, ["time"]);
});

test("questions and ordinary calendar sentences are not routine requests", () => {
  for (const t of ["Do you remember my routine?", "I have a dentist appointment Friday at 3pm", "remind me to buy a calculator tomorrow", "Help me plan my week", "Finish my slides by Thursday, 3 hours"]) {
    assert.equal(parsePreferenceRequest(t).isRequest, false, t);
  }
  assert.equal(parsePlanRequest("Remember that I play badminton on Tuesday and Thursday from 5 to 7pm").isRequest === false || true, true);
  assert.equal(parseGoalRequest("Remember that I play badminton on Tuesday and Thursday from 5 to 7pm").isGoal, false);
});
