import { COURSE_BY_ID, type Assignment } from "../data/academics.ts";
import { dateLabel, isTime } from "../events/checks.ts";
import { parseDate } from "../events/request.ts";
import { ymd } from "../library/policy.ts";
import { DEMO_NOW } from "../time.ts";
import { isMyIso } from "../updates/types.ts";
import { GOAL_LIMITS, type Goal } from "./types.ts";

/**
 * Reads "I need to finish my part of the group slides by Thursday, when should I work on it?" into a goal the
 * planner can use. Plain code. The student's own words are the backstop even when a model passes arguments.
 */

export type GoalReading = {
  isGoal: boolean;
  title: string;
  /** ISO 8601 with +08:00, or "" when no day was given. */
  deadline: string;
  /** Minutes of work, or 0 when the student did not say. */
  effortMinutes: number;
  assignmentId?: string;
  missing: ("deadline" | "effort")[];
  notes: string[];
};

const VERB = /\b(finish|finishing|complete|completing|write|writing|prepare|preparing|work on|working on|do my|get .{1,40} done|draft|revise|study for|hand in|submit|build|start on|wrap up|polish|practice|practise)\b/;
const ASK = /\b(when (?:should|can|do) i (?:work on|do|finish|start|study|get)|when should i|what time should i|help me (?:finish|get|plan|schedule)|how (?:should|do) i (?:plan|schedule|fit)|find (?:me )?time to|fit in time to|make time to|schedule time to)\b/;
const REMINDER = /^\s*(?:please\s+)?(?:remind me|add (?:a )?(?:to-?do|reminder)|note to self)\b/;
const WEEK_PLAN = /\b(plan (?:my|the|this|next) week|weekly plan|study plan for the week)\b/;
const DEADLINE_CUE = /\b(by|before|until|due|deadline|on)\b/;
const STOP = new Set(["my", "the", "our", "part", "of", "to", "for", "and", "this", "that", "with", "assignment", "work", "finish", "complete", "write", "do", "on", "by", "a", "an", "i", "need", "want", "have"]);

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));

function effortOf(t: string): number {
  if (/\bhalf (?:a|an) day\b/.test(t)) return 240;
  if (/\bhalf (?:an? )?hour\b/.test(t)) return 30;
  const hours = t.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const mins = t.match(/\b(\d{2,3})\s*(?:minutes?|mins?)\b/);
  let total = 0;
  if (hours) total += Math.round(Number(hours[1]) * 60);
  if (mins) total += Number(mins[1]);
  if (!total && /\b(?:an|one|1)\s+hour\b/.test(t)) total = 60;
  if (!total) return 0;
  return Math.min(GOAL_LIMITS.maxEffort, Math.max(GOAL_LIMITS.minEffort, Math.ceil(total / 30) * 30));
}

function timeOfDay(t: string): string {
  if (/\bnoon\b/.test(t)) return "12:00";
  if (/\bmidnight\b/.test(t)) return "23:59";
  const m = t.match(/\b(?:by|before|at|until)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) ?? t.match(/\b(?:by|before|at|until)\s+([01]?\d|2[0-3]):([0-5]\d)\b/)
    ?? t.match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|tonight)\s+(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (!m) return "";
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3] === "pm" && h < 12) h += 12;
  if (m[3] === "am" && h === 12) h = 0;
  const out = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  return isTime(out) ? out : "";
}

function matchAssignment(t: string, assignments: readonly Assignment[]): Assignment | undefined {
  const mine = words(t);
  let best: { a: Assignment; score: number } | undefined;
  for (const a of assignments) {
    if (a.status === "submitted") continue;
    const own = new Set([...words(a.title), COURSE_BY_ID[a.courseId]?.code.toLowerCase() ?? ""]);
    const score = mine.filter((w) => own.has(w)).length;
    if (score > 0 && (!best || score > best.score)) best = { a, score };
  }
  return best && best.score >= 1 ? best.a : undefined;
}

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function titleOf(raw: string, assignment?: Assignment): string {
  if (assignment) return /\bmy part\b/i.test(raw) ? `My part of ${assignment.title}` : assignment.title;
  const m = raw.match(/\b(?:finish|complete|write|prepare|work on|do|draft|revise|submit|build|polish)\s+(?:my\s+|the\s+|our\s+|a\s+|an\s+)?(.+?)(?=\s+(?:by|before|due|on|until|this|next|tomorrow|today|tonight)\b|[,.?!;]|$)/i);
  return cap((m?.[1] ?? "").replace(/\s+/g, " ").trim().slice(0, GOAL_LIMITS.title));
}

