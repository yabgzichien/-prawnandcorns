import { ASSIGNMENTS, COURSES, type Assignment } from "../data/academics.ts";
import { EXAMS } from "../calendar/semester.ts";
import { addDays, dateLabel, isTime, toMinutes, weekdayOf } from "../events/checks.ts";
import { parseDate, parseTimes } from "../events/request.ts";
import { checkEventFit, type FitSources } from "../eventfit/check.ts";
import { freeIntervalsOn } from "../goals/plan.ts";
import { DEFAULT_PREFERENCES, type Goal, type Preferences } from "../goals/types.ts";
import { isDate, ymd } from "../library/policy.ts";
import { DEMO_NOW, timeOf } from "../time.ts";
import { traceCheck, traceConstraint, traceDecision, traceRead, type TraceStep } from "../trace.ts";
import { ADVICE_POLICY as P } from "./policy.ts";

/**
 * "Should I join the committee?" Plain code decides the verdict from numbers it shows: how many hours of work
 * the student already owes each week, how much free time is left, and what the commitment adds. A model may
 * explain the result in a sentence or two. It cannot change it.
 */

export type CommitmentRequest = {
  isQuestion: boolean;
  title: string;
  /** A dated meeting or event, when the student named one. */
  date: string;
  start: string;
  end: string;
  hoursPerWeek: number;
  hoursAssumed: boolean;
  weeks: number;
  assumptions: string[];
};

const ASK = /\b(should i|is it (?:a )?(?:good|bad|smart|wise|worth(?:while)?) (?:idea|it)|good idea|worth (?:it|joining|doing)|can i (?:handle|manage|cope with|take on|fit)|would it be (?:ok|okay|too much)|am i able to|do you think i should|thinking (?:of|about)|what if i)\b/;
const ROLE = /\b(committee|become|take on|run for|volunteer|treasurer|president|secretary|exco|organi[sz]er|part-?time|apply (?:for|to)|sign up|member of|member for)\b/;
const TIGHT = (s: string) => s.replace(/\s+/g, " ").trim();
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function parseCommitmentQuestion(text: string, now: Date = DEMO_NOW, options: { force?: boolean } = {}): CommitmentRequest {
  const raw = text.slice(0, 600);
  const t = raw.toLowerCase();
  const empty: CommitmentRequest = { isQuestion: false, title: "", date: "", start: "", end: "", hoursPerWeek: 0, hoursAssumed: false, weeks: 0, assumptions: [] };
  // A model that already decided this is a commitment question may pass it on in looser words.
  if (!options.force && (!ASK.test(t) || !ROLE.test(t))) return empty;

  const named = raw.match(/\b(?:committee|member|organi[sz]er|volunteer)\s+(?:for|of|in|at|with)\s+(?:the\s+)?(.+?)(?=\s+(?:on|at|from|that|which|because|and|so)\b|[?.,;]|$)/i)
    ?? raw.match(/\b(?:join|become|take on|run for|volunteer for|apply (?:for|to))\s+(?:the\s+|a\s+|an\s+)?(.+?)(?=\s+(?:on|at|from|that|which|because|and|so|every|each|for|during)\b|[?.,;]|$)/i);
  let title = TIGHT(named?.[1] ?? "").replace(/^(committee|member)\b\s*/i, "");
  if (!title || /^(a\s+)?(committee|member)$/i.test(title)) title = "this commitment";
  const date = parseDate(t, now);
  const range = parseTimes(t);
  const weekly = t.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\s*(?:a|per|each|\/)\s*week\b/);
  const assumptions: string[] = [];
  let hoursPerWeek = 0;
  let hoursAssumed = false;
  if (weekly) hoursPerWeek = Math.min(40, Number(weekly[1]));
  else if (/\bevery\b/.test(t) && range.start && range.end) hoursPerWeek = Math.round(((toMinutes(range.end) - toMinutes(range.start)) / 60) * 2) / 2;
  if (!hoursPerWeek) {
    hoursPerWeek = P.defaultHoursPerWeek;
    hoursAssumed = true;
    assumptions.push(`You did not say how long it takes, so I assumed ${P.defaultHoursPerWeek} hours a week. Change it below if that is wrong.`);
  }
  const today = ymd(now.getTime());
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  let weeks: number = P.defaultWeeks;
  if (isDate(date) && date >= today) {
    const index = Math.floor((Date.parse(`${date}T12:00:00+08:00`) - Date.parse(`${monday}T12:00:00+08:00`)) / (7 * 86_400_000));
    weeks = Math.min(P.maxWeeks, Math.max(2, index + 1));
  }
  return { isQuestion: true, title: cap(title), date: isDate(date) ? date : "", start: isTime(range.start) ? range.start : "", end: isTime(range.end) ? range.end : "", hoursPerWeek, hoursAssumed, weeks, assumptions };
}

