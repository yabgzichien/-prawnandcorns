import { addDays, dateLabel, toMinutes, weekdayOf } from "../events/checks.ts";
import { busyOn, type Busy, type FitSources } from "../eventfit/check.ts";
import { ymd } from "../library/policy.ts";
import { asMalaysiaIso, validateStudySessions, type BusyBlock, type StudySession } from "../planning.ts";
import { DEMO_NOW, timeOf } from "../time.ts";
import { traceCheck, traceConstraint, traceDecision, traceOption, traceRead, type TraceStep } from "../trace.ts";
import { DEFAULT_PREFERENCES, type Goal, type GoalPlan, type PlanOption, type Preferences, type SessionReason } from "./types.ts";

/**
 * Turns a goal, the student's routine and everything already in their week into a plan.
 * Plain code, no model: the same inputs always give the same plan, and every session is checked with the
 * same validator the Approve button uses, so a card can never show what the gate would refuse.
 */

const STEP = 30;
const HARD_START = 9 * 60;
const HARD_END = 21 * 60;
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const iso = (date: string, m: number) => `${date}T${hhmm(m)}:00+08:00`;
const mondayIndex = (date: string) => (weekdayOf(date) + 6) % 7;
const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export type Interval = [number, number];

/** What is left of a day's study window after everything already in it and the routine blocks. Minutes since midnight. */
export function freeIntervalsOn(date: string, prefs: Preferences, sources: FitSources, from = 0, until = 24 * 60): Interval[] {
  let free: Interval[] = [[Math.max(toMinutes(prefs.studyWindow.start), HARD_START, from), Math.min(toMinutes(prefs.studyWindow.end), HARD_END, until)]];
  const cut = (a: number, b: number) => {
    const next: Interval[] = [];
    for (const [s, e] of free) {
      if (b <= s || a >= e) { next.push([s, e]); continue; }
      if (a > s) next.push([s, a]);
      if (b < e) next.push([b, e]);
    }
    free = next;
  };
  for (const b of busyOn(date, sources)) cut(toMinutes(b.start), toMinutes(b.end));
  for (const p of prefs.protectedBlocks) if (p.days.includes(mondayIndex(date))) cut(toMinutes(p.start), toMinutes(p.end));
  return free.filter(([s, e]) => e - s >= STEP);
}

export function freeMinutesOn(date: string, prefs: Preferences, sources: FitSources): number {
  return freeIntervalsOn(date, prefs, sources).reduce((sum, [s, e]) => sum + (e - s), 0);
}

export type PlanGoalInput = { goal: Goal; prefs?: Preferences; sources: FitSources; now?: Date; /** Skip trying alternatives, used when this call is itself an alternative. */ skipOptions?: boolean };

const roundUp = (m: number) => Math.ceil(m / STEP) * STEP;

function place(goal: Goal, prefs: Preferences, sources: FitSources, now: Date) {
  const deadline = Date.parse(goal.deadline);
  const latestMs = deadline - prefs.bufferHours * 3_600_000;
  const today = ymd(now.getTime());
  const lastDate = ymd(latestMs);
  const latestMin = Number(timeOf(new Date(latestMs)).slice(0, 2)) * 60 + Number(timeOf(new Date(latestMs)).slice(3, 5));
  const nowMin = roundUp(Number(timeOf(now).slice(0, 2)) * 60 + Number(timeOf(now).slice(3, 5)));
  const dates: string[] = [];
  for (let d = today; d <= lastDate && dates.length < 60; d = addDays(d, 1)) dates.push(d);

  const free = new Map<string, Interval[]>();
  for (const d of dates) free.set(d, freeIntervalsOn(d, prefs, sources, d === today ? nowMin : 0, d === lastDate ? latestMin : 24 * 60));

  let remaining = goal.effortMinutes;
  const chosen: { date: string; start: number; end: number }[] = [];
  const { min, max } = prefs.blockMinutes;
  // Pass one gives each day at most one block, so work is spread out. Pass two fills in what is left.
  for (const pass of [1, 2]) {
    for (const d of dates) {
      let placedToday = 0;
      const intervals = free.get(d) ?? [];
      while (remaining > 0 && (pass === 2 || placedToday === 0)) {
        const need = Math.min(remaining, min);
        const idx = intervals.findIndex(([s, e]) => Math.floor((e - roundUp(s)) / STEP) * STEP >= need);
        if (idx < 0) break;
        const [s, e] = intervals[idx];
        const start = roundUp(s);
        const room = Math.floor((e - start) / STEP) * STEP;
        let block = Math.min(max, remaining, room);
        // never leave a stub shorter than the shortest useful block
        const left = remaining - block;
        if (left > 0 && left < min) block = remaining <= room && remaining <= max ? remaining : Math.max(need, remaining - min);
        if (block !== remaining) block = Math.floor(block / STEP) * STEP;
        if (block < STEP) break;
        chosen.push({ date: d, start, end: start + block });
        intervals.splice(idx, 1, ...(start + block < e ? [[start + block, e] as Interval] : []));
        if (start > s) intervals.splice(idx, 0, [s, start]);
        remaining -= block;
        placedToday++;
      }
    }
    if (remaining <= 0) break;
  }
  return { chosen, remaining, dates, latestMs };
}

