import { addDays, dateLabel, isTime, toMinutes } from "../events/checks.ts";
import { busyOn, type Busy, type FitSources } from "../eventfit/check.ts";
import { freeIntervalsOn } from "../goals/plan.ts";
import { DEFAULT_PREFERENCES, type Preferences } from "../goals/types.ts";
import { isDate } from "../library/policy.ts";
import type { StudySession } from "../planning.ts";
import { DEMO_NOW, timeOf } from "../time.ts";
import type { EntryDraft } from "./entries.ts";

/**
 * What a new calendar entry runs into. One overlap check for the whole app: it reads the same list of busy
 * things the event check uses, so the agent's answer, the card and the editor cannot disagree.
 */

export type Slot = { date: string; start: string; end: string };
export type EntryAssessment = {
  /** free: nothing in the way. tight: nothing overlaps but something is right next to it. clash: it overlaps a class, exam, booking or plan. */
  verdict: "free" | "tight" | "clash" | "incomplete" | "past";
  /** Classes, exams, library bookings and plans it overlaps. Study sessions are listed under `displaces` instead. */
  clashes: Busy[];
  /** Saved study sessions it would sit on. They can be moved with one approval. */
  displaces: StudySession[];
  nearby: string[];
  /** Up to three nearest free slots of the same length, each one checked. */
  alternatives: Slot[];
  headline: string;
};

const NEAR = 30;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function assessEntry(draft: Pick<EntryDraft, "date" | "start" | "end" | "id">, sources: FitSources, prefs: Preferences = DEFAULT_PREFERENCES, now: Date = DEMO_NOW): EntryAssessment {
  const none = { clashes: [], displaces: [], nearby: [], alternatives: [] };
  if (!isDate(draft.date) || !isTime(draft.start) || !isTime(draft.end) || toMinutes(draft.end) <= toMinutes(draft.start)) {
    return { verdict: "incomplete", ...none, headline: "Add the date, start and end to check it against your week." };
  }
  const a = toMinutes(draft.start);
  const b = toMinutes(draft.end);
  if (new Date(`${draft.date}T${draft.end}:00+08:00`) <= now) return { verdict: "past", ...none, headline: `That time has already passed on ${dateLabel(draft.date)}.` };

  const schedule = draft.id ? { ...sources, personalEvents: sources.personalEvents?.filter(e => e.id !== draft.id) } : sources;
  const day = busyOn(draft.date, schedule);
  const hits = day.filter((x) => toMinutes(x.start) < b && a < toMinutes(x.end));
  const clashes = hits.filter((x) => x.kind !== "study");
  const displaced = hits.filter((x) => x.kind === "study");
  const displaces = (sources.studySessions ?? []).filter((s) => s.start.slice(0, 10) === draft.date && toMinutes(s.start.slice(11, 16)) < b && a < toMinutes(s.end.slice(11, 16)));
  const nearby: string[] = [];
  for (const x of day) {
    if (hits.includes(x)) continue;
    const before = a - toMinutes(x.end);
    const after = toMinutes(x.start) - b;
    if (before >= 0 && before <= NEAR) nearby.push(`Straight after ${x.label.split(",")[0]}, which ends at ${x.end}.`);
    else if (after >= 0 && after <= NEAR) nearby.push(`Right before ${x.label.split(",")[0]} at ${x.start}.`);
  }
  const verdict: EntryAssessment["verdict"] = clashes.length || displaced.length ? "clash" : nearby.length ? "tight" : "free";

  const alternatives: Slot[] = [];
  if (verdict === "clash") {
    const length = b - a;
    const today = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
    const nowMin = Math.ceil((Number(timeOf(now).slice(0, 2)) * 60 + Number(timeOf(now).slice(3, 5))) / 30) * 30;
    for (let i = 0; i < 3 && alternatives.length < 3; i++) {
      const date = addDays(draft.date, i);
      if (date < today) continue;
      const slots: Slot[] = [];
      for (const [s, e] of freeIntervalsOn(date, prefs, schedule, date === today ? nowMin : 0)) {
        for (let start = Math.ceil(s / 30) * 30; start + length <= e; start += 30) slots.push({ date, start: hhmm(start), end: hhmm(start + length) });
      }
      // nearest to the time the student asked for first
      slots.sort((x, y) => Math.abs(toMinutes(x.start) - a) - Math.abs(toMinutes(y.start) - a));
      for (const slot of slots) {
        if (alternatives.length >= 3) break;
        if (alternatives.some((o) => o.date === slot.date && Math.abs(toMinutes(o.start) - toMinutes(slot.start)) < length)) continue;
        alternatives.push(slot);
      }
    }
  }
  const first = clashes[0] ?? displaced[0];
  const headline = verdict === "clash"
    ? `It clashes with ${first.label.split(",")[0]} (${first.start} to ${first.end})${hits.length > 1 ? ` and ${hits.length - 1} more` : ""}.`
    : verdict === "tight" ? `You are free ${dateLabel(draft.date)}, ${draft.start} to ${draft.end}, but ${nearby[0].charAt(0).toLowerCase()}${nearby[0].slice(1)}`
      : `You are free ${dateLabel(draft.date)}, ${draft.start} to ${draft.end}. Nothing clashes.`;
  return { verdict, clashes, displaces, nearby, alternatives, headline };
}
