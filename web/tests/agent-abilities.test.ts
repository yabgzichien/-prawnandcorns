import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCommitmentQuestion } from "../src/lib/advice/commitment.ts";
import { ABILITIES, AGENT_PROMISE } from "../src/lib/agent-abilities.ts";
import { ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { parseGoalRequest } from "../src/lib/goals/request.ts";
import { parsePlanRequest } from "../src/lib/plans/parse.ts";
import { isSyncReviewPrompt } from "../src/lib/sync/review.ts";

const by = (id: string) => ABILITIES.find((a) => a.id === id)!;

test("every example on the ability cards is read by the code that routes it", () => {
  assert.equal(ABILITIES.length, 4);
  assert.equal(parseGoalRequest(by("plan").prompt, undefined, ASSIGNMENTS).isGoal, true);
  assert.equal(parseCommitmentQuestion(by("check").prompt).isQuestion, true);
  assert.equal(parsePlanRequest(by("add").prompt).isRequest, true);
  assert.equal(isSyncReviewPrompt(by("review").prompt), true);
});

test("each example reaches only its own route", () => {
  assert.equal(parseCommitmentQuestion(by("plan").prompt).isQuestion, false);
  assert.equal(parseGoalRequest(by("check").prompt, undefined, ASSIGNMENTS).isGoal, false);
  assert.equal(parseGoalRequest(by("add").prompt, undefined, ASSIGNMENTS).isGoal, false);
});

test("the promise and cards use plain words and the copy rules", () => {
  assert.match(AGENT_PROMISE, /approve before anything is saved/);
  for (const a of ABILITIES) assert.ok(a.promise.length > 20 && a.title.length < 40);
});

test("the offline router checks the new routes in a safe order", () => {
  const src = readFileSync(new URL("../src/lib/agent.ts", import.meta.url), "utf8");
  const at = (needle: string) => src.indexOf(needle);
  assert.ok(at('return "preference"') > 0 && at('return "advice"') > at('return "preference"'));
  assert.ok(at('return "advice"') < at('return "eventfit"'), "committee questions are checked before event fit");
  assert.ok(at('return "goal"') < at('return "study"') && at('return "goal"') < at('return "plan"'), "a goal is checked before the weekly plan and the to-do route");
});