function describe(date: string, start: number, end: number, day: Busy[], prefs: Preferences, deadline: number): string {
  const before = day.filter((b) => toMinutes(b.end) <= start).sort((a, b) => toMinutes(b.end) - toMinutes(a.end))[0];
  const where = before ? `free after ${before.label.split(",")[0]} ends at ${before.end}` : `inside your ${prefs.studyWindow.start} to ${prefs.studyWindow.end} study window`;
  const hours = Math.round((deadline - Date.parse(iso(date, end))) / 3_600_000);
  const lead = hours >= 48 ? `${Math.round(hours / 24)} days` : `${hours} hours`;
  const guard = prefs.protectedBlocks.filter((p) => p.days.includes(mondayIndex(date))).map((p) => p.label);
  return `${dateLabel(date)}, ${hhmm(start)} to ${hhmm(end)}: ${where}, ends ${lead} before the deadline${guard.length ? `, around your ${guard.join(" and ")}` : ""}.`;
}

export function planGoal(input: PlanGoalInput): GoalPlan {
  const { goal, sources } = input;
  const prefs = input.prefs ?? DEFAULT_PREFERENCES;
  const now = input.now ?? DEMO_NOW;
  const trace: TraceStep[] = [];
  const assumptions: string[] = [];
  const usingDefaults = JSON.stringify(prefs) === JSON.stringify(DEFAULT_PREFERENCES);
  if (usingDefaults) assumptions.push("You have not told me about a routine, so I used the default study window of 09:00 to 21:00 and kept nothing else free. Add a routine such as sports and I will plan around it.");

  const { chosen, dates, latestMs } = place(goal, prefs, sources, now);
  const latestEnd = asMalaysiaIso(Math.floor(latestMs / 60_000) * 60_000);
  trace.push(traceRead(`Read your classes, exams, saved study sessions, plans and library bookings for ${dates.length} day${dates.length === 1 ? "" : "s"} up to the deadline.`, "your timetable and plans"));
  trace.push(traceConstraint(`Study window ${prefs.studyWindow.start} to ${prefs.studyWindow.end}, blocks of ${prefs.blockMinutes.min} to ${prefs.blockMinutes.max} minutes, every session ending ${prefs.bufferHours} hour${prefs.bufferHours === 1 ? "" : "s"} before the deadline.`));
  const protectedKept = prefs.protectedBlocks.filter((p) => dates.some((d) => p.days.includes(mondayIndex(d)))).map((p) => `${p.label} (${p.days.map((d) => DAY_SHORT[d]).join(", ")} ${p.start} to ${p.end})`);
  for (const label of protectedKept) trace.push(traceConstraint(`Kept ${label} free.`, "your routine"));

  const task = { id: goal.id, title: goal.title, due: goal.deadline, status: "todo" as const, weight: 0 };
  const nowIso = `${ymd(now.getTime())}T${timeOf(now)}:00+08:00`;
  const sessions: StudySession[] = [];
  const rationale: SessionReason[] = [];
  let dropped = 0;
  for (const c of chosen) {
    const session: StudySession = { id: `${goal.id}-${c.date}-${hhmm(c.start).replace(":", "")}`, taskId: goal.id, title: goal.title, start: iso(c.date, c.start), end: iso(c.date, c.end) };
    const day = busyOn(c.date, sources);
    const blocks: BusyBlock[] = day.map((b) => ({ label: b.label, start: iso(c.date, toMinutes(b.start)), end: iso(c.date, toMinutes(b.end)) }));
    if (validateStudySessions([session], [task], blocks, [], nowIso).length) { dropped++; continue; }
    sessions.push(session);
    rationale.push({ sessionId: session.id, text: describe(c.date, c.start, c.end, day, prefs, Date.parse(goal.deadline)) });
  }
  sessions.sort((a, b) => a.start.localeCompare(b.start));
  const placed = sessions.reduce((sum, s) => sum + (Date.parse(s.end) - Date.parse(s.start)) / 60_000, 0);
  const shortfall = Math.max(0, goal.effortMinutes - placed);
  trace.push(traceDecision(shortfall === 0 ? `Placed ${placed} minutes in ${sessions.length} session${sessions.length === 1 ? "" : "s"}, spread over the days before the deadline.` : `Only ${placed} of ${goal.effortMinutes} minutes fit before ${hhmm(Number(timeOf(new Date(latestMs)).slice(0, 2)) * 60 + Number(timeOf(new Date(latestMs)).slice(3, 5)))} on ${dateLabel(ymd(latestMs))}.`));
  trace.push(traceCheck(`Ran every session through the same checks the Approve button uses${dropped ? ` and dropped ${dropped} that failed` : ": none failed"}.`));

  const options: PlanOption[] = [];
  if (shortfall > 0 && !input.skipOptions) {
    const tryPrefs = (id: string, label: string, p: Preferences) => {
      const r = planGoal({ goal, prefs: p, sources, now, skipOptions: true });
      if (r.shortfallMinutes === 0) { options.push({ id, label, prefs: p, placedMinutes: goal.effortMinutes }); trace.push(traceOption(`Tried "${label}": it fits.`)); }
    };
    if (prefs.bufferHours > 0) tryPrefs("no-buffer", `Use the last ${prefs.bufferHours} hour${prefs.bufferHours === 1 ? "" : "s"} before the deadline too`, { ...prefs, bufferHours: 0 });
    if (prefs.blockMinutes.min > 30) tryPrefs("short-blocks", "Allow shorter 30 minute blocks", { ...prefs, blockMinutes: { ...prefs.blockMinutes, min: 30 } });
    for (const p of prefs.protectedBlocks) tryPrefs(`release-${p.id}`, `Free up "${p.label}" for this goal`, { ...prefs, protectedBlocks: prefs.protectedBlocks.filter((x) => x.id !== p.id) });
    if (options.length === 0) trace.push(traceOption("No change to the buffer, block size or your routine makes it fit. A later deadline or less work is needed."));
  }
  return { sessions, rationale, feasible: shortfall === 0, shortfallMinutes: shortfall, protectedKept, options, assumptions, latestEnd, bufferHours: prefs.bufferHours, trace };
}
