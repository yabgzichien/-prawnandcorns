import type { FitSources } from "../eventfit/check.ts";
import type { StudySession } from "../planning.ts";
import { DEMO_NOW } from "../time.ts";
import { planGoal } from "./plan.ts";
import { DEFAULT_PREFERENCES, type Goal, type Preferences } from "./types.ts";

/**
 * A new time for one session of a goal whose plan was broken, for example because a class moved onto it.
 * It uses the same planner as the first plan, so the routine, the study window and the deadline buffer still
 * hold. The session keeps its length. Returns null when there is no room, and the review then proposes removal.
 */
export function replanSlot(goal: Goal, session: StudySession, sources: FitSources, prefs: Preferences = DEFAULT_PREFERENCES, now: Date = DEMO_NOW): { start: string; end: string } | null {
  const minutes = Math.round((Date.parse(session.end) - Date.parse(session.start)) / 60_000);
  if (minutes < 30) return null;
  const others = (sources.studySessions ?? []).filter((s) => s.id !== session.id);
  const plan = planGoal({
    goal: { ...goal, effortMinutes: minutes },
    prefs: { ...prefs, blockMinutes: { min: Math.min(minutes, 30), max: Math.max(minutes, 30) } },
    sources: { ...sources, studySessions: others },
    now, skipOptions: true,
  });
  const first = plan.sessions[0];
  return plan.feasible && first ? { start: first.start, end: first.end } : null;
}
