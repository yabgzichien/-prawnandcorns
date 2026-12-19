import { rippleImpacts } from "../assistant-intelligence/ripple.ts";
import { conflictsFor, type CampusToolContext } from "../agent-tools/campus.ts";
import { planFixes } from "../agent-tools/review.ts";
import { expectedFacts } from "../agent-tools/expected.ts";
import { validateFacts } from "../agent-tools/facts.ts";
import type { ExtractedFact } from "../world/types.ts";
import type { Notification } from "../notifications.ts";
import { describeChange } from "./describe.ts";
import { deadlineImpact, deadlineImpactCount } from "./deadline-impact.ts";
import { emailInsight } from "./email-intelligence.ts";
import { assignmentSuggestion, proactiveActions, type ProactiveContext } from "./proactive-engine.ts";
import { bandOf, habitSentence, learnedHabit, preferencesForHabit, SKIP_STARTER_SENTENCE } from "../habits.ts";
import type { Change, Snapshot } from "./types.ts";
import type { FixType, UpdatesProposal } from "../updates/types.ts";
import { SYSTEM_SHORT, type SystemId } from "../world/types.ts";
import type { Conflict } from "../conflicts.ts";
import type { RippleImpact } from "../assistant-intelligence/ripple.ts";

/** One row in the "Used N tools" disclosure under a proactive message. Same shape as a chat tool row. */
export type ProactiveStep = { id: string; tool: string; input: string; status: "done"; output: string };

/** What the monitor checked before speaking. Plain counts the student and the judges can read. */
export type ProactiveReasoning = {
  systems: string[];
  changes: number;
  conflicts: number;
  prepared: number;
  questions: number;
  /** One sentence for the message: what was checked, what was found, what is ready, and that nothing changed yet. */
  line: string;
  steps: ProactiveStep[];
};

const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/** Counts each affected item once, whether the conflict check or the ripple check found it. */
export function proactiveReasoning(input: {
  live: readonly SystemId[];
  failed: readonly SystemId[];
  changes: number;
  conflicts: readonly Conflict[];
  ripple: readonly RippleImpact[];
  proposal: UpdatesProposal;
  /** Ids of the student's own items, so a session found by both checks counts once. */
  ownIds?: ReadonlySet<string>;
}): ProactiveReasoning {
  const systems = input.live.filter(s => !input.failed.includes(s)).map(s => SYSTEM_SHORT[s]);
  const flagged = new Set<string>();
  for (const c of input.conflicts) if (c.kind !== "fee-no-plan") flagged.add(c.refs.find(r => input.ownIds?.has(r)) ?? c.id);
  for (const r of input.ripple) if (r.attention) flagged.add(r.targetId);
  const conflicts = flagged.size;
  const prepared = input.proposal.fixes.filter(f => f.type !== "acknowledge" && f.type !== "ask_question").length;
  const questions = input.proposal.fixes.filter(f => f.type === "ask_question").length;
  const checked = systems.length ? `I checked ${count(systems.length, "system")} (${listWords(systems)}) against your plan` : "I checked your plan";
  const found = conflicts ? `found ${count(conflicts, "conflict")}` : "found no conflicts";
  const ready = [prepared ? `prepared ${count(prepared, "change")}` : "", questions ? `${count(questions, "question")} for you` : ""].filter(Boolean);
  const line = `${checked}, ${found}${ready.length ? " and " + listWords(ready) : ""}. I have not changed anything yet.`;
  const steps: ProactiveStep[] = [
    { id: "proactive-read", tool: "check_campus_systems", input: systems.join(", ") || "None connected", status: "done", output: `${count(input.changes, "new update")} since the last sync` },
    { id: "proactive-conflicts", tool: "detect_conflicts", input: "Classes, deadlines, study sessions, bookings and personal events", status: "done", output: conflicts ? `${count(conflicts, "conflict")} found` : "No conflicts found" },
    { id: "proactive-prepare", tool: "prepare_suggestions", input: "Only your own plan can change", status: "done", output: `${count(prepared, "change")} and ${count(questions, "question")} prepared. Nothing saved.` },
  ];
  return { systems, changes: input.changes, conflicts, prepared, questions, line, steps };
}

