import { addDays, toMinutes } from "../events/checks.ts";
import type { FitSources } from "../eventfit/check.ts";
import { freeIntervalsOn } from "../goals/plan.ts";
import { DEFAULT_PREFERENCES, type Preferences } from "../goals/types.ts";
import type { StudySession, StudyTask } from "../planning.ts";
import { DEMO_NOW, timeOf } from "../time.ts";
import type { Fix } from "../updates/types.ts";
import type { EntryDraft } from "./entries.ts";

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * Where saved study sessions could go if a new entry takes their time. Each move keeps the session's length,
 * stays before the deadline of what it is for, avoids the new entry, classes, plans, bookings and the student's
 * routine, and stays away from the other sessions. They are proposals: the student approves, and the same
 * checks run again when they do.
 */
export function movesForDisplaced(entry: Pick<EntryDraft, "title" | "date" | "start" | "end">, displaced: readonly StudySession[], sources: FitSources, tasks: readonly StudyTask[], prefs: Preferences = DEFAULT_PREFERENCES, now: Date = DEMO_NOW): Fix[] {
  const moving = new Set(displaced.map((s) => s.id));
  let kept = (sources.studySessions ?? []).filter((s) => !moving.has(s.id));
  const entryEvent = { id: "draft-entry", title: entry.title || "New entry", start: `${entry.date}T${entry.start}:00+08:00`, end: `${entry.date}T${entry.end}:00+08:00` };
  const today = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const nowMin = Math.ceil((Number(timeOf(now).slice(0, 2)) * 60 + Number(timeOf(now).slice(3, 5))) / 30) * 30;
  const fixes: Fix[] = [];
  for (const session of [...displaced].sort((a, b) => a.start.localeCompare(b.start))) {
    const length = toMinutes(session.end.slice(11, 16)) - toMinutes(session.start.slice(11, 16));
    const task = tasks.find((t) => t.id === session.taskId);
    const wanted = toMinutes(session.start.slice(11, 16));
    const due = task ? Date.parse(task.due) : Infinity;
    let found: { date: string; start: number } | null = null;
    for (let i = 0; i <= 3 && !found; i++) {
      const date = addDays(session.start.slice(0, 10), i);
      if (date < today) continue;
      const slots: number[] = [];
      for (const [s, e] of freeIntervalsOn(date, prefs, { ...sources, studySessions: kept, personalEvents: [...(sources.personalEvents ?? []), entryEvent] }, date === today ? nowMin : 0)) {
        for (let start = Math.ceil(s / 30) * 30; start + length <= e; start += 30) {
          if (Date.parse(`${date}T${hhmm(start + length)}:00+08:00`) <= due) slots.push(start);
        }
      }
      slots.sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted));
      if (slots.length) found = { date, start: slots[0] };
    }
    if (!found) continue;
    const start = `${found.date}T${hhmm(found.start)}:00+08:00`;
    const end = `${found.date}T${hhmm(found.start + length)}:00+08:00`;
    fixes.push({ id: `move-${session.id}`, type: "move_study_session", sessionId: session.id, start, end, reason: `"${entry.title || "Your new entry"}" is at the same time as this session.`, source: "Compass planner" });
    kept = [...kept, { ...session, start, end }];
  }
  return fixes;
}
