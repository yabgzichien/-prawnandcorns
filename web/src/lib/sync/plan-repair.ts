import { sessionDate } from "../data/academics.ts";
import { planGoal } from "../goals/plan.ts";
import { asMalaysiaIso, validateStudySessions, type StudySession } from "../planning.ts";
import { classBlocksFrom, tasksFrom } from "../planning-demo.ts";
import { DEMO_NOW } from "../time.ts";
import type { Fix } from "../updates/types.ts";
import { assignmentBusyBlocks, type AssignmentPlanInput } from "./assignment-plan.ts";
import type { Change } from "./types.ts";

export type PlanRepair = { changeId: string; original: StudySession; reason: string; fix: Extract<Fix, { type: "move_study_session" }> | null };
const ms = Date.parse;
const overlaps = (s: StudySession, a: number, b: number) => ms(s.start) < b && a < ms(s.end);
const rawId = (id: string) => id.split(":").slice(2).join(":");

/** Only recommend repairs for a real new conflict, never simply because a deadline moved later. */
export function planRepairs(changes: readonly Change[], input: AssignmentPlanInput, now = DEMO_NOW): PlanRepair[] {
  const tasks = tasksFrom(input.assignments ?? [], input.submitted);
  const existing = [...(input.studySessions ?? [])];
  const result: PlanRepair[] = [];
  for (const s of existing) {
    const task = tasks.find(t => t.id === s.taskId);
    if (!task || task.status === "submitted" || ms(s.start) < now.getTime()) continue;
    const deadline = changes.find(c => c.system === "moodle" && c.type === "changed" && c.item.kind === "deadline" && rawId(c.itemId) === s.taskId && c.fields?.some(f => f.field === "due" && ms(f.from) >= ms(s.end) && ms(f.to) === ms(task.due) && ms(s.end) > ms(f.to)));
    const lesson = changes.find(c => {
      if (c.system !== "ac" || c.type === "removed" || c.item.kind !== "class" || c.item.status === "cancelled") return false;
      if (c.type === "changed" && !c.fields?.some(f => ["day", "start", "end", "status"].includes(f.field))) return false;
      const current = input.thisWeek?.find(x => x.id === rawId(c.itemId) && x.status !== "cancelled");
      if (!current) return false;
      const { start, end } = sessionDate(current);
      return overlaps(s, start.getTime(), end.getTime());
    });
    const change = deadline ?? lesson;
    if (!change) continue;
    const reason = deadline ? "Your saved study session ends after the new assignment deadline." : "A changed class overlaps your saved study session.";
    const duration = (ms(s.end) - ms(s.start)) / 60_000;
    let fix: PlanRepair["fix"] = null;
    if (duration >= 30 && duration <= 180 && duration % 30 === 0 && duration >= input.preferences.blockMinutes.min && duration <= input.preferences.blockMinutes.max && ms(task.due) > now.getTime()) {
      const others = existing.filter(x => x.id !== s.id);
      const plan = planGoal({ goal: { id: task.id, title: task.title, deadline: task.due, effortMinutes: duration, createdAt: asMalaysiaIso(now.getTime()) }, prefs: { ...input.preferences, blockMinutes: { min: duration, max: duration } }, sources: { ...input, studySessions: others }, now, skipOptions: true });
      const slot = plan.sessions[0];
      if (plan.feasible && plan.sessions.length === 1 && slot && !validateStudySessions([{ ...s, start: slot.start, end: slot.end }], tasks, [...classBlocksFrom(input.thisWeek ?? []), ...assignmentBusyBlocks(input)], others, asMalaysiaIso(now.getTime())).length) {
        fix = { id: `repair:${change.id}:${s.id}`, type: "move_study_session", sessionId: s.id, start: slot.start, end: slot.end, reason, source: deadline ? "Moodle" : "Academic Centre" };
        // Reserve the recommended time so repairs never propose overlapping replacements.
        existing[existing.findIndex(x => x.id === s.id)] = { ...s, start: slot.start, end: slot.end };
      }
    }
    result.push({ changeId: change.id, original: s, reason, fix });
  }
  return result;
}
