import type { StudySession } from "../planning.ts";
import { checkFix, type FixContext } from "./validate.ts";
import type { Fix, PlanState } from "./types.ts";

const HOUR = 3_600_000;
const STEP = 30 * 60_000;
/** Malaysia local ISO with +08:00, matching the rest of the plan. */
const myIso = (ms: number) => new Date(ms + 8 * HOUR).toISOString().slice(0, 19) + "+08:00";

export type SlotOption = { start: string; end: string };
type Movable = Extract<Fix, { type: "add_study_session" | "move_study_session" }>;

const movable = (f: Fix): f is Movable => f.type === "add_study_session" || f.type === "move_study_session";

/**
 * When a proposed study time no longer fits (a class moved onto it, say), find the nearest times of the
 * same length that pass every check the card uses, so the student can pick one instead of only being blocked.
 * Searches 30 minute steps up to 7 days after the original start, nearest first, and never before the demo clock.
 */
export function alternativeSlots(fix: Fix, plan: PlanState, ctx: FixContext, limit = 2): SlotOption[] {
  if (!movable(fix)) return [];
  const start = Date.parse(fix.start);
  const end = Date.parse(fix.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
  const length = end - start;
  const now = Date.parse(ctx.now);
  const from = Math.max(Math.ceil(now / STEP) * STEP, start - 2 * 24 * HOUR);
  const to = start + 7 * 24 * HOUR;
  const options: { s: number; dist: number }[] = [];
  for (let s = from; s <= to; s += STEP) {
    if (s === start) continue;
    options.push({ s, dist: Math.abs(s - start) * 2 + (s < start ? 1 : 0) });
  }
  options.sort((a, b) => a.dist - b.dist);
  const out: SlotOption[] = [];
  for (const { s } of options) {
    const candidate: Movable = { ...fix, start: myIso(s), end: myIso(s + length) };
    if (checkFix(candidate, plan, ctx).ok) out.push({ start: candidate.start, end: candidate.end });
    if (out.length >= limit) break;
  }
  return out;
}

/** The saved study sessions a new calendar event would overlap. */
export function studyClashes(fix: Fix, sessions: readonly StudySession[]): StudySession[] {
  if (fix.type !== "add_calendar_event") return [];
  const a = Date.parse(fix.start), b = Date.parse(fix.end);
  return sessions.filter((s) => Date.parse(s.start) < b && a < Date.parse(s.end));
}
