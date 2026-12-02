import type { DailyBriefing } from "./briefing.ts";
import { commitments, freeWindowsBetween, type IntelligenceContext } from "./intelligence.ts";
import type { Preferences } from "./goals/types.ts";
import { ymd } from "./library/policy.ts";
import { asMalaysiaIso, type BusyBlock, type StudySession } from "./planning.ts";
import { DEMO_NOW } from "./time.ts";

const MINUTE = 60_000;
export type TodayPlanSegment = { kind: "study" | "free" | "buffer"; start: string; end: string; minutes: number };
export type TodayPlan = { session: StudySession; segments: TodayPlanSegment[]; blocked: BusyBlock[] };

/** One optional focus block, not an estimate of how much work the assignment requires. */
export function suggestTodayPlan(briefing: DailyBriefing, context: IntelligenceContext, prefs: Preferences): TodayPlan | null {
  const now = context.now ?? DEMO_NOW;
  const date = ymd(now.getTime());
  const task = context.assignments.find((a) => a.id === briefing.urgentTask?.id);
  if (!task || task.status === "overdue" || task.status === "submitted" || context.submitted.includes(task.id) || briefing.metrics.conflictsCount > 0) return null;
  if (context.studySessions.some((s) => s.taskId === task.id && ymd(Date.parse(s.start)) === date)) return null;
  if (context.studySessions.length >= 50) return null;
  const at = (time: string) => Date.parse(`${date}T${time}:00+08:00`);
  const day = (new Date(now.getTime() + 8 * 3600_000).getUTCDay() + 6) % 7;
  const scheduled = commitments(context);
  const blocked: BusyBlock[] = [
    ...scheduled,
    ...prefs.protectedBlocks.filter((b) => b.days.includes(day)).map((b) => ({ label: b.label, start: asMalaysiaIso(at(b.start)), end: asMalaysiaIso(at(b.end)) })),
  ];
  const start = Math.max(Math.ceil(now.getTime() / MINUTE) * MINUTE, at("09:00"), at(prefs.studyWindow.start));
  const end = Math.min(at("21:00"), at(prefs.studyWindow.end));
  const latestStudyEnd = Date.parse(task.due) - prefs.bufferHours * 60 * MINUTE;
  const min = Math.max(30, prefs.blockMinutes.min);
  if (!Number.isFinite(latestStudyEnd)) return null;
  const windows = freeWindowsBetween(blocked, start, end, min);
  for (const w of windows) {
    const next = scheduled.find((b) => Date.parse(b.start) === w.endMs);
    // Preserve the existing departure estimate when available. Otherwise keep a small,
    // explicitly provisional transition allowance, not a claim about walking time.
    const departure = next && briefing.nextCommitment?.start === next.start.slice(11, 16) ? briefing.nextCommitment.departure : undefined;
    const buffer = next ? Math.max(10, departure ? departure.walkMinutes + 5 : 0) : 0;
    const available = Math.floor((Math.min(w.endMs - buffer * MINUTE, latestStudyEnd) - w.startMs) / MINUTE);
    const study = Math.min(Math.max(60, min), prefs.blockMinutes.max, 180, available);
    if (study < min) continue;
    const studyEnd = w.startMs + study * MINUTE;
    // Do not imply the entire evening is a recommended break: show at most the first
    // 30 minutes of unallocated time unless a nearby commitment bounds the gap.
    const displayEnd = next ? w.endMs : Math.min(w.endMs, studyEnd + 30 * MINUTE);
    const freeEnd = displayEnd - buffer * MINUTE;
    const segments: TodayPlanSegment[] = [];
    const add = (kind: TodayPlanSegment["kind"], a: number, b: number) => {
      if (b > a) segments.push({ kind, start: asMalaysiaIso(a), end: asMalaysiaIso(b), minutes: Math.round((b - a) / MINUTE) });
    };
    add("study", w.startMs, studyEnd);
    add("free", studyEnd, freeEnd);
    add("buffer", freeEnd, displayEnd);
    const session: StudySession = { id: `today-${task.id}-${date}-${w.start.slice(11, 16)}-${study}`, taskId: task.id, title: task.title, start: w.start, end: asMalaysiaIso(studyEnd) };
    return { session, segments, blocked };
  }
  return null;
}
