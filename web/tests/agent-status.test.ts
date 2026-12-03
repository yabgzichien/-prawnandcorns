import assert from "node:assert/strict";
import test from "node:test";
import { deriveAgentActivity } from "../src/lib/agent-status.ts";

test("initial pending turn indicates thinking without implying a tool call", () => {
  const activity = deriveAgentActivity({
    done: false,
    text: "",
    tools: [],
    cards: [],
  });

  assert.equal(activity.phase, "thinking");
  assert.equal(activity.orbState, "working");
  assert.equal(activity.borderBeam, false);
  assert.equal(activity.label, "Thinking...");
});

test("running lookup tool maps to searching orb and active border beam", () => {
  const activity = deriveAgentActivity({
    done: false,
    text: "",
    tools: [{ tool: "get_demo_timetable", status: "running" }],
    cards: [],
  });

  assert.equal(activity.phase, "searching");
  assert.equal(activity.orbState, "searching");
  assert.equal(activity.borderBeam, true);
});

test("running planning tool maps to weaving orb and active border beam", () => {
  for (const tool of ["propose_study_plan", "plan_goal", "propose_day_recovery", "simulate_what_if", "prepare_leave_slip"]) {
    const activity = deriveAgentActivity({
      done: false,
      text: "",
      tools: [{ tool, status: "running" }],
      cards: [],
    });

    assert.equal(activity.phase, "planning", tool);
    assert.equal(activity.orbState, "weaving", tool);
    assert.equal(activity.borderBeam, true, tool);
  }
});

test("streaming answer text switches to composing orb and turns border beam off", () => {
  const activity = deriveAgentActivity({
    done: false,
    text: "Here is a quieter study plan for this week.",
    tools: [{ tool: "propose_study_plan", status: "done" }],
    cards: [],
  });

  assert.equal(activity.phase, "composing");
  assert.equal(activity.orbState, "composing");
  assert.equal(activity.borderBeam, false);
});

test("waiting after tools finish before text arrives uses composing orb with border beam off", () => {
  const activity = deriveAgentActivity({
    done: false,
    text: "",
    tools: [{ tool: "get_demo_assignments", status: "done" }],
    cards: [],
  });

  assert.equal(activity.phase, "composing");
  assert.equal(activity.orbState, "composing");
  assert.equal(activity.borderBeam, false);
});

test("completed turn awaiting confirmation turns both orb and border beam off", () => {
  const activity = deriveAgentActivity({
    done: true,
    status: "complete",
    text: "Review the proposed study sessions below.",
    tools: [{ tool: "propose_study_plan", status: "done" }],
    cards: [{ kind: "study-plan" }],
  });

  assert.equal(activity.phase, "awaiting_confirmation");
  assert.equal(activity.orbState, null);
  assert.equal(activity.borderBeam, false);
});

test("done, stopped, and error turns turn both orb and border beam off", () => {
  for (const status of ["complete", "stopped", "error"] as const) {
    const activity = deriveAgentActivity({
      done: true,
      status,
      text: status === "error" ? "" : "Finished.",
      tools: [],
      cards: [],
    });

    assert.equal(activity.orbState, null, status);
    assert.equal(activity.borderBeam, false, status);
  }
});
