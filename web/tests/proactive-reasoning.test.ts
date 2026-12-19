import assert from "node:assert/strict";
import test from "node:test";
import { buildProactiveChat, proactiveNextStep, proactiveReasoning } from "../src/lib/sync/proactive-chat.ts";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { ALL, confirmedPlan, contextAfter, sync } from "./campus-helpers.ts";

async function deliver(events: string[]) {
  const plan = confirmedPlan();
  const ctx = await contextAfter(events, plan);
  const snapshot = (await sync(events, (await sync([], null)).snapshot)).snapshot;
  const proactive = { live: ALL, failed: [], plan: { thisWeek: ctx.data.classes, assignments: ctx.data.assignments, studySessions: plan.studySessions, personalEvents: [], bookings: [], preferences: DEFAULT_PREFERENCES, submitted: [] } };
  return buildProactiveChat(ctx, proactive, snapshot, [], ctx.changes);
}

test("a proactive alert shows what it checked, what it found and that nothing changed", async () => {
  const out = await deliver(["extend-lab6-deadline"]);
  const r = out.reasoning;
  assert.deepEqual(r.systems, ["Moodle", "AC", "Finance", "Email"]);
  assert.ok(r.changes >= 1);
  assert.equal(r.prepared, out.proposal.fixes.filter(f => f.type !== "acknowledge" && f.type !== "ask_question").length);
  assert.match(r.line, /^I checked 4 systems \(Moodle, AC, Finance and Email\) against your plan, found /);
  assert.match(r.line, /I have not changed anything yet\.$/);
  assert.ok(out.text.includes(r.line), "the reasoning line is part of the chat message");
  assert.ok(out.text.startsWith("**"), "the headline still comes first");
  assert.deepEqual(r.steps.map(s => s.tool), ["check_campus_systems", "detect_conflicts", "prepare_suggestions"]);
  assert.ok(r.steps.every(s => s.status === "done" && s.output.length > 0));
  assert.ok(!new RegExp("[\u00b7\u2014\u2013]").test(out.text), "no middle dots or long dashes");
});

test("the planted delete-everything spam produces no prepared changes", async () => {
  const out = await deliver(["noise-emails"]);
  assert.equal(out.proposal.fixes.filter(f => f.type === "remove_study_session").length, 0);
  assert.match(out.reasoning.line, /I have not changed anything yet\./);
});

test("reasoning counts an item flagged by both checks once and leaves out down systems", () => {
  const r = proactiveReasoning({
    live: ["moodle", "ac", "mail"], failed: ["mail"], changes: 2,
    conflicts: [
      { id: "k1", kind: "after-deadline", message: "", refs: ["s1", "chg:moodle:1"] },
      { id: "k2", kind: "fee-no-plan", message: "", refs: ["fee1"] },
    ],
    ripple: [{ kind: "study", targetId: "s1", changeId: "chg", title: "Lab", detail: "", attention: true }],
    proposal: { fixes: [
      { id: "f1", type: "move_study_session", sessionId: "s1", start: "2026-12-16T19:00:00+08:00", end: "2026-12-16T20:00:00+08:00", reason: "", source: "" },
      { id: "f2", type: "ask_question", question: "Is the quiz moved?", source: "" },
    ], rejected: [], notes: [] } as never,
    ownIds: new Set(["s1"]),
  });
  assert.deepEqual(r.systems, ["Moodle", "AC"]);
  assert.equal(r.conflicts, 1);
  assert.equal(r.line, "I checked 2 systems (Moodle and AC) against your plan, found 1 conflict and prepared 1 change and 1 question for you. I have not changed anything yet.");
});

test("guidance gives one next step and does not prompt for an automatic acknowledgement", () => {
  assert.equal(proactiveNextStep([{ type: "acknowledge" }]), null);
  assert.equal(proactiveNextStep([]), null);
  assert.equal(proactiveNextStep([{ type: "add_reminder" }, { type: "move_study_session" }]), "Review the suggested change to your study plan.");
  assert.equal(proactiveNextStep([{ type: "move_study_session" }, { type: "ask_question" }]), "Check the question below before making changes.");
});

test("a single new assignment uses a minimized message and keeps details in assignmentMeta", async () => {
  const out = await deliver(["new-moodle-assignment"]);
  assert.match(out.text, /^\*\*New assignment on Moodle\.\*\* Check the suggested time below\./);
  assert.ok(out.proposal.assignmentMeta);
  assert.equal(out.proposal.assignmentMeta.title, "Lab 4: Flip-Flops Worksheet");
  assert.equal(out.proposal.assignmentMeta.course, "CST1103 Digital Logic Design");
  assert.equal(out.proposal.assignmentMeta.publishedBy, "Dr. Ooi (demo)");
  assert.equal(out.proposal.assignmentMeta.weight, 5);
  assert.equal(out.proposal.assignmentMeta.otherDeadlines, 3);
  assert.deepEqual(out.reasoning.steps.map(s => s.tool), ["check_campus_systems", "detect_conflicts", "prepare_suggestions"]);
  assert.ok(!new RegExp("[\u00b7\u2014\u2013]").test(out.text), "no middle dots or long dashes");
});
