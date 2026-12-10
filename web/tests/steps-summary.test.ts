import assert from "node:assert/strict";
import test from "node:test";
import { stepsSummary, toolLabel } from "../src/lib/agent-status.ts";

const done = (tool: string) => ({ tool, status: "done" as const });

test("tool ids become readable names", () => {
  assert.equal(toolLabel("get_timetable"), "Get timetable");
  assert.equal(toolLabel("campus.findRoom"), "Find room");
});

test("no finished tool means no summary, so no empty steps toggle", () => {
  assert.equal(stepsSummary([]), null);
  assert.equal(stepsSummary([{ tool: "a", status: "running" }]), null);
});

test("the summary counts finished tools; names are listed inside", () => {
  assert.equal(stepsSummary([done("get_timetable")]), "Used 1 tool");
  assert.equal(stepsSummary([done("a_b"), done("c_d"), done("e_f")]), "Used 3 tools");
});
