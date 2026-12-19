import assert from "node:assert/strict";
import test from "node:test";
import { demoAssignmentsAt } from "../src/lib/data/academics.ts";
import { buildTimeline } from "../src/lib/calendar/timeline.ts";
import { readVoiceCampusTool } from "../src/lib/voice-campus-tools.ts";
import { moodleActionEvents } from "../src/lib/world/payloads.ts";
import { baseWorld } from "../src/lib/world/world.ts";

const sunday = new Date("2026-12-20T09:00:00+08:00");
function overdue(now: Date, submitted: string[] = []) {
  return buildTimeline({ now, assignments: demoAssignmentsAt(now), submitted, classes: [], dues: [], currency: "RM" })
    .filter(item => item.kind === "deadline" && item.state === "overdue").map(item => item.title);
}

test("Sunday calendar, voice and demo Moodle agree about the outstanding quiz and slides", () => {
  const assignments = demoAssignmentsAt(sunday);
  assert.deepEqual(overdue(sunday), ["Vocabulary Quiz 4"]);
  const { tasks } = readVoiceCampusTool("get_demo_assignments", { assignments, submitted: [] }) as { tasks: typeof assignments };
  assert.deepEqual(tasks.filter(task => task.status === "overdue").map(task => task.title), overdue(sunday));
  assert.equal(tasks.find(task => task.title === "Group Presentation Slides")?.status, "todo");
  const { events } = moodleActionEvents({ ...baseWorld(), assignments });
  assert.deepEqual(events.filter(event => event.action.actionable).map(event => event.title), ["Vocabulary Quiz 4", "Group Presentation Slides"]);
});

test("demo submissions preserve earlier work, browser submissions and later missed deadlines", () => {
  assert.equal(demoAssignmentsAt(new Date("2026-12-14T13:20:00+08:00")).find(a => a.id === "a1")?.status, "todo");
  assert.deepEqual(overdue(sunday, ["a0"]), []);
  assert.deepEqual(overdue(new Date("2026-12-22T09:00:00+08:00")), ["Vocabulary Quiz 4", "Group Presentation Slides"]);
});
