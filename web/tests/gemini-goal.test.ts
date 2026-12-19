import assert from "node:assert/strict";
import test from "node:test";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { EMPTY_PLAN } from "../src/lib/updates/types.ts";
import { clientRequest } from "./campus-helpers.ts";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const call = (name: string, args: Record<string, unknown> = {}) => ({ candidates: [{ content: { role: "model", parts: [{ functionCall: { name, args } }] } }] });
const say = (text: string) => ({ candidates: [{ content: { role: "model", parts: [{ text }] } }] });

async function executor(prompt: string, extra: Record<string, unknown> = {}) {
  const { body } = await clientRequest([], EMPTY_PLAN);
  const context = sanitizeDemoContext(JSON.parse(JSON.stringify({ ...body, ...extra })));
  return createDemoExecutor({ prompt, context, apiKey: "", model: "gemini-2.5-flash" });
}

const WORDS = "I need to finish my part of the group presentation slides by Thursday, 3 hours. When should I work on it?";

test("plan_goal plans from the student's words and returns a card, never a saved plan", async () => {
  const run = await executor(WORDS);
  const r = await run("plan_goal", { request: WORDS });
  const v = r.value as { feasible: boolean; sessions: { start: string; end: string }[]; saved: boolean; reasons: string[] };
  assert.equal(v.saved, false);
  assert.equal(v.feasible, true);
  assert.ok(v.sessions.length >= 1);
  for (const s of v.sessions) assert.ok(Date.parse(s.end) <= Date.parse("2026-12-17T15:00:00+08:00"));
  assert.equal(v.reasons.length, v.sessions.length);
  assert.equal(r.card?.kind, "goal-plan");
});

test("plan_goal does not guess the time needed", async () => {
  const words = "I need to finish my part of the group presentation slides by Thursday";
  const r = await (await executor(words))("plan_goal", { request: words });
  const v = r.value as { stillNeeded: string[]; sessions?: unknown };
  assert.deepEqual(v.stillNeeded, ["effort"]);
  assert.equal(v.sessions, undefined);
  assert.equal(r.card?.kind, "goal-plan");
});

test("plan_goal ignores tampered arguments and uses the student's words", async () => {
  const r = await (await executor(WORDS))("plan_goal", { request: WORDS, deadline: "2099-01-01T00:00:00+08:00x", effortMinutes: 1e9, title: "<b>x</b>" });
  const v = r.value as { goal: { effortMinutes: number; deadline: string; title: string } };
  assert.equal(v.goal.effortMinutes, 180);
  assert.equal(v.goal.deadline, "2026-12-17T18:00:00+08:00");
  assert.doesNotMatch(v.goal.title, /<b>/);
});

test("a saved routine from the browser is used and cannot be forged into something unsafe", async () => {
  const block = { id: "p1", label: "Badminton", days: [1, 3], start: "17:00", end: "19:00" };
  const forged = { id: "p2", label: "x", days: [9], start: "99:00", end: "10:00" };
  const run = await executor(WORDS, { preferences: { protectedBlocks: [block, forged], bufferHours: 9999, studyWindow: { start: "03:00", end: "23:59" } } });
  const v = (await run("plan_goal", { request: WORDS })).value as { routineKept: string[]; sessions: { start: string; end: string }[] };
  assert.ok(v.routineKept.some((k) => k.startsWith("Badminton")));
  assert.equal(v.routineKept.length, 1);
  for (const s of v.sessions) { assert.ok(s.start.slice(11, 16) >= "09:00" && s.end.slice(11, 16) <= "21:00"); }
});

test("assess_commitment returns a verdict decided by code, and a model sentence cannot change it", async () => {
  const q = "Is it a good idea to become a committee member for Robotics Night on 24 December 6pm to 9pm?";
  const r = await (await executor(q))("assess_commitment", { request: q });
  const v = r.value as { verdict: string; reasons: string[]; weeks: unknown[]; policyNote: string };
  assert.equal(v.verdict, "trade-offs");
  assert.ok(v.weeks.length >= 2 && v.reasons.length >= 2);
  assert.match(v.policyNote, /demo rules/);
  assert.equal(r.card?.kind, "advice");
  // the same facts give the same verdict however the model words its answer
  const again = await (await executor(q))("assess_commitment", { request: q });
  assert.equal((again.value as { verdict: string }).verdict, v.verdict);
});

test("a model can chain assess_commitment into plan_goal in one request, inside the call limit (S13)", async () => {
  const q = "Should I join the Robotics Night committee, and if I do, when can I finish my slides by Thursday, 3 hours?";
  const run = await executor(q);
  const payloads = [call("assess_commitment", { request: q }), call("plan_goal", { request: q }), say("It fits with trade-offs, and here is your plan.")];
  const fetcher: typeof fetch = async () => ok(payloads.shift());
  const out = await runGeminiToolLoop({ prompt: q, apiKey: "test", fetcher, executeTool: run });
  assert.deepEqual(out.tools.map((t) => t.tool), ["assess_commitment", "plan_goal"]);
  assert.deepEqual(out.cards.map((c) => c.kind), ["advice", "goal-plan"]);
  assert.ok(out.tools.length <= 14);
});

test("prepare_calendar_entry states the clash and alternatives in its result", async () => {
  const q = "I have a meeting this Thursday from 2pm to 4pm";
  const r = await (await executor(q))("prepare_calendar_entry", { request: q });
  const a = (r.value as { assessment: { verdict: string; headline: string; clashes: string[]; alternatives: string[] } }).assessment;
  assert.equal(a.verdict, "clash");
  assert.match(a.headline, /CST1103 Lab/);
  assert.equal(a.alternatives.length, 3);
  assert.equal((r.value as { saved: boolean }).saved, false);
});

test("prepare_preference only prepares: nothing is saved by the tool", async () => {
  const q = "Remember that I play badminton on Tuesday and Thursday from 5 to 7pm";
  const r = await (await executor(q))("prepare_preference", { request: q });
  assert.equal((r.value as { saved: boolean }).saved, false);
  assert.equal(r.card?.kind, "preference");
  const bad = await (await executor("hello"))("prepare_preference", { request: "hello there" });
  assert.ok((bad.value as { error?: string }).error);
});
