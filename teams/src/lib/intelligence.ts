import { type Assignment, type ClassSession, COURSE_BY_ID, sessionDate } from "./data/academics.ts";
import { PLACE_BY_ID, ROOM_BY_CODE, footprintOf, placeCenter } from "./data/campus.ts";
import { EXAMS, examName } from "./calendar/semester.ts";
import { SLOTS, slotWindow, ymd, type LibraryBooking } from "./library/policy.ts";
import { asMalaysiaIso, type BusyBlock, type StudySession } from "./planning.ts";
import { classBlocksFrom, tasksFrom } from "./planning-demo.ts";
import { DEMO_NOW, timeOf } from "./time.ts";
import { checkFix } from "./updates/validate.ts";
import type { Fix, PersonalEvent, UpdatesProposal } from "./updates/types.ts";

export type IntelligenceContext = {
  classes: readonly ClassSession[];
  assignments: readonly Assignment[];
  studySessions: readonly StudySession[];
  personalEvents: readonly PersonalEvent[];
  bookings: readonly LibraryBooking[];
  submitted: string[];
  now?: Date;
};

export type Commitment = BusyBlock & { id: string; room?: string; kind: "class" | "exam" | "study" | "personal" | "booking" };
const minute = 60_000;
const ms = Date.parse;
const overlaps = (a: Pick<BusyBlock, "start" | "end">, b: Pick<BusyBlock, "start" | "end">) => ms(a.start) < ms(b.end) && ms(b.start) < ms(a.end);

export function extraHardBlocks(bookings: readonly LibraryBooking[]): BusyBlock[] {
  return [
    ...EXAMS.map(e => ({ label: examName(e), start: e.start, end: e.end })),
    ...bookings.filter(b => SLOTS[b.slot]).map(b => ({ label: "Library booking " + b.roomId, ...slotWindow(b.date, b.slot) })),
  ];
}

export function commitments(s: IntelligenceContext): Commitment[] {
  const classes = s.classes.filter(c => c.status !== "cancelled").map((c): Commitment => {
    const d = sessionDate(c);
    return { id: c.id, kind: "class", label: (COURSE_BY_ID[c.courseId]?.code ?? c.courseId) + " " + c.kind, room: c.room, start: asMalaysiaIso(d.start.getTime()), end: asMalaysiaIso(d.end.getTime()) };
  });
  return [
    ...classes,
    ...EXAMS.map((e): Commitment => ({ id: e.id, kind: "exam", label: examName(e), room: e.room, start: e.start, end: e.end })),
    ...s.studySessions.map((x): Commitment => ({ ...x, label: x.title, kind: "study" })),
    ...s.personalEvents.map((e): Commitment => ({ ...e, label: e.title, room: e.place, kind: "personal" })),
    ...s.bookings.filter(b => SLOTS[b.slot]).map((b): Commitment => ({ id: b.id, kind: "booking", label: "Library booking " + b.roomId, room: b.roomId, ...slotWindow(b.date, b.slot) })),
  ].filter(b => Number.isFinite(ms(b.start)) && ms(b.end) > ms(b.start)).sort((a,b) => ms(a.start) - ms(b.start));
}

export function placeId(room: string | undefined): string | null {
  if (!room) return null;
  const key = room.toUpperCase().trim();
  const id = key === "D6" ? "CANTEEN" : key === "LIBRARY" ? "A3" : key === "LAKEFRONT" || key === "LAKEFRONT CAFE" ? "CAFE" : ROOM_BY_CODE[key]?.place ?? key;
  return PLACE_BY_ID[id] ? id : null;
}

export function normalizePlaceLabel(place: string | undefined): string | null {
  if (!place) return null;
  const trimmed = place.trim();
  if (!trimmed) return null;
  const upper = trimmed.toUpperCase();
  if (upper === "D6" || upper === "CANTEEN") return "D6";
  if (upper === "LIBRARY" || upper === "A3-LIB") return "A3-LIB";
  if (upper === "CAFE" || upper === "LAKEFRONT" || upper === "LAKEFRONT CAFE") return "CAFE";
  if (placeId(upper)) return upper;
  return null;
}

export type FreeWindow = { startMs: number; endMs: number; start: string; end: string; minutes: number };

