import { isTime, toMinutes } from "../events/checks.ts";
import { isMyIso } from "../updates/types.ts";
import { DEFAULT_PREFERENCES, GOAL_LIMITS, type Goal, type Preferences, type ProtectedBlock } from "./types.ts";

/** Anything read from storage or from a browser request is cleaned here. Nothing in this file throws. */

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const isIso = isMyIso;
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback);

export function sanitizeProtectedBlocks(raw: unknown): ProtectedBlock[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const out: ProtectedBlock[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const id = clean(e.id, 60);
    const label = clean(e.label, GOAL_LIMITS.label);
    const days = Array.isArray(e.days) ? [...new Set(e.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : [];
    if (!id || ids.has(id) || !label || days.length === 0 || !isTime(e.start) || !isTime(e.end) || toMinutes(e.end) <= toMinutes(e.start)) continue;
    ids.add(id);
    out.push({ id, label, days, start: e.start, end: e.end });
    if (out.length >= GOAL_LIMITS.blocks) break;
  }
  return out;
}

export function sanitizePreferences(raw: unknown): Preferences {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const win = r.studyWindow && typeof r.studyWindow === "object" ? r.studyWindow as Record<string, unknown> : {};
  const blocks = r.blockMinutes && typeof r.blockMinutes === "object" ? r.blockMinutes as Record<string, unknown> : {};
  const d = DEFAULT_PREFERENCES;
  let start = isTime(win.start) ? win.start : d.studyWindow.start;
  let end = isTime(win.end) ? win.end : d.studyWindow.end;
  // The study rule everywhere else in the app is 09:00 to 21:00, so a window can only be narrower than that.
  if (toMinutes(start) < 9 * 60) start = "09:00";
  if (toMinutes(end) > 21 * 60) end = "21:00";
  if (toMinutes(end) - toMinutes(start) < 60) { start = d.studyWindow.start; end = d.studyWindow.end; }
  const min = num(blocks.min, 30, 120, d.blockMinutes.min);
  const max = num(blocks.max, 30, 180, d.blockMinutes.max);
  return {
    studyWindow: { start, end },
    protectedBlocks: sanitizeProtectedBlocks(r.protectedBlocks),
    blockMinutes: { min: Math.min(min, max), max: Math.max(min, max) },
    bufferHours: num(r.bufferHours, 0, 24, d.bufferHours),
  };
}

export function sanitizeGoals(raw: unknown): Goal[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const out: Goal[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const id = clean(e.id, 80);
    const title = clean(e.title, GOAL_LIMITS.title);
    if (!id || ids.has(id) || !title || !isIso(e.deadline) || !isIso(e.createdAt)) continue;
    if (typeof e.effortMinutes !== "number" || !Number.isFinite(e.effortMinutes) || e.effortMinutes < GOAL_LIMITS.minEffort || e.effortMinutes > GOAL_LIMITS.maxEffort) continue;
    const assignmentId = clean(e.assignmentId, 40);
    ids.add(id);
    out.push({ id, title, deadline: e.deadline, effortMinutes: Math.round(e.effortMinutes), createdAt: e.createdAt, ...(assignmentId ? { assignmentId } : {}) });
    if (out.length >= GOAL_LIMITS.goals) break;
  }
  return out;
}

/** True when two preference objects are the same, so a save does nothing for no change. */
export const samePreferences = (a: Preferences, b: Preferences) => JSON.stringify(a) === JSON.stringify(b);
