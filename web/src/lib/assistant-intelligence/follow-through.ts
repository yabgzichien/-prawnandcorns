import type { Assignment } from "../data/academics.ts";
import type { StudySession } from "../planning.ts";
import type { Notification, NotifStore } from "../notifications.ts";
import { DEMO_NOW, dateShort, dayShort, timeOf } from "../time.ts";

export const ASSIGNMENT_WATCH_KEY = "compass:assignment-watch:v1";
export type AssignmentOutcome = { state: "unavailable" | "needs-plan" | "planned" | "marked-done" | "submitted" | "overdue"; label: string; detail: string };
export type AssignmentWatch = { assignmentId: string; startedAt: string; lastState: AssignmentOutcome["state"]; revision: number; noticeAt?: string };

export function assignmentOutcome(task: Assignment | undefined, sessions: readonly StudySession[], submitted: readonly string[], now = DEMO_NOW): AssignmentOutcome {
  if (!task) return { state: "unavailable", label: "Awaiting source", detail: "The assignment is not currently available. No completion is assumed." };
  if (task.status === "submitted") return { state: "submitted", label: "Submission recorded", detail: "The fictional Moodle source marks this assignment submitted." };
  if (submitted.includes(task.id)) return { state: "marked-done", label: "Marked done locally", detail: "Your local checklist is complete. Moodle submission is not confirmed." };
  if (Date.parse(task.due) <= +now) return { state: "overdue", label: "Deadline passed", detail: "No submission is recorded by the fictional source." };
  const planned = sessions.some(s => s.taskId === task.id && Date.parse(s.end) > +now && Date.parse(s.end) <= Date.parse(task.due));
  return planned ? { state: "planned", label: "Study time planned", detail: "A study session is scheduled before the deadline. Submission is still open." } : { state: "needs-plan", label: "Needs study time", detail: "No upcoming study session is recorded before the deadline." };
}

const STATES = new Set(["unavailable","needs-plan","planned","marked-done","submitted","overdue"]);
const validDate = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
export function parseWatches(raw: string): AssignmentWatch[] {
  try {
    const items: unknown = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    const valid = items.filter((v): v is AssignmentWatch => v && typeof v.assignmentId === "string" && v.assignmentId.length <= 80 && validDate(v.startedAt) && STATES.has(v.lastState) && Number.isSafeInteger(v.revision) && v.revision >= 0);
    return [...new Map(valid.map(v => [v.assignmentId, { assignmentId: v.assignmentId, startedAt: v.startedAt, lastState: v.lastState, revision: v.revision, ...(validDate(v.noticeAt) ? { noticeAt: v.noticeAt } : {}) }])).values()].slice(0, 20);
  } catch { return []; }
}

type WatchInput = { watches: readonly AssignmentWatch[]; assignments: readonly Assignment[]; studySessions: readonly StudySession[]; submitted: readonly string[]; observedAt: string };

export function reconcileWatches(input: WatchInput): AssignmentWatch[] {
  return input.watches.map(w => {
    const task = input.assignments.find(a => a.id === w.assignmentId);
    if (!task) return w;
    const outcome = assignmentOutcome(task, input.studySessions, input.submitted);
    if (outcome.state === w.lastState) return w;
    // Quietly record a study plan, but resume attention if that plan later disappears.
    return { ...w, lastState: outcome.state, revision: w.revision + 1, noticeAt: outcome.state === "planned" ? undefined : input.observedAt };
  });
}

export function watchNotifications(input: WatchInput & { store: NotifStore }): Notification[] {
  return input.watches.flatMap(w => {
    const task = input.assignments.find(a => a.id === w.assignmentId);
    if (!task || !w.noticeAt) return [];
    const outcome = assignmentOutcome(task, input.studySessions, input.submitted);
    if (outcome.state !== w.lastState || outcome.state === "planned") return [];
    const key = "watch:" + task.id + ":" + w.startedAt + ":" + w.revision;
    const due = new Date(task.due);
    return [{ key, icon: "deadline", source: "Compass follow-up", text: task.title + ": " + outcome.detail + (outcome.state === "needs-plan" || outcome.state === "overdue" ? " Deadline " + dayShort(due) + " " + dateShort(due) + ", " + timeOf(due) + "." : ""), at: input.store[key]?.at ?? w.noticeAt, href: "/assignments", action: outcome.state === "needs-plan" || outcome.state === "overdue", review: false, watchAssignmentId: task.id } satisfies Notification];
  });
}
