import type { Preferences } from "./goals/types.ts";
import type { Fix } from "./updates/types.ts";

/**
 * What Compass learns from how the student answers its proposals. Only the student's own taps on the
 * approval card create a signal: an edited study time, or a starter session they turned down. Nothing
 * here reads email or model output, so a message cannot teach the agent a habit. Saved in this browser only.
 */

export const HABITS_KEY = "compass:habits:v1";
export const HABITS_EVENT = "compass:habits-changed";
export const MAX_HABIT_SIGNALS = 30;

export type DayBand = "morning" | "afternoon" | "evening";
export const DAY_BANDS: readonly DayBand[] = ["morning", "afternoon", "evening"];
/** Inside the 09:00 to 21:00 study rule the rest of the app uses. */
export const BAND_WINDOW: Record<DayBand, { start: string; end: string }> = {
  morning: { start: "09:00", end: "12:00" },
  afternoon: { start: "12:00", end: "17:00" },
  evening: { start: "17:00", end: "21:00" },
};

export type HabitSignal =
  | { kind: "moved"; from: DayBand; to: DayBand; at: string }
  | { kind: "declined"; at: string }
  | { kind: "accepted"; at: string };

/** Malaysia local hour of an ISO time with +08:00. */
function localHour(iso: string): number | null {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}

export function bandOf(iso: string): DayBand | null {
  const h = localHour(iso);
  if (h === null) return null;
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

const isStudy = (f: Fix): f is Extract<Fix, { type: "add_study_session" | "move_study_session" }> =>
  f.type === "add_study_session" || f.type === "move_study_session";

/**
 * Signals from one review of the approval card.
 * proposed: the fixes as Compass proposed them. effective: the same fixes after the student's edits.
 * chosen: ids the student kept ticked. rejectedAll: the student pressed Reject all.
 */
export function habitSignalsFromReview(input: {
  proposed: readonly Fix[];
  effective: readonly Fix[];
  chosen: ReadonlySet<string>;
  rejectedAll: boolean;
  at: string;
}): HabitSignal[] {
  const out: HabitSignal[] = [];
  for (const original of input.proposed) {
    if (!isStudy(original)) continue;
    const edited = input.effective.find(f => f.id === original.id);
    const kept = !input.rejectedAll && input.chosen.has(original.id);
    if (!kept) {
      if (original.type === "add_study_session") out.push({ kind: "declined", at: input.at });
      continue;
    }
    if (original.type === "add_study_session") out.push({ kind: "accepted", at: input.at });
    if (!edited || !isStudy(edited) || edited.start === original.start) continue;
    const from = bandOf(original.start);
    const to = bandOf(edited.start);
    if (from && to && from !== to) out.push({ kind: "moved", from, to, at: input.at });
  }
  return out;
}

export function sanitizeHabits(raw: unknown): HabitSignal[] {
  if (!Array.isArray(raw)) return [];
  const out: HabitSignal[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const at = typeof e.at === "string" && e.at.length <= 40 && Number.isFinite(Date.parse(e.at)) ? e.at : null;
    if (!at) continue;
    if (e.kind === "moved" && DAY_BANDS.includes(e.from as DayBand) && DAY_BANDS.includes(e.to as DayBand) && e.from !== e.to) {
      out.push({ kind: "moved", from: e.from as DayBand, to: e.to as DayBand, at });
    } else if (e.kind === "declined" || e.kind === "accepted") out.push({ kind: e.kind, at });
  }
  return out.slice(-MAX_HABIT_SIGNALS);
}

export function addHabitSignals(list: readonly HabitSignal[], add: readonly HabitSignal[]): HabitSignal[] {
  return sanitizeHabits([...list, ...add]);
}

export type LearnedHabit = {
  /** The part of the day the student moved study time to most recently. */
  band: DayBand | null;
  /** The student turned down the last two starter sessions in a row. */
  skipStarter: boolean;
};

export function learnedHabit(signals: readonly HabitSignal[]): LearnedHabit {
  const moves = signals.filter((s): s is Extract<HabitSignal, { kind: "moved" }> => s.kind === "moved");
  const starters = signals.filter(s => s.kind === "declined" || s.kind === "accepted");
  const lastTwo = starters.slice(-2);
  return {
    band: moves.length ? moves[moves.length - 1].to : null,
    skipStarter: lastTwo.length === 2 && lastTwo.every(s => s.kind === "declined"),
  };
}

/** The study window narrowed to the learned part of the day, kept inside the student's own window. Null when they do not overlap. */
export function preferencesForHabit(prefs: Preferences, band: DayBand): Preferences | null {
  const want = BAND_WINDOW[band];
  const start = want.start > prefs.studyWindow.start ? want.start : prefs.studyWindow.start;
  const end = want.end < prefs.studyWindow.end ? want.end : prefs.studyWindow.end;
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  if (minutes(end) - minutes(start) < 60) return null;
  return { ...prefs, studyWindow: { start, end } };
}

/** The sentence the student hears when Compass used what it learned. */
export function habitSentence(habit: { band: DayBand }, used: boolean): string {
  return used
    ? `Last time you moved a study session to the ${habit.band}, so I put this one in the ${habit.band} too.`
    : `You usually move study time to the ${habit.band}, but the ${habit.band} is full, so I picked the next free time.`;
}

export const SKIP_STARTER_SENTENCE = "You turned down my last two starter sessions, so I have not added one this time. Ask me if you want one.";

/** Browser storage. Every call is wrapped, because storage can be blocked. */
export function readHabits(storage: Pick<Storage, "getItem"> | null = typeof localStorage === "undefined" ? null : localStorage): HabitSignal[] {
  try { return sanitizeHabits(JSON.parse(storage?.getItem(HABITS_KEY) ?? "[]")); } catch { return []; }
}

export function recordHabits(add: readonly HabitSignal[], storage: Pick<Storage, "getItem" | "setItem"> | null = typeof localStorage === "undefined" ? null : localStorage): boolean {
  if (!add.length || !storage) return false;
  try {
    storage.setItem(HABITS_KEY, JSON.stringify(addHabitSignals(readHabits(storage), add)));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(HABITS_EVENT));
    return true;
  } catch { return false; }
}
