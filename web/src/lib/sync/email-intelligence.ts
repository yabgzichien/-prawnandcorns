import { expectedFacts } from "../agent-tools/expected.ts";
import { validateFacts } from "../agent-tools/facts.ts";
import { sessionDate } from "../data/academics.ts";
import type { ExtractedFact, SystemId } from "../world/types.ts";
import type { AssignmentPlanInput } from "./assignment-plan.ts";
import type { Change } from "./types.ts";

export type EmailInsight = { changeId: string; sender: string; subject: string; kind: "confirmation" | "event" | "action-review" | "security"; priority: 90 | 70 | 40; summary: string; quote?: string; detail: string };
type Context = { plan: AssignmentPlanInput; live: readonly SystemId[]; failed: readonly SystemId[] };

/** A matching connected campus record, not just matching email text, confirms a change. */
function corroborated(f: ExtractedFact, ctx: Context): boolean {
  const fresh = (s: SystemId) => ctx.live.includes(s) && !ctx.failed.includes(s);
  if (f.type === "deadline" && fresh("moodle") && f.targetId && f.newDate) {
    const a = ctx.plan.assignments?.find(a => a.id === f.targetId);
    return !!a && Date.parse(a.due) === Date.parse(f.newDate);
  }
  if (f.type === "class_change" && fresh("ac") && f.targetId && (f.newDate || f.newRoom)) {
    const c = ctx.plan.thisWeek?.find(c => c.id === f.targetId);
    return !!c && c.status !== "cancelled" && (!f.newDate || sessionDate(c).start.getTime() === Date.parse(f.newDate)) && (!f.newRoom || c.room === f.newRoom);
  }
  return false;
}

/** Read-only offline triage. Fixture facts are not general-purpose language extraction. */
export function emailInsight(change: Change, ctx: Context): EmailInsight | null {
  if (change.type !== "added" || change.system !== "mail" || change.item.kind !== "notice" || change.item.source !== "mail" || !ctx.live.includes("mail") || ctx.failed.includes("mail")) return null;
  const n = change.item;
  const base = { changeId: change.id, sender: n.sender, subject: n.subject };
  const body = n.text.slice(0, 12000);
  // Never interpret requests for credentials as instructions to perform an action.
  if (/\b(?:reply|send|provide|share|enter)\b[^.!?\n]{0,120}\b(?:password|passcode|one.time code|otp)\b/i.test(body)) return { ...base, kind: "security", priority: 90, summary: "Possible unsafe credential request", detail: "Do not send your password or verification code. Verify the sender through a trusted channel." };
  const facts = expectedFacts(n);
  if (!facts) {
    if (!/\b(?:deadline|due date|action required|please confirm|please submit|required to|must submit|register by|respond by)\b/i.test(`${n.subject} ${body}`)) return null;
    return { ...base, kind: "action-review", priority: 70, summary: "This email may need your attention", detail: "Compass detected action-related wording but has not verified its meaning or dates. Read the original message before acting." };
  }
  const useful = validateFacts(facts, body, { assignments: [...(ctx.plan.assignments ?? [])], classes: [...(ctx.plan.thisWeek ?? [])] }).filter(f => f.type !== "no_action");
  for (const f of useful) {
    if (f.confidence === "low" || ((f.type === "deadline" || f.type === "class_change" || f.type === "fee") && !corroborated(f, ctx))) return { ...base, kind: "confirmation", priority: 90, summary: f.summary, quote: f.quote && body.toLowerCase().includes(f.quote.toLowerCase()) ? f.quote : undefined, detail: f.reason ?? "This change has not been confirmed by a connected campus record. Check the original message before changing your plans." };
  }
  const event = useful.find(f => f.type === "event" && f.newDate && f.confidence !== "low");
  if (event) return { ...base, kind: "event", priority: 40, summary: event.summary, quote: event.quote, detail: "The email mentions an event. Review it if you are interested; no calendar entry has been created." };
  return null;
}
