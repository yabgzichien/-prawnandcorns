import { planGoal } from "../goals/plan.ts";
import type { Preferences } from "../goals/types.ts";
import type { FitSources } from "../eventfit/check.ts";
import { extraHardBlocks } from "../intelligence.ts";
import { asMalaysiaIso, validateStudySessions, type StudySession } from "../planning.ts";
import { tasksFrom, classBlocksFrom } from "../planning-demo.ts";
import { DEMO_NOW } from "../time.ts";
import type { Change } from "./types.ts";

export type AssignmentPlanInput = FitSources & { preferences: Preferences; submitted: string[] };

export function assignmentBusyBlocks(input: AssignmentPlanInput) {
  return [...extraHardBlocks(input.bookings ?? []), ...(input.personalEvents ?? []).map(e => ({ label: e.title, start: e.start, end: e.end }))];
}

/** Propose one starter session, not an estimate of how long the whole assignment takes. */
export function suggestAssignmentSession(change: Change, input: AssignmentPlanInput, now = DEMO_NOW): StudySession | null {
  if (change.type !== "added" || change.item.kind !== "deadline" || change.item.submitted) return null;
  const id = change.itemId.replace(/^moodle:deadline:/, "");
  const tasks = tasksFrom(input.assignments ?? [], input.submitted);
  const task = tasks.find(t => t.id === id);
  if (!task || !["todo", "progress"].includes(task.status) || !(Date.parse(task.due) > now.getTime())) return null;
  if ((input.studySessions ?? []).some(s => s.taskId === id && Date.parse(s.end) > now.getTime())) return null;
  const min = Math.ceil(input.preferences.blockMinutes.min / 30) * 30;
  const max = Math.floor(input.preferences.blockMinutes.max / 30) * 30;
  if (min > max) return null;
  const minutes = Math.max(min, Math.min(60, max));
  const plan = planGoal({ goal: { id, title: task.title, deadline: task.due, effortMinutes: minutes, createdAt: asMalaysiaIso(now.getTime()) }, prefs: { ...input.preferences, blockMinutes: { min: minutes, max: minutes } }, sources: input, now, skipOptions: true });
  const session = plan.sessions[0];
  if (!plan.feasible || plan.sessions.length !== 1 || !session) return null;
  const errors = validateStudySessions([session], tasks, [...classBlocksFrom(input.thisWeek ?? []), ...assignmentBusyBlocks(input)], [...(input.studySessions ?? [])], asMalaysiaIso(now.getTime()));
  return errors.length ? null : session;
}
