import type { Notification } from "../notifications.ts";
import type { StudySession } from "../planning.ts";
import type { SystemId } from "../world/types.ts";
import { suggestAssignmentSession, type AssignmentPlanInput } from "./assignment-plan.ts";
import { planRepairs, type PlanRepair } from "./plan-repair.ts";
import { studyOpportunity, type StudyOpportunity } from "./study-opportunity.ts";
import type { Change } from "./types.ts";
import { emailInsight, type EmailInsight } from "./email-intelligence.ts";
import type { HabitSignal } from "../habits.ts";

export const PROACTIVE_DISMISSED_KEY = "compass:proactive-dismissed:v1";
const LIMIT = 200;
export type ProactiveContext = { plan: AssignmentPlanInput; live: readonly SystemId[]; failed: readonly SystemId[]; /** What the student taught Compass on earlier approval cards. */ habits?: readonly HabitSignal[] };
export type ProactiveAction =
  | { kind: "repair"; key: string; priority: 100; repair: PlanRepair }
  | { kind: "followup"; key: string; priority: 80; notification: Notification }
  | { kind: "assignment"; key: string; priority: 60; changeId: string; session: StudySession }
  | { kind: "email"; key: string; priority: EmailInsight["priority"]; insight: EmailInsight }
  | { kind: "opportunity"; key: string; priority: 30; opportunity: StudyOpportunity };

export function parseDismissed(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v.length <= 300 && /^(repair|assignment|opportunity|email):/.test(v)))].slice(-LIMIT) : [];
  } catch { return []; }
}

export function dismissAction(keys: readonly string[], key: string): string[] {
  return parseDismissed(JSON.stringify([...keys.filter(k => k !== key), key]));
}

export function assignmentSuggestion(change: Change, ctx: ProactiveContext) {
  return ctx.live.includes("moodle") && !ctx.failed.some(s => s === change.system || s === "ac") ? suggestAssignmentSession(change, ctx.plan) : null;
}

export function opportunitySuggestion(change: Change, ctx: ProactiveContext) {
  return ctx.live.includes("ac") && ctx.live.includes("moodle") && !ctx.failed.some(s => s === "ac" || s === "moodle") ? studyOpportunity(change, ctx.plan) : null;
}

/** One ranked, deduplicated decision queue; UI does not decide which intervention takes precedence. */
export function proactiveActions(changes: readonly Change[], followUps: readonly Notification[], ctx: ProactiveContext, dismissed: readonly string[] = []): ProactiveAction[] {
  const candidates: ProactiveAction[] = [];
  if (ctx.live.includes("moodle") && !ctx.failed.some(s => s === "moodle" || s === "ac")) {
    for (const repair of planRepairs(changes, ctx.plan)) candidates.push({ kind: "repair", priority: 100, key: `repair:${repair.changeId}:${repair.original.id}`, repair });
  }
  if (ctx.live.includes("moodle") && !ctx.failed.includes("moodle")) {
    for (const notification of followUps) candidates.push({ kind: "followup", priority: 80, key: notification.key, notification });
  }
  for (const change of changes) {
    const insight = emailInsight(change, ctx);
    if (insight) candidates.push({ kind: "email", key: `email:${change.id}`, priority: insight.priority, insight });
    const session = assignmentSuggestion(change, ctx);
    if (session && !followUps.some(n => n.assignmentChangeId === change.id)) candidates.push({ kind: "assignment", priority: 60, key: `assignment:${change.id}`, changeId: change.id, session });
    const opportunity = opportunitySuggestion(change, ctx);
    if (opportunity) candidates.push({ kind: "opportunity", priority: 30, key: `opportunity:${change.id}`, opportunity });
  }
  const unique = new Map(candidates.filter(a => !dismissed.includes(a.key)).map(a => [a.key, a]));
  return [...unique.values()].sort((a,b) => b.priority - a.priority || a.key.localeCompare(b.key));
}