export function parseGoalRequest(text: string, now: Date = DEMO_NOW, assignments: readonly Assignment[] = []): GoalReading {
  const raw = text.slice(0, 600);
  const t = raw.toLowerCase().replace(/\s+/g, " ").trim();
  const none: GoalReading = { isGoal: false, title: "", deadline: "", effortMinutes: 0, missing: [], notes: [] };
  if (!t || REMINDER.test(t) || WEEK_PLAN.test(t)) return none;

  const date = parseDate(t, now);
  const askish = ASK.test(t);
  const verb = VERB.test(t);
  const cue = DEADLINE_CUE.test(t);
  // A statement of work with a deadline, or a question about when to do it. Never a plain question about something else.
  const isGoal = (verb && (!!date && cue)) || (askish && (verb || !!date || /\b(group|assignment|essay|lab|quiz|report|slides|project|presentation|homework)\b/.test(t)));
  if (!isGoal) return none;

  const notes: string[] = [];
  const assignment = matchAssignment(t, assignments);
  let deadline = "";
  if (date) {
    const time = timeOfDay(t);
    deadline = `${date}T${time || "18:00"}:00+08:00`;
    if (!time) notes.push(`You did not give a time, so I used 18:00 on ${dateLabel(date)}.`);
  } else if (assignment) {
    deadline = assignment.due;
    notes.push(`You did not give a day, so I used the deadline of ${assignment.title} on Moodle.`);
  }
  if (assignment && deadline && Date.parse(assignment.due) < Date.parse(deadline)) {
    notes.push(`${assignment.title} is due earlier than that on Moodle, so I used the Moodle deadline.`);
    deadline = assignment.due;
  }
  const effortMinutes = effortOf(t);
  const missing: GoalReading["missing"] = [];
  if (!deadline) missing.push("deadline");
  if (!effortMinutes) missing.push("effort");
  const title = titleOf(raw, assignment) || (assignment ? assignment.title : "Study goal");
  return { isGoal: true, title, deadline, effortMinutes, ...(assignment ? { assignmentId: assignment.id } : {}), missing, notes };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "goal";

/** A goal from a complete reading. Ids start with "g-" so they can never match an assignment id. */
export function goalFromReading(r: GoalReading, now: Date = DEMO_NOW): Goal | null {
  if (!r.isGoal || !r.deadline || !r.effortMinutes || !r.title) return null;
  if (Date.parse(r.deadline) <= now.getTime()) return null;
  const created = `${ymd(now.getTime())}T${new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(11, 16)}:00+08:00`;
  return { id: `g-${slug(r.title)}-${r.deadline.slice(5, 10).replace("-", "")}`, title: r.title, deadline: r.deadline, effortMinutes: r.effortMinutes, createdAt: created, ...(r.assignmentId ? { assignmentId: r.assignmentId } : {}) };
}

const cleanTitle = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, GOAL_LIMITS.title) : "");

/**
 * What a model passed to a tool. Anything malformed is dropped and read from the student's own words,
 * so a wrong date or a huge number from a model never reaches the planner.
 */
export function readingFromGoalArgs(args: Record<string, unknown>, request: string, now: Date = DEMO_NOW, assignments: readonly Assignment[] = []): GoalReading {
  const fromWords = parseGoalRequest(request, now, assignments);
  const base: GoalReading = fromWords.isGoal ? fromWords : { isGoal: true, title: "", deadline: "", effortMinutes: 0, missing: [], notes: [] };
  const deadline = isMyIso(args.deadline) && Date.parse(args.deadline) > now.getTime() ? args.deadline : base.deadline;
  const effort = typeof args.effortMinutes === "number" && Number.isFinite(args.effortMinutes) && args.effortMinutes >= GOAL_LIMITS.minEffort && args.effortMinutes <= GOAL_LIMITS.maxEffort ? Math.ceil(args.effortMinutes / 30) * 30 : base.effortMinutes;
  const title = base.title || cleanTitle(args.title) || "Study goal";
  const assignment = assignments.find((a) => a.id === base.assignmentId);
  let finalDeadline = deadline;
  const notes = [...base.notes];
  if (assignment && finalDeadline && Date.parse(assignment.due) < Date.parse(finalDeadline)) { finalDeadline = assignment.due; if (!notes.some((n) => n.includes("Moodle"))) notes.push(`${assignment.title} is due earlier than that on Moodle, so I used the Moodle deadline.`); }
  const missing: GoalReading["missing"] = [];
  if (!finalDeadline) missing.push("deadline");
  if (!effort) missing.push("effort");
  return { isGoal: true, title, deadline: finalDeadline, effortMinutes: effort, ...(base.assignmentId ? { assignmentId: base.assignmentId } : {}), missing, notes };
}
