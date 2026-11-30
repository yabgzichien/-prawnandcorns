import assert from "node:assert/strict";
import test from "node:test";
import { conflictsFor, type CampusToolContext } from "../src/lib/agent-tools/campus.ts";
import { planFixes } from "../src/lib/agent-tools/review.ts";
import { buildCampusContext, sanitizeCampusRequest } from "../src/lib/agent-tools/server-context.ts";
import { sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { sanitizeGoals } from "../src/lib/goals/sanitize.ts";
import { sanitizeDemoStudySessions } from "../src/lib/planning-demo.ts";
import type { Goal } from "../src/lib/goals/types.ts";
import { EMPTY_PLAN } from "../src/lib/updates/types.ts";
import { campusRequest } from "../src/lib/agent-tools/request.ts";
import { clientRequest, contextAfter } from "./campus-helpers.ts";

const goal: Goal = { id: "g-slides-1130", title: "My part of the slides", deadline: "2026-11-27T18:00:00+08:00", effortMinutes: 60, createdAt: "2026-11-23T13:20:00+08:00" };
// Thursday 26 Nov, 12:30 to 13:30: free in the normal timetable, taken by the make-up lecture the console can announce (12:00 to 14:00).
const session = { id: "g-slides-1130-2026-11-26-1230", taskId: goal.id, title: goal.title, start: "2026-11-26T12:30:00+08:00", end: "2026-11-26T13:30:00+08:00" };
const plan = { ...EMPTY_PLAN, studySessions: [session] };

test("a goal session is checked against its deadline like an assignment session (S14)", async () => {
  const late = { ...session, id: "late", start: "2026-11-27T17:00:00+08:00", end: "2026-11-27T19:00:00+08:00" };
  const ctx = { ...(await contextAfter([], { ...EMPTY_PLAN, studySessions: [late] })), goals: [goal] };
  assert.ok(conflictsFor(ctx).some((c) => c.kind === "after-deadline" && c.refs.includes("late")), "the goal deadline is known");
  assert.ok(!conflictsFor({ ...ctx, goals: undefined }).some((c) => c.kind === "after-deadline"), "without the goal list the deadline was invisible, which is the bug this guards");
});

test("goal sessions and goals survive the browser, a reload and the server context", async () => {
  const { ctx, body } = await clientRequest(["cancel-lecture-makeup"], plan);
  const request = JSON.parse(JSON.stringify({ ...body, goals: [goal], preferences: undefined }));
  const server = buildCampusContext(sanitizeDemoContext(request));
  assert.deepEqual(server.goals, [goal]);
  assert.equal(server.plan.studySessions.length, 1);
  assert.deepEqual(sanitizeDemoStudySessions(JSON.parse(JSON.stringify([session]))).map((s) => s.taskId), [goal.id]);
  assert.equal(campusRequest({ submitted: [], studySessions: [session], campus: ctx, goals: [goal] }).goals.length, 1);
  assert.deepEqual(sanitizeGoals(JSON.parse(JSON.stringify([goal]))), [goal]);
  assert.ok(sanitizeCampusRequest(body.campus).changes.length > 0);
});

test("a class that moves onto a goal session gets a repair for that session only (S9)", async () => {
  const ctx = { ...(await contextAfter(["cancel-lecture-makeup"], plan)), goals: [goal] } as CampusToolContext;
  const clashes = conflictsFor(ctx).filter((c) => c.refs.includes(session.id));
  assert.ok(clashes.length > 0, "the make-up lecture overlaps the session");
  const proposal = planFixes({ ctx, facts: new Map(), conflicts: conflictsFor(ctx) });
  const moves = proposal.fixes.filter((f) => f.type === "move_study_session" || f.type === "remove_study_session");
  assert.equal(moves.length, 1);
  assert.equal(moves[0].type, "move_study_session");
  if (moves[0].type === "move_study_session") {
    assert.equal(moves[0].sessionId, session.id);
    assert.ok(Date.parse(moves[0].end) <= Date.parse(goal.deadline) - 3 * 3_600_000, "still ends 3 hours before the deadline");
    assert.equal(Date.parse(moves[0].end) - Date.parse(moves[0].start), 3_600_000, "keeps its length");
  }
});

test("without the goal list a goal session was never repaired", async () => {
  const ctx = (await contextAfter(["cancel-lecture-makeup"], plan)) as CampusToolContext;
  const proposal = planFixes({ ctx, facts: new Map(), conflicts: conflictsFor(ctx) });
  assert.equal(proposal.fixes.filter((f) => f.type === "move_study_session").length, 0);
});

test("a session of a goal nobody asked about is never touched", async () => {
  const other = { ...session, id: "other", taskId: "g-other", start: "2026-11-25T15:00:00+08:00", end: "2026-11-25T16:00:00+08:00" };
  const ctx = { ...(await contextAfter(["cancel-lecture-makeup"], { ...EMPTY_PLAN, studySessions: [session, other] })), goals: [goal, { ...goal, id: "g-other" }] } as CampusToolContext;
  const proposal = planFixes({ ctx, facts: new Map(), conflicts: conflictsFor(ctx) });
  assert.ok(proposal.fixes.every((f) => !("sessionId" in f) || f.sessionId !== "other"));
});