/** Compute non-overlapping free windows within [windowStartMs, windowEndMs] against sorted or unsorted busy blocks. */
export function freeWindowsBetween(blocks: readonly Pick<BusyBlock, "start" | "end">[], windowStartMs: number, windowEndMs: number, minMinutes = 15): FreeWindow[] {
  if (windowEndMs <= windowStartMs) return [];
  const merged: Array<[number, number]> = [];
  const sorted = blocks
    .map((b) => [Math.max(windowStartMs, ms(b.start)), Math.min(windowEndMs, ms(b.end))] as [number, number])
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((a, b) => a[0] - b[0]);
  for (const [a, b] of sorted) {
    const last = merged[merged.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  const out: FreeWindow[] = [];
  let cursor = windowStartMs;
  for (const [a, b] of merged) {
    if (a > cursor) {
      const mins = Math.floor((a - cursor) / minute);
      if (mins >= minMinutes) out.push({ startMs: cursor, endMs: a, start: asMalaysiaIso(cursor), end: asMalaysiaIso(a), minutes: mins });
    }
    cursor = Math.max(cursor, b);
  }
  if (windowEndMs > cursor) {
    const mins = Math.floor((windowEndMs - cursor) / minute);
    if (mins >= minMinutes) out.push({ startMs: cursor, endMs: windowEndMs, start: asMalaysiaIso(cursor), end: asMalaysiaIso(windowEndMs), minutes: mins });
  }
  return out;
}

/** Approximate geometry, not pathfinding. No claims about open paths, lifts, queues or live location. */
export function estimateWalk(from: string, to: string): number | null {
  const a = placeId(from), b = placeId(to);
  if (!a || !b) return null;
  const p = PLACE_BY_ID[a], q = PLACE_BY_ID[b];
  if ((!footprintOf(p) && !p.point) || (!footprintOf(q) && !q.point)) return null;
  const [x,y] = placeCenter(p), [u,v] = placeCenter(q);
  return Math.max(3, Math.ceil(Math.hypot(x-u,y-v) * 1.4 / 65) + 3);
}

export type GapOverrides = {
  origin?: string;
  destination?: string;
  requestedMinutes?: number;
  activityMinutes?: number;
};

export type GapOption = { title: string; place: string; outbound: number; activity: number; onward: number; buffer: number; total: number; fits: boolean; note: string };
export type GapResult = { minutes: number; availableMinutes: number; origin: string | null; originExplicit: boolean; destination?: string | null; next: { label: string; start: string; room?: string } | null; until: string; options: GapOption[]; notes: string[] };

export function detectGapDestination(prompt: string): string | null {
  const destMatch = prompt.match(/\b(?:to|at|in|visit|try|go to|eat at|lunch at|dinner at)\s+(D6|CANTEEN|LY3|CAFE|lakefront(?:\s+caf[eé])?|library|A3-LIB)\b/i);
  if (destMatch?.[1]) return normalizePlaceLabel(destMatch[1]);
  const bare = prompt.match(/\b(LY3|D6|CANTEEN|CAFE)\b/i);
  if (bare?.[1] && !new RegExp(`\\b(?:from|(?:i am|i'm|im)\\s+(?:at|in)|currently\\s+(?:at|in))\\s+${bare[1]}\\b`, "i").test(prompt)) {
    return normalizePlaceLabel(bare[1]);
  }
  return null;
}

export function smartGap(prompt: string, s: IntelligenceContext, overrides?: GapOverrides): GapResult {
  const now = s.now ?? DEMO_NOW;
  const start = now.getTime(), date = ymd(start);
  const all = commitments(s);
  const day = all.filter(b => ymd(ms(b.start)) === date || ymd(ms(b.end)) === date);
  const current = day.find(b => ms(b.start) <= start && start < ms(b.end));
  const next = day.find(b => ms(b.start) > start);
  const last = day.filter(b => ms(b.end) <= start).sort((a,b) => ms(b.end)-ms(a.end))[0];
  const explicitPrompt = prompt.match(/\b(?:from|(?:i am|i'm|im) (?:at|in)|currently (?:at|in))\s+(library|D6|CANTEEN|(?:A[1-5]|D[1-5]|LY[1-9])(?:-[A-Z0-9]+)?|CAFE)\b/i)?.[1];
  const explicit = overrides?.origin && placeId(overrides.origin) ? overrides.origin.toUpperCase() : explicitPrompt && placeId(explicitPrompt) ? explicitPrompt.toUpperCase() : undefined;
  const origin = explicit ?? (last?.room && placeId(last.room) ? last.room : null);
  const requestedMatch = prompt.match(/\b(\d{1,3})\s*[- ]?\s*(?:minutes?|mins?)\b/i);
  const requestedValue = overrides?.requestedMinutes ?? (requestedMatch ? Number(requestedMatch[1]) : undefined);
  const cap = requestedValue ? Math.max(5, Math.min(180, requestedValue)) : 180;
  const limit = next ? ms(next.start) : start + (requestedValue ? cap * minute : 0);
  const availableMinutes = current ? 0 : Math.max(0, Math.min(180, Math.floor((limit-start)/minute)));
  const minutes = Math.min(cap, availableMinutes);
  const destination = overrides?.destination ? normalizePlaceLabel(overrides.destination) : detectGapDestination(prompt);
  const notes = ["Fictional timetable and saved browser plans. Time is the fixed demo clock.", "Walking estimates use campus footprint distances with a detour allowance and indoor margin, not surveyed routes. Opening hours and queues are unknown."];
  if (current) notes.unshift("You already have " + current.label + " until " + timeOf(new Date(current.end)) + ".");
  if (requestedValue && requestedValue > availableMinutes && availableMinutes > 0) {
    notes.unshift(`Requested ${requestedValue} minutes, capped at ${availableMinutes} minutes available before ${next?.label ?? "your next commitment"}.`);
  }
  if (!explicit && origin) notes.push("Assuming you are still near your last commitment (" + origin + "). State your current location if different.");
  if (!origin) notes.push("Current location is unknown. Ask again with a starting building, for example from A3.");
  if (!next || !placeId(next.room)) notes.push("No known location for your next commitment; onward travel cannot be verified.");
  const tasks = tasksFrom(s.assignments, s.submitted).filter(t => t.status !== "submitted" && t.status !== "overdue" && ms(t.due) > start).sort((a,b) => ms(a.due)-ms(b.due));
  const mealActivity = overrides?.activityMinutes ?? 25;
  const baseCandidates = [
    { title: "Lunch at D6 Cafeteria", place: "CANTEEN", activity: mealActivity, note: `Assumed ${mealActivity} minutes for ordering and eating; queues may take longer.` },
    { title: tasks[0] ? "Revise " + tasks[0].title : "Quick revision at the library", place: "A3-LIB", activity: 15, note: tasks[0] ? "Earliest outstanding deadline: " + tasks[0].due.slice(0,16).replace("T"," ") : "Short revision, no room reservation." },
    { title: "Get a drink at D6", place: "CANTEEN", activity: 5, note: "Assumed five minutes; no live queue data." },
  ];
  const candidates = destination === "LY3"
    ? [
        { title: "Lunch at LY3 Cafeteria", place: "LY3", activity: mealActivity, note: `Assumed ${mealActivity} minutes for ordering and eating at LY3; queues may take longer.` },
        baseCandidates[0],
        baseCandidates[1],
      ]
    : destination === "CAFE"
      ? [
          { title: "Snack or lunch at Lakefront Cafe", place: "CAFE", activity: Math.min(20, mealActivity), note: "Assumed 20 minutes at Lakefront Cafe; queues and seating are unknown." },
          baseCandidates[0],
          baseCandidates[1],
        ]
      : destination === "A3-LIB"
        ? [baseCandidates[1], baseCandidates[0], baseCandidates[2]]
        : baseCandidates;
  const options: GapOption[] = [];
  if (origin && next?.room && availableMinutes > 0) for (const a of candidates) {
    const outbound = estimateWalk(origin, a.place), onward = estimateWalk(a.place, next.room);
    if (outbound === null || onward === null) continue;
    const buffer = 5, total = outbound + a.activity + onward + buffer;
    options.push({ ...a, outbound, onward, buffer, total, fits: total <= minutes });
  }
  return { minutes, availableMinutes, origin, originExplicit: !!explicit, destination, next: next ? { label: next.label, start: next.start, room: next.room } : null, until: asMalaysiaIso(start+minutes*minute), options, notes };
}

export type RecoveryResult = { date: string; conflicts: { label: string; with: string; resolution: string }[]; proposal: UpdatesProposal };
/** Only propose future, same-day moves of saved study sessions that actually clash.
 * Library bookings, classes and personal commitments never get moved automatically. */
export function recoverDay(s: IntelligenceContext): RecoveryResult {
  const now = s.now ?? DEMO_NOW, date = ymd(now.getTime());
  const all = commitments(s);
  const hard = all.filter(b => b.kind !== "study");
  const day = all.filter(b => ymd(ms(b.start)) === date && ms(b.end) > now.getTime());
  const conflicts: RecoveryResult["conflicts"] = [];
  const proposal: UpdatesProposal = { fixes: [], rejected: [], notes: ["Fictional demo. Only your saved study sessions can be moved; no university records or library bookings are changed."] };
  const tasks = tasksFrom(s.assignments, s.submitted);
  const ctx = { now: asMalaysiaIso(now.getTime()), tasks, classBlocks: [...classBlocksFrom(s.classes), ...extraHardBlocks(s.bookings)], changeIds: new Set<string>() };
  let sessions = [...s.studySessions];
  for (const b of day.filter(b => b.kind === "study")) {
    const hits = hard.filter(h => overlaps(b,h));
    if (!hits.length) continue;
    const session = sessions.find(x => x.id === b.id);
    if (!session) continue;
    const duration = ms(session.end) - ms(session.start);
    let fix: Fix | undefined;
    if (ms(session.start) >= now.getTime() && duration >= 30*minute && duration <= 180*minute) {
      const first = Math.ceil(Math.max(now.getTime(), ms(date+"T09:00:00+08:00")) / (15*minute)) * 15*minute;
      const end = ms(date+"T21:00:00+08:00");
      for (let t = first; t+duration <= end; t += 15*minute) {
        const candidate: Fix = { id: "recovery-"+session.id, type: "move_study_session", sessionId: session.id, start: asMalaysiaIso(t), end: asMalaysiaIso(t+duration), reason: "Clashes with " + hits.map(h=>h.label).join(", ").slice(0,170), source: "Demo timetable and saved plans" };
        if (hard.some(h => overlaps(candidate,h))) continue;
        if (!checkFix(candidate,{ studySessions:sessions, personalEvents:[...s.personalEvents], reminders:[] },ctx).ok) continue;
        fix = candidate; break;
      }
    }
    const withLabel = hits.map(h=>h.label).join(", ");
    if (fix && fix.type === "move_study_session") {
      proposal.fixes.push(fix);
      sessions = sessions.map(x => x.id === session.id ? {...x,start:fix.start,end:fix.end} : x);
      conflicts.push({ label: b.label, with: withLabel, resolution: "Suggested " + timeOf(new Date(fix.start)) + " to " + timeOf(new Date(fix.end)) });
    } else {
      conflicts.push({ label: b.label, with: withLabel, resolution: "No safe same-day move found. Review manually." });
      proposal.rejected.push({ summary: b.label, error: "No safe same-day move found." });
    }
  }
  for (const b of day.filter(b => b.kind === "booking" || b.kind === "personal")) {
    const hits = hard.filter(h => h.id !== b.id && (h.kind === "class" || h.kind === "exam") && overlaps(b,h));
    if (hits.length) {
      const withLabel = hits.map(h=>h.label).join(", ");
      conflicts.push({ label:b.label, with:withLabel, resolution:"Review manually; no cancellation or move made." });
      proposal.notes.push(b.label + " clashes with " + withLabel + ". Review it manually.");
    }
  }
  return { date, conflicts, proposal };
}

export const isGapRequest = (s: string) => /\b(gap|free time|free minutes|between classes|can i (?:eat|have lunch|go to (?:D6|LY3|CANTEEN|CAFE|the (?:canteen|cafeteria))|grab (?:food|a drink))|lunch (?:at|in|before)|time for (?:lunch|food|a meal)|\d{1,3}\s*[- ]?\s*(?:minutes?|mins?)\s*(?:free|break|until|before|to eat))\b/i.test(s);
export const isRecoveryRequest = (s: string) => /\b(recover (?:my|the) day|fix my (?:day|schedule|plan)|replan (?:my|the) day|re-?plan my (?:day|schedule)|repair my (?:day|schedule)|resolve (?:my |today's )?(?:schedule )?(?:clashes|conflicts)|reschedule my day)\b/i.test(s);