/** One next step, based on the real review card, rather than another reminder. */
export function proactiveNextStep(fixes: readonly { type: FixType }[]): string | null {
  const types = new Set(fixes.map(fix => fix.type));
  if (types.has("ask_question")) return "Check the question below before making changes.";
  if (types.has("move_study_session") || types.has("remove_study_session")) return "Review the suggested change to your study plan.";
  if (types.has("add_study_session")) return "Check whether the suggested study time works for you.";
  if (types.has("add_calendar_event")) return "Check the suggested event time before adding it to your calendar.";
  if (types.has("add_reminder")) return "Check the suggested reminder time before saving it.";
  return null;
}

export { PROACTIVE_CHAT_KEY } from "./store.ts";
export function parseDelivered(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length <= 400))].slice(-500) : [];
  } catch { return []; }
}

export function buildProactiveChat(ctx: CampusToolContext, proactive: ProactiveContext, snapshot: Snapshot, followUps: readonly Notification[], pending: readonly Change[], dismissed: readonly string[] = []): { text: string; proposal: UpdatesProposal; reasoning: ProactiveReasoning } {
  // Reuse the existing offline reviewer for known demo fixtures. Unknown
  // email text is never interpreted as an instruction or silently reviewed.
  const facts = new Map<string, ExtractedFact[]>();
  const reviewable = ctx.changes.filter(change => {
    if (change.system !== "mail") return true;
    if (change.type !== "added" || change.item.kind !== "notice") return false;
    const insight = emailInsight(change, proactive);
    const expected = expectedFacts(change.item);
    if (!expected || insight?.kind === "security") return false;
    const checked = validateFacts(expected, change.item.text, ctx.data);
    facts.set(change.item.id, checked.map(fact =>
      insight?.kind === "confirmation" && fact.type !== "no_action"
        ? { ...fact, confidence: "low" as const, reason: fact.reason ?? insight.detail }
        : fact
    ));
    return true;
  });
  const reviewContext = { ...ctx, changes: reviewable };
  const flat = [...facts].flatMap(([noticeId, list]) => list.map(fact => ({ noticeId, fact })));
  const conflicts = reviewable.length ? conflictsFor(reviewContext, flat) : [];
  const proposal: UpdatesProposal = reviewable.length ? planFixes({ ctx: reviewContext, facts, conflicts }) : { fixes: [], rejected: [], notes: [] };
  const ripple = rippleImpacts(ctx.changes, { ...proactive.plan, now: ctx.now }, proactive.plan.submitted);
  if (ripple.length) proposal.ripple = ripple;
  const lines = ctx.changes.map(change => {
    const insight = emailInsight(change, proactive);
    const impact = change.item.kind === "deadline" ? deadlineImpact(change, snapshot) : null;
    return { important: change.system === "mail" && (!reviewable.includes(change) || insight?.kind === "confirmation"), line: "- " + describeChange(change) + (insight ? ". " + insight.summary + ". " + insight.detail : change.system === "mail" && !reviewable.includes(change) ? ". Open Mail to check the original message." : "") + (impact ? ". " + impact : "") };
  });
  // Keep one concrete starter recommendation per delivery. Conflicting changes
  // take precedence; the existing approval card rechecks all fixes on save.
  const hasRepair = proposal.fixes.some(f => f.type === "move_study_session" || f.type === "remove_study_session");
  const starterFor = (p: ProactiveContext) => {
    const primary = proactiveActions(ctx.changes, followUps, p, dismissed)[0];
    return hasRepair ? null : primary?.kind === "assignment" ? primary.session : primary?.kind === "opportunity" ? primary.opportunity.session : primary?.kind === "followup" ? (() => {
      const change = pending.find(c => c.id === primary.notification.assignmentChangeId);
      return change ? assignmentSuggestion(change, p) : null;
    })() : null;
  };
  // What the student taught Compass on earlier cards shapes the starter session, and Compass says so.
  const habit = learnedHabit(proactive.habits ?? []);
  let habitLine = "";
  let session = habit.skipStarter ? null : starterFor(proactive);
  if (habit.skipStarter && starterFor(proactive)) habitLine = SKIP_STARTER_SENTENCE;
  if (session && habit.band && bandOf(session.start) !== habit.band) {
    const prefs = preferencesForHabit(proactive.plan.preferences, habit.band);
    const tuned = prefs ? starterFor({ ...proactive, plan: { ...proactive.plan, preferences: prefs } }) : null;
    if (tuned && bandOf(tuned.start) === habit.band) { session = tuned; habitLine = habitSentence({ band: habit.band }, true); }
    else habitLine = habitSentence({ band: habit.band }, false);
  } else if (session && habit.band) habitLine = habitSentence({ band: habit.band }, true);
  if (session) proposal.fixes.unshift({
    id: "proactive-study", type: "add_study_session", sessionId: session.id, taskId: session.taskId, title: session.title,
    start: session.start, end: session.end, source: "Compass planner",
    reason: (habitLine && habit.band ? habitLine + " " : "") + "A suggested starter session around your known commitments. You can keep this time free instead.",
  });
  const hasAction = proposal.fixes.some(f => f.type !== "acknowledge" && f.type !== "ask_question");
  const nextStep = ripple.some(i => i.kind === "event" && i.attention)
    ? "Keep your class and review another time for your personal event."
    : proactiveNextStep(proposal.fixes);
  const reasoning = proactiveReasoning({ live: proactive.live, failed: proactive.failed, changes: ctx.changes.length, conflicts, ripple, proposal,
    ownIds: new Set([...(proactive.plan.studySessions ?? []), ...(proactive.plan.personalEvents ?? []), ...(proactive.plan.bookings ?? [])].map(item => item.id)) });
  const onlyChange = ctx.changes.length === 1 ? ctx.changes[0] : null;
  const singleNewAssignment = Boolean(
    onlyChange &&
    onlyChange.type === "added" &&
    onlyChange.item.kind === "deadline" &&
    !onlyChange.item.submitted &&
    followUps.length === 0 &&
    !hasRepair &&
    !conflicts.some(c => c.kind !== "fee-no-plan") &&
    proposal.notes.length === 0 &&
    proposal.fixes.every(f => f.type === "add_study_session" || f.type === "acknowledge") &&
    ripple.length === 1 &&
    ripple[0].kind === "deadline"
  );
  if (singleNewAssignment && onlyChange && onlyChange.item.kind === "deadline") {
    const item = onlyChange.item;
    const otherDeadlines = deadlineImpactCount(onlyChange, snapshot);
    proposal.assignmentMeta = {
      course: [item.courseCode, item.courseTitle].filter(Boolean).join(" "),
      title: item.title,
      due: item.due,
      ...(item.publishedBy?.trim() || item.lecturer?.trim() ? { publishedBy: (item.publishedBy ?? item.lecturer)!.trim() } : {}),
      ...(Number.isFinite(item.weight) && item.weight > 0 && item.weight <= 100 ? { weight: item.weight } : {}),
      ...(otherDeadlines > 0 ? { otherDeadlines } : {}),
    };
  }
  const text = singleNewAssignment
    ? [
        "**New assignment on Moodle.** " + (session ? "Check the suggested time below." : "Review the details below."),
        habitLine,
      ].filter(Boolean).join("\n\n")
    : [
        ripple.some(i => i.attention) ? "**A campus update affects your plans.**" : ctx.changes.length ? "**I noticed a new campus update.**" : "**A quick follow-up from Compass.**",
        nextStep ? "**Next step:** " + nextStep : "",
        ctx.changes.length || hasAction ? reasoning.line : "",
        lines.filter((entry, index) => !ripple.length || index < 2 || entry.important).map(entry => entry.line).join("\n"),
        ripple.length && lines.filter((entry, index) => index >= 2 && !entry.important).length ? "Other campus updates are included in the review." : "",
        ripple.length ? "I checked the related commitments. You can review the impact below." : "",
        ...followUps.map(n => n.text),
        habitLine,
        ...(!ripple.length ? conflicts.filter(c => c.kind !== "fee-no-plan").slice(0, 2).map(c => c.message) : []),
        hasAction ? "Nothing is saved until you approve." : "",
      ].filter(Boolean).join("\n\n");
  return {
    reasoning,
    text,
    proposal,
  };
}
