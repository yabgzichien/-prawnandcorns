import { sessionDate, type ClassSession } from "../data/academics.ts";
import type { FitSources } from "../eventfit/check.ts";
import { estimateWalk } from "../intelligence.ts";
import { isDate, SLOTS, slotWindow } from "../library/policy.ts";
import type { Change } from "../sync/types.ts";
import { DEMO_NOW, dateShort, dayShort, timeOf } from "../time.ts";

export type RippleImpact = {
  kind: "study" | "booking" | "event" | "travel" | "deadline";
  targetId: string;
  changeId: string;
  title: string;
  detail: string;
  assignmentId?: string;
  attention: boolean;
};

const overlap = (a: { start: string; end: string }, b: { start: number; end: number }) =>
  Date.parse(a.start) < b.end && b.start < Date.parse(a.end);
const windowOf = (c: ClassSession) => { const t = sessionDate(c); return { start: +t.start, end: +t.end }; };
const when = (iso: string) => { const d = new Date(iso); return dayShort(d) + " " + dateShort(d) + ", " + timeOf(d); };
const rawId = (change: Change) => change.itemId.split(":").slice(2).join(":");

/** Only impacts attributable to a fresh change. All calculations are read-only.
 * A finding is not a promise that the planner can repair it. */
export function rippleImpacts(changes: readonly Change[], sources: FitSources, submitted: readonly string[] = []): RippleImpact[] {
  const now = +(sources.now ?? DEMO_NOW);
  const out = new Map<string, RippleImpact>();
  const add = (impact: RippleImpact) => {
    const key = impact.kind + ":" + impact.targetId;
    if (!out.has(key)) out.set(key, impact);
  };
  for (const change of changes) {
    const item = change.item;
    if (change.type === "removed") continue;
    if (item.kind === "class" && change.system === "ac") {
      const cls = sources.thisWeek?.find(c => c.id === rawId(change));
      if (!cls || cls.status === "cancelled") continue;
      const w = windowOf(cls);
      if (w.end <= now) continue;
      const before = change.before?.kind === "class" && change.before.status !== "cancelled" ? windowOf({ ...cls, day: change.before.day, start: change.before.start, end: change.before.end }) : null;
      const newlyOverlaps = (s: { start: string; end: string }) => Date.parse(s.end) > now && overlap(s, w) && (!before || !overlap(s, before));
      for (const s of sources.studySessions ?? []) {
        if (!newlyOverlaps(s)) continue;
        const task = sources.assignments?.find(a => a.id === s.taskId && a.status !== "submitted" && !submitted.includes(a.id));
        add({ kind: "study", targetId: s.id, changeId: change.id, title: s.title, detail: item.courseCode + " overlaps this study session." + (task ? " Due " + when(task.due) + "." : ""), assignmentId: task?.id, attention: true });
      }
      for (const e of sources.personalEvents ?? []) if (newlyOverlaps(e))
        add({ kind: "event", targetId: e.id, changeId: change.id, title: e.title, detail: item.courseCode + " overlaps your personal event. Review your options.", attention: true });
      for (const b of sources.bookings ?? []) {
        if (!isDate(b.date) || !SLOTS[b.slot] || !newlyOverlaps(slotWindow(b.date, b.slot))) continue;
        add({ kind: "booking", targetId: b.id, changeId: change.id, title: "Library reservation", detail: item.courseCode + " overlaps your room reservation. Review it before cancelling or rebooking.", attention: true });
      }
      if (change.before?.kind === "class" && change.before.room !== cls.room) {
        const previous = (sources.thisWeek ?? []).filter(c => c.id !== cls.id && c.status !== "cancelled" && c.day === cls.day && windowOf(c).end <= w.start).sort((a,b) => windowOf(b).end - windowOf(a).end)[0];
        const walk = previous ? estimateWalk(previous.room, cls.room) : null;
        const gap = previous ? Math.floor((w.start - windowOf(previous).end) / 60000) : null;
        add({ kind: "travel", targetId: cls.id, changeId: change.id, title: "Classroom changed to " + cls.room, detail: walk !== null && gap !== null ? "Estimated walk from " + previous!.room + ": " + walk + " min; " + gap + " min between classes. Check the route." : "Check the new room before leaving. Walking time is not known.", attention: walk !== null && gap !== null && walk > gap });
      }
    }
    if (item.kind === "deadline" && change.system === "moodle") {
      const task = sources.assignments?.find(a => a.id === rawId(change));
      if (!task || item.submitted || task.status === "submitted" || submitted.includes(task.id)) continue;
      const previous = change.before?.kind === "deadline" ? change.before.due : undefined;
      if (change.type === "changed" && (!previous || previous === task.due)) continue;
      const affected = (sources.studySessions ?? []).filter(s => s.taskId === task.id && Date.parse(s.end) > now && Date.parse(s.end) > Date.parse(task.due));
      add({ kind: "deadline", targetId: task.id, assignmentId: task.id, changeId: change.id, title: task.title, detail: previous ? "Deadline moved from " + when(previous) + " to " + when(task.due) + "." + (affected.length ? " " + affected.length + " planned session(s) end after the new deadline." : "") : "New assignment due " + when(task.due) + ".", attention: affected.length > 0 || Date.parse(task.due) - now <= 48 * 3600000 });
    }
  }
  return [...out.values()].sort((a,b) => Number(b.attention)-Number(a.attention)).slice(0, 24);
}