export type WeekLoad = { start: string; label: string; freeHours: number; owedHours: number; slackBefore: number; slackAfter: number };
export type CommitmentVerdict = "fits" | "trade-offs" | "overloaded";
export type CommitmentAssessment = {
  verdict: CommitmentVerdict;
  weeks: WeekLoad[];
  collisions: string[];
  pressure: string[];
  protectedHit: string[];
  reasons: string[];
  assumptions: string[];
  trace: TraceStep[];
};

const half = (n: number) => Math.round(n * 2) / 2;

export type AssessInput = {
  request: CommitmentRequest;
  sources: FitSources;
  prefs?: Preferences;
  goals?: readonly Goal[];
  assignments?: readonly Assignment[];
  submitted?: readonly string[];
  now?: Date;
};

export function assessCommitment(input: AssessInput): CommitmentAssessment {
  const { request } = input;
  const prefs = input.prefs ?? DEFAULT_PREFERENCES;
  const now = input.now ?? DEMO_NOW;
  const assignments = input.assignments ?? ASSIGNMENTS;
  const submitted = new Set(input.submitted ?? []);
  const today = ymd(now.getTime());
  const monday = addDays(today, -((weekdayOf(today) + 6) % 7));
  const nowMin = Math.ceil((Number(timeOf(now).slice(0, 2)) * 60 + Number(timeOf(now).slice(3, 5))) / 30) * 30;
  // Saved study sessions are how owed work gets done, so they are not taken away from free time as well.
  const sources: FitSources = { ...input.sources, studySessions: [] };
  const weeks: WeekLoad[] = [];
  const weekCount = Math.max(1, Math.min(P.maxWeeks, request.weeks || P.defaultWeeks));

  for (let i = 0; i < weekCount; i++) {
    const start = addDays(monday, i * 7);
    const end = addDays(start, 6);
    let freeMin = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      if (date < today) continue;
      const total = freeIntervalsOn(date, prefs, sources, date === today ? nowMin : 0).reduce((n, [s, e]) => n + (e - s), 0);
      const reserve = date === today ? P.reservedMinutesPerDay * Math.max(0, 21 * 60 - Math.max(nowMin, 9 * 60)) / (12 * 60) : P.reservedMinutesPerDay;
      freeMin += Math.max(0, total - reserve);
    }
    let owed = COURSES.reduce((n, course) => n + course.credits, 0) * P.selfStudyHoursPerCredit;
    for (const a of assignments) {
      if (a.status === "submitted" || a.status === "overdue" || submitted.has(a.id)) continue;
      const due = ymd(Date.parse(a.due));
      if (due >= start && due <= end && Date.parse(a.due) > now.getTime()) owed += Math.min(P.maxHoursPerAssignment, Math.ceil(a.weight * P.hoursPerWeightPercent));
    }
    for (const g of input.goals ?? []) {
      const due = ymd(Date.parse(g.deadline));
      if (due >= start && due <= end && Date.parse(g.deadline) > now.getTime()) owed += g.effortMinutes / 60;
    }
    for (const e of EXAMS) {
      if (Date.parse(e.end) <= now.getTime()) continue;
      const startsIn = (Date.parse(`${ymd(Date.parse(e.start))}T00:00:00+08:00`) - Date.parse(`${start}T00:00:00+08:00`)) / 86_400_000;
      if (startsIn >= 0 && startsIn < P.examPrepWeeks * 7) owed += P.examPrepHoursPerWeek;
    }
    const free = freeMin / 60;
    weeks.push({ start, label: `Week of ${dateLabel(start)}`, freeHours: half(free), owedHours: half(owed), slackBefore: half(free - owed), slackAfter: half(free - owed - request.hoursPerWeek) });
  }

  const collisions: string[] = [];
  const pressure: string[] = [];
  const protectedHit: string[] = [];
  if (request.date && isTime(request.start) && isTime(request.end)) {
    const fit = checkEventFit({ date: request.date, start: request.start, end: request.end }, { ...input.sources, now });
    for (const c of fit.clashes) if (c.kind === "class" || c.kind === "exam" || c.kind === "booking") collisions.push(`${dateLabel(request.date)}, ${request.start} to ${request.end} overlaps ${c.label.split(",")[0]} (${c.start} to ${c.end}).`);
    for (const w of fit.warnings) pressure.push(w.text);
    for (const p of prefs.protectedBlocks) {
      const day = (weekdayOf(request.date) + 6) % 7;
      if (p.days.includes(day) && toMinutes(p.start) < toMinutes(request.end) && toMinutes(request.start) < toMinutes(p.end)) protectedHit.push(`It overlaps your ${p.label} (${p.start} to ${p.end}).`);
    }
  }

  const minAfter = Math.min(...weeks.map((w) => w.slackAfter));
  const tight = weeks.filter((w) => w.slackAfter < P.comfortableSlackHours);
  const verdict: CommitmentVerdict = collisions.length || minAfter < 0 ? "overloaded" : tight.length || pressure.length || protectedHit.length ? "trade-offs" : "fits";

  const reasons: string[] = [];
  for (const c of collisions) reasons.push(c);
  const worst = weeks.reduce((a, b) => (b.slackAfter < a.slackAfter ? b : a));
  reasons.push(`${worst.label} is the heaviest: ${worst.freeHours} free hours, ${worst.owedHours} hours of work owed, so ${worst.slackAfter} hours would be left after adding ${request.hoursPerWeek} hours for this.`);
  if (minAfter < 0) reasons.push(`In ${weeks.filter((w) => w.slackAfter < 0).length} of ${weeks.length} weeks you would be over by more than you have free.`);
  else if (tight.length) reasons.push(`${tight.length} of ${weeks.length} weeks would have under ${P.comfortableSlackHours} hours to spare.`);
  for (const x of pressure) reasons.push(x);
  for (const x of protectedHit) reasons.push(x);
  if (verdict === "fits") reasons.push(`Every week keeps at least ${P.comfortableSlackHours} hours to spare.`);

  const trace: TraceStep[] = [
    traceRead(`Read your classes, exams and plans for ${weeks.length} weeks from ${dateLabel(monday)}.`, "your timetable and plans"),
    traceRead(`Worked out the work you owe each week: regular study for ${COURSES.reduce((n, course) => n + course.credits, 0)} credits plus ${assignments.filter((a) => a.status !== "submitted").length} open assignments, your goals and ${EXAMS.filter((e) => Date.parse(e.end) > now.getTime()).length} upcoming exams.`, "Moodle and the exam timetable"),
    traceConstraint(`Added ${request.hoursPerWeek} hours a week${request.hoursAssumed ? " (an assumption)" : ""} for ${request.title}.`),
    traceCheck(request.date ? `Checked the meeting on ${dateLabel(request.date)} against classes, exams and bookings: ${collisions.length} clash${collisions.length === 1 ? "" : "es"}.` : "No meeting date was given, so only the weekly load was checked."),
    traceDecision(`Verdict ${verdict === "trade-offs" ? "fits with trade-offs" : verdict}, from the tightest week leaving ${minAfter} hours. This is a demo rule.`),
  ];
  return { verdict, weeks, collisions, pressure, protectedHit, reasons, assumptions: request.assumptions, trace };
}
