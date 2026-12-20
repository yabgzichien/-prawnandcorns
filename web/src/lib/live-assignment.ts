import type { AgentContext } from "./agent.ts";
import type { Assignment } from "./data/academics.ts";
import { dateLabel } from "./events/checks.ts";
import { planGoal } from "./goals/plan.ts";
import { DEFAULT_PREFERENCES, GOAL_LIMITS } from "./goals/types.ts";
import { asMalaysiaIso, validateStudySessions, type StudyProposal } from "./planning.ts";
import { classBlocksFrom, tasksFrom } from "./planning-demo.ts";
import { assignmentBusyBlocks } from "./sync/assignment-plan.ts";

export type AssignmentTurn = { id?: string; minutes?: number };
type Reply = { answer: string; context?: AssignmentTurn; proposal?: StudyProposal };

function duration(text: string) {
  const t = text.replace(/\b(half an|half a|an|one|two|three|four|five|six) hours?\b/g,
    (_, n) => String(n.startsWith("half") ? 0.5 : n === "an" ? 1 : ["", "one", "two", "three", "four", "five", "six"].indexOf(n)) + " hours");
  const h = t.match(/\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const m = t.match(/\b(\d+)\s*(?:minutes?|mins?|m)\b/);
  return h || m ? Math.round(Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0)) : undefined;
}

function estimate(a: Assignment) {
  const [minutes, basis] = a.type === "Presentation" || /slides|presentation/i.test(a.title)
    ? [180, "outlining, making slides and rehearsing"] as const
    : a.type === "Essay" || /essay|report/i.test(a.title)
    ? [240, "research, drafting and editing"] as const
    : a.type === "Quiz" ? [60, "review and practice"] as const
    : [120, "working through the task and checking it"] as const;
  return a.status === "progress"
    ? { minutes: minutes / 2, basis: "assuming you're halfway through " + basis }
    : { minutes, basis: "allowing for " + basis };
}

const when = (iso: string) => dateLabel(iso.slice(0, 10)) + " " + iso.slice(11, 16);

