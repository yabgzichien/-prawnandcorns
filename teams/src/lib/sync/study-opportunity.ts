import { freeIntervalsOn } from "../goals/plan.ts";
import { classBlocksFrom, tasksFrom } from "../planning-demo.ts";
import { asMalaysiaIso, validateStudySessions, type StudySession } from "../planning.ts";
import { atDay, DEMO_NOW } from "../time.ts";
import { assignmentBusyBlocks, type AssignmentPlanInput } from "./assignment-plan.ts";
import type { Change } from "./types.ts";

export type StudyOpportunity = { changeId: string; courseCode: string; session: StudySession };
const MINUTE = 60_000;

/** Only fill time actually released by a newly cancelled class, and only by consent. */
export function studyOpportunity(change: Change, input: AssignmentPlanInput, now = DEMO_NOW): StudyOpportunity | null {
  if (change.system !== "ac" || change.type !== "changed" || change.item.kind !== "class" || change.item.status !== "cancelled" || change.before?.kind !== "class" || change.before.status === "cancelled") return null;
  const previous = change.before;
  const current = input.thisWeek?.find(c => c.id === change.itemId.split(":").slice(2).join(":"));
  if (!current || current.status !== "cancelled") return null;
  const prefix = `opportunity:${change.id}:`;
  const existing = [...(input.studySessions ?? [])];
  if (existing.some(s => s.id.startsWith(prefix))) return null;
  const start = atDay(previous.day, previous.start).getTime();
  const end = atDay(previous.day, previous.end).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= Math.max(start, now.getTime())) return null;
  const date = asMalaysiaIso(start).slice(0, 10);
  const dayStart = Date.parse(`${date}T00:00:00+08:00`);
  const from = Math.ceil((Math.max(start, now.getTime()) - dayStart) / MINUTE);
  const until = Math.floor((end - dayStart) / MINUTE);
  const min = Math.ceil(input.preferences.blockMinutes.min / 30) * 30;
  const max = Math.floor(input.preferences.blockMinutes.max / 30) * 30;
  if (min > max) return null;
  const windows = freeIntervalsOn(date, input.preferences, input, from, until);
  const tasks = tasksFrom(input.assignments ?? [], input.submitted);
  const candidates = tasks.filter(t => ["todo", "progress"].includes(t.status) && Date.parse(t.due) > start && Date.parse(t.due) <= start + 7 * 24 * 60 * MINUTE && !existing.some(s => s.taskId === t.id && Date.parse(s.end) > now.getTime())).sort((a,b) => Date.parse(a.due) - Date.parse(b.due) || b.weight - a.weight || a.id.localeCompare(b.id));
  const busy = [...classBlocksFrom(input.thisWeek ?? []), ...assignmentBusyBlocks(input)];
  for (const task of candidates) {
    const cutoff = Date.parse(task.due) - input.preferences.bufferHours * 60 * MINUTE;
    for (const [a,b] of windows) {
      const slotStart = Math.ceil(a / 30) * 30;
      const available = Math.floor((Math.min(b, (cutoff - dayStart) / MINUTE) - slotStart) / 30) * 30;
      const duration = Math.min(available, Math.max(min, Math.min(60, max)));
      if (duration < min) continue;
      const session: StudySession = { id: `${prefix}${task.id}`, taskId: task.id, title: task.title, start: asMalaysiaIso(dayStart + slotStart * MINUTE), end: asMalaysiaIso(dayStart + (slotStart + duration) * MINUTE) };
      if (!validateStudySessions([session], tasks, busy, existing, asMalaysiaIso(now.getTime())).length) return { changeId: change.id, courseCode: previous.courseCode, session };
    }
  }
  return null;
}
