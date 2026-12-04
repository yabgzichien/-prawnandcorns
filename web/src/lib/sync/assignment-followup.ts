import type { Assignment } from "../data/academics.ts";
import type { StudySession } from "../planning.ts";
import type { Notification, NotifStore } from "../notifications.ts";
import { DEMO_NOW, dateShort, dayShort, timeOf } from "../time.ts";
import type { Change } from "./types.ts";

export const DEMO_FOLLOWUP_KEY = "compass:demo-followup:v1";
export function parseDemoFollowup(raw: string): string | undefined {
  try { const v: unknown = JSON.parse(raw); return typeof v === "string" && v.length <= 300 ? v : undefined; } catch { return undefined; }
}

export const FOLLOW_UP_AFTER_MS = 24 * 60 * 60_000;

/** An independent, one-time follow-up for a previously discovered assignment. */
export function assignmentFollowUps(input: {
  changes: readonly Change[]; assignments: readonly Assignment[]; submitted: readonly string[];
  studySessions: readonly StudySession[]; store: NotifStore; observedAt: string; academicNow?: Date; demoElapsedChangeId?: string;
}): Notification[] {
  const academicNow = (input.academicNow ?? DEMO_NOW).getTime();
  const observed = Date.parse(input.observedAt);
  const out = new Map<string, Notification>();
  for (const change of input.changes) {
    if (change.type !== "added" || change.system !== "moodle" || change.item.kind !== "deadline") continue;
    const id = change.itemId.replace(/^moodle:deadline:/, "");
    const task = input.assignments.find(a => a.id === id);
    if (!task || !["todo", "progress"].includes(task.status) || input.submitted.includes(id)) continue;
    const due = Date.parse(task.due);
    if (!(due > academicNow)) continue;
    if (input.studySessions.some(s => s.taskId === id && Date.parse(s.end) > academicNow && Date.parse(s.end) <= due)) continue;
    const first = Date.parse(input.store[`chg:${change.id}`]?.at ?? "");
    const simulated = id === "a7" && input.demoElapsedChangeId === change.id && Number.isFinite(first);
    if (!simulated && !(observed - first >= FOLLOW_UP_AFTER_MS)) continue;
    const key = `followup:assignment:${change.id}`;
    const date = new Date(due);
    out.set(key, { key, icon: "deadline", source: "Compass follow-up", text: `You have no upcoming study session for ${task.title} in Compass yet. It is due ${dayShort(date)} ${dateShort(date)}, ${timeOf(date)} MYT. Would you like to review your study time?${simulated ? " (Demo: 24 hours simulated.)" : ""}`, at: input.store[key]?.at ?? input.observedAt, href: "/assignments", action: true, review: false, assignmentChangeId: change.id });
  }
  return [...out.values()];
}
