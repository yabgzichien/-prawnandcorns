import { dateLabel } from "../events/checks.ts";
import type { Goal, GoalPlan } from "./types.ts";

const hours = (minutes: number) => {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)} hour${h === 1 ? "" : "s"}`;
};

const when = (iso: string) => `${dateLabel(iso.slice(0, 10))}, ${iso.slice(11, 16)}`;

/** The one paragraph that sits above a goal plan card. Written from the plan, so it cannot disagree with it. */
export function describeGoalPlan(goal: Goal, plan: GoalPlan): string {
  const deadline = `${dateLabel(goal.deadline.slice(0, 10))} at ${goal.deadline.slice(11, 16)}`;
  if (!plan.feasible) {
    const fits = plan.sessions.length ? `${plan.sessions.length} session${plan.sessions.length === 1 ? "" : "s"} fit, but ` : "";
    const way = plan.options.length ? ` The card shows ${plan.options.length === 1 ? "one change that works" : `${plan.options.length} changes that work`}. Pick one and I will plan again.` : " Nothing I am allowed to change makes it fit, so you would need a later deadline or less work.";
    return `**${goal.title}** needs ${hours(goal.effortMinutes)} before ${deadline}, but ${fits}${hours(plan.shortfallMinutes)} do not.${way} Nothing is saved.`;
  }
  const kept = plan.protectedKept.length ? ` I kept ${plan.protectedKept.map((k) => k.split(" (")[0]).join(" and ")} free.` : "";
  const first = plan.sessions[0];
  const slack = plan.bufferHours > 0 ? ` and every session ends by ${when(plan.latestEnd)}, ${plan.bufferHours} hour${plan.bufferHours === 1 ? "" : "s"} before the deadline` : "";
  return `For **${goal.title}** I found ${plan.sessions.length === 1 ? "one session" : `${plan.sessions.length} sessions`} totalling ${hours(goal.effortMinutes)}, starting ${when(first.start)}${slack}.${kept} Review the times, then approve. **Nothing is saved until you approve.**`;
}