export function liveAssignment(words: string, ctx: AgentContext, prior?: AssignmentTurn, now = new Date()): Reply | undefined {
  const t = words.toLowerCase().trim();
  const minutes = duration(t);
  const assignments = ctx.campus?.data.assignments ?? ctx.assignments ?? [];
  const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const spoken = plain(t);
  const byTitle = assignments.filter(a => plain(a.title) && spoken.includes(plain(a.title)));
  const byCourse = assignments.filter(a => a.courseId && spoken.replaceAll(" ", "").includes(a.courseId.toLowerCase()));
  const byKeyword = assignments.filter(a => plain(a.title).split(" ").some(word =>
    word.length >= 4 && !["assignment", "task", "work", "project", "group", "draft"].includes(word) && spoken.split(" ").includes(word)));
  const named = byTitle.length ? byTitle : byCourse.length ? byCourse : byKeyword;
  const fresh = /\b(new|latest|recent|just got|just received|posted|released|added)\b/.test(t);
  const assignment = /\b(assignment|homework|coursework|worksheet|essay|moodle task)\b/.test(t);
  const planning = /\b(plan|schedule|arrange|allocate|carve out|fit|estimate|set aside|block|make time|find|when (can|should) i|work on)\b/.test(t);
  const start = (assignment || named.length) && (planning || (fresh && !/^(what|which|when|show|list|is|do)\b/.test(t)));
  const follow = prior && (named.length || /estimate|not sure|don't know|no idea|you decide|you choose|work on it|plan it|how long/.test(t) || (minutes !== undefined && !/book|room|meeting|remind/.test(t)));
  if (!start && !follow) return;
  if (/\b(?:do not|don.t|never) (?:plan|schedule|book)|\b(?:remind me|email my|(?:book|reserve|find)\b.*\broom)\b/.test(t)) return;
  if (ctx.campus?.failed.some(f => f.system === "moodle")) return { answer: "Moodle sync failed. I can't verify the latest deadline yet." };
  const explicit = minutes ?? (follow && !fresh ? prior?.minutes : undefined);
  const open = assignments.filter(a => !ctx.submitted.includes(a.id) && ["todo", "progress"].includes(a.status) && Date.parse(a.due) > now.getTime());
  const added = new Set(ctx.campus?.changes.filter(c => c.type === "added" && c.system === "moodle" && c.itemKind === "deadline").map(c => c.itemId.replace(/^moodle:deadline:/, "")));
  const recent = assignments.filter(a => added.has(a.id));
  if (fresh && added.size && !recent.length && !named.length) return { answer: "The new item is missing from the Moodle snapshot. Please sync again." };
  let choices = named.length ? named : follow && prior?.id && !fresh ? assignments.filter(a => a.id === prior.id)
    : recent.length ? recent : open;
  if (!named.length && choices.length > 1 && choices.every(a => Date.parse(a.publishedAt ?? "") <= now.getTime())) {
    const latest = Math.max(...choices.map(a => Date.parse(a.publishedAt!)));
    choices = choices.filter(a => Date.parse(a.publishedAt!) === latest);
  }
  const context = { minutes: explicit };
  if (!choices.length) return { answer: "I can't verify an open Moodle assignment with a future deadline." };
  if (choices.length > 1) return { context, answer: "Which assignment? " + choices.map(a => a.title).join(", ") + "?" };
  const a = choices[0];
  if (!open.includes(a)) return { answer: a.title + " has no verified open deadline ahead. Nothing saved." };
  const next = { ...context, id: a.id };
  return scheduleAssignment(a, ctx, next, now, !named.length && !recent.length && open.length === 1 && !prior?.id);
}

function scheduleAssignment(a: Assignment, ctx: AgentContext, next: AssignmentTurn, now: Date, onlyOpen: boolean): Reply {
  const assignments = [a];
  const explicit = next.minutes;
  const guess = estimate(a);
  const total = explicit ?? guess.minutes;
  const intro = (ctx.campus?.data.live.includes("moodle") ? "Demo Moodle: " : "Demo snapshot: ") +
    (onlyOpen ? "the only open task, " : "") +
    a.title + (onlyOpen ? ", is due " : " is due ") + when(a.due) + ". " +
    (explicit === undefined ? "I'd estimate " + total + " minutes, " + guess.basis : "You requested " + total + " minutes") + ". ";
  if (total < GOAL_LIMITS.minEffort || total > GOAL_LIMITS.maxEffort) return { context: next, answer: intro + "I can schedule 30 to 2400 minutes. Nothing saved." };
  const sources = {
    assignments, thisWeek: ctx.campus?.data.classes ?? ctx.timetable?.classes,
    personalEvents: ctx.personalEvents ?? ctx.campus?.plan?.personalEvents ?? [],
    bookings: ctx.library?.bookings ?? [], studySessions: ctx.studySessions,
    preferences: ctx.preferences ?? DEFAULT_PREFERENCES, submitted: ctx.submitted,
  };
  if (!sources.thisWeek) return { context: next, answer: intro + "I can't check your timetable yet." };
  const existing = ctx.studySessions.filter(s => s.taskId === a.id && Date.parse(s.start) >= now.getTime() && Date.parse(s.end) <= Date.parse(a.due));
  const minutesIn = (items: typeof existing) => items.reduce((sum, s) => sum + (Date.parse(s.end) - Date.parse(s.start)) / 60000, 0);
  const reserved = minutesIn(existing);
  const remaining = total - reserved;
  const slots = (items: typeof existing) => items.map(s => when(s.start) + " to " + s.end.slice(11,16)).join(", ");
  const summary = intro + (reserved ? "Already planned " + slots(existing) + ". " : "");
  if (remaining <= 0) return { context: next, answer: summary + "That's enough time already." };
  const startTime = new Date(Math.ceil(now.getTime() / 60000) * 60000);
  const createdAt = asMalaysiaIso(startTime.getTime());
  const goal = { id: a.id, title: a.title, deadline: a.due, effortMinutes: remaining, createdAt };
  const plan = planGoal({ goal, prefs: sources.preferences, sources, now: startTime, skipOptions: true });
  // confirmStudyPlan accepts at most three sessions per approval.
  const sessions = plan.sessions.slice(0, 3);
  const shortfallMinutes = remaining - minutesIn(sessions);
  const blocked = assignmentBusyBlocks(sources);
  const errors = validateStudySessions(sessions, tasksFrom(assignments, ctx.submitted), [...classBlocksFrom(sources.thisWeek), ...blocked], ctx.studySessions, createdAt);
  if (!sessions.length || errors.length) return { context: next, answer: summary + "No checked slot fits your routine. " + remaining + " minutes still needed." };
  const answer = summary + "I suggest " + slots(sessions) + ". " + (shortfallMinutes ? shortfallMinutes + " minutes remain outside this proposal. " : "") + "You can adjust this.";
  return { context: next, answer, proposal: { sessions, blocked, assumptions: [summary.trim()], skipped: shortfallMinutes ? [shortfallMinutes + " minutes still needed"] : [] } };
}
