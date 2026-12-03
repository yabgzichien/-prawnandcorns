import { rippleImpacts } from "../assistant-intelligence/ripple.ts";
import { conflictsFor, type CampusToolContext } from "../agent-tools/campus.ts";
import { planFixes } from "../agent-tools/review.ts";
import { expectedFacts } from "../agent-tools/expected.ts";
import { validateFacts } from "../agent-tools/facts.ts";
import type { ExtractedFact } from "../world/types.ts";
import type { Notification } from "../notifications.ts";
import { describeChange } from "./describe.ts";
import { deadlineImpact } from "./deadline-impact.ts";
import { emailInsight } from "./email-intelligence.ts";
import { assignmentSuggestion, proactiveActions, type ProactiveContext } from "./proactive-engine.ts";
import type { Change, Snapshot } from "./types.ts";
import type { UpdatesProposal } from "../updates/types.ts";

export const PROACTIVE_CHAT_KEY = "compass:proactive-chat-delivered:v1";
export function parseDelivered(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length <= 400))].slice(-500) : [];
  } catch { return []; }
}

export function buildProactiveChat(ctx: CampusToolContext, proactive: ProactiveContext, snapshot: Snapshot, followUps: readonly Notification[], pending: readonly Change[], dismissed: readonly string[] = []): { text: string; proposal: UpdatesProposal } {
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
  const primary = proactiveActions(ctx.changes, followUps, proactive, dismissed)[0];
  const hasRepair = proposal.fixes.some(f => f.type === "move_study_session" || f.type === "remove_study_session");
  const session = hasRepair ? null : primary?.kind === "assignment" ? primary.session : primary?.kind === "opportunity" ? primary.opportunity.session : primary?.kind === "followup" ? (() => {
    const change = pending.find(c => c.id === primary.notification.assignmentChangeId);
    return change ? assignmentSuggestion(change, proactive) : null;
  })() : null;
  if (session) proposal.fixes.unshift({
    id: "proactive-study", type: "add_study_session", sessionId: session.id, taskId: session.taskId, title: session.title,
    start: session.start, end: session.end, source: "Compass planner", reason: "A suggested starter session around your known commitments. You can keep this time free instead.",
  });
  const hasAction = proposal.fixes.some(f => f.type !== "acknowledge" && f.type !== "ask_question");
  return {
    text: [
      ripple.some(i => i.attention) ? "**A campus update affects your plans.**" : ctx.changes.length ? "**I noticed a new campus update.**" : "**A quick follow-up from Compass.**",
      lines.filter((entry, index) => !ripple.length || index < 2 || entry.important).map(entry => entry.line).join("\n"),
      ripple.length && lines.filter((entry, index) => index >= 2 && !entry.important).length ? "Other campus updates are included in the review." : "",
      ripple.length ? "I checked the related commitments. You can review the impact below." : "",
      ...followUps.map(n => n.text),
      ...(!ripple.length ? conflicts.filter(c => c.kind !== "fee-no-plan").slice(0, 2).map(c => c.message) : []),
      hasAction ? "I've prepared a suggestion below. Nothing changes in your plan until you approve." : proposal.fixes.some(f => f.type === "ask_question") ? "I need your confirmation before making any changes." : "",
    ].filter(Boolean).join("\n\n"),
    proposal,
  };
}
