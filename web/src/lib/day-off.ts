import { COURSE_BY_ID, STUDENT, type Assignment, type ClassSession } from "./data/academics.ts";
import { extraHardBlocks } from "./intelligence.ts";
import { LEAVE_REASON_INFO, addDays, classesMissed, draftLeave, isLeaveRequest, rangeLabel, ymdLabel, type LeaveDraft } from "./leave.ts";
import { LIBRARY_ROOM_BY_ID } from "./library/rooms.ts";
import { SLOTS, checkCancel, type LibraryBooking } from "./library/policy.ts";
import { classBlocksFrom } from "./planning-demo.ts";
import { asMalaysiaIso, type BusyBlock, type StudySession } from "./planning.ts";
import { DEMO_NOW } from "./time.ts";
import type { Fix, PersonalEvent } from "./updates/types.ts";

/**
 * One sentence such as "I'm sick tomorrow" becomes one plan: the leave slip, a short note to each lecturer whose
 * class is missed, study sessions moved off those days and library bookings on those days cancelled. Code builds
 * every part, so the card never depends on what a model says. Nothing here saves anything: the student reviews the
 * card, attaches proof and approves once, and one Undo puts everything back.
 */

export type DayOffMail = { id: string; courseId: string; to: { name: string; email: string }; subject: string; body: string };
export type DayOffBooking = { id: string; label: string; canCancel: boolean; note?: string };

export type DayOffPlan = {
  leave: LeaveDraft;
  datesAssumed: boolean;
  /** For example "Tue 24 Nov". */
  days: string;
  classCount: number;
  mails: DayOffMail[];
  /** move_study_session or remove_study_session fixes, checked again when the student approves. */
  moves: Fix[];
  bookings: DayOffBooking[];
  /** Exams or deadlines inside the leave that a slip does not cover. */
  warnings: string[];
};

export type DayOffSources = {
  classes: readonly ClassSession[];
  assignments: readonly Assignment[];
  studySessions: readonly StudySession[];
  bookings: readonly LibraryBooking[];
  personalEvents: readonly PersonalEvent[];
  submitted: readonly string[];
};

const SICK = /\b(sick|unwell|ill|fever|flu|cold|covid|mc|medical leave|not feeling well|doctor|clinic|hospital)\b/i;

/** "I'm sick tomorrow", "I have a fever today", "I'll be on MC tomorrow". Only sickness: other leave keeps the plain slip. */
export function isSickDayRequest(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 300 || !SICK.test(t)) return false;
  const me = /\b(i|i'?m|i am|i'?ll|i will|i have|i've|my)\b/i.test(t);
  if (!me) return false;
  const when = /\b(today|tomorrow|tmr|tonight|this (morning|afternoon)|monday|tuesday|wednesday|thursday|friday|mon|tue|wed|thu|fri)\b/i.test(t);
  return isLeaveRequest(t) || when;
}

const myDay = (iso: string) => asMalaysiaIso(Date.parse(iso)).slice(0, 10);
const overlaps = (a: { start: string; end: string }, b: { start: string; end: string }) => Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);
const at = (day: string, hhmm: string) => `${day}T${hhmm}:00+08:00`;
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

/** "Dr. Lim (demo)" becomes dr.lim@demo.invalid, the same pattern as the demo inbox. Nothing is ever delivered. */
export function lecturerAddress(name: string): string {
  const clean = name.replace(/\s*\(demo\)\s*$/i, "").toLowerCase().replace(/[^a-z. ]/g, "").replace(/\.\s*/g, ".").replace(/\s+/g, ".");
  return `${clean || "lecturer"}@demo.invalid`;
}

export function sickMail(courseId: string, missed: { date: string; session: ClassSession }[], leaveId = "my leave slip"): DayOffMail {
  const course = COURSE_BY_ID[courseId];
  const name = course?.lecturer ?? "Course lecturer (demo)";
  const first = name.replace(/\s*\(demo\)\s*$/i, "").trim();
  const what = missed.map((m) => `${m.session.kind.toLowerCase()} on ${ymdLabel(m.date)} at ${m.session.start}`).join(" and ");
  const body = `Dear ${first},\n\nI am unwell and will miss the ${course?.code ?? courseId} ${what}. I have filed ${leaveId} with my medical certificate on the leave page.\n\nI will go through the material and catch up. Please let me know if there is anything I should hand in or prepare.\n\nThank you.\n\nKind regards,\n${STUDENT.name}\n${STUDENT.id}, ${STUDENT.programme}`;
  return { id: `mail-${courseId}`, courseId, to: { name, email: lecturerAddress(name) }, subject: `Absent from ${course?.code ?? courseId} on ${ymdLabel(missed[0].date)} (${STUDENT.id})`, body };
}

/** The first free time of the same length on a later day, keeping the same clock time if it is free. */
function freeSlot(session: StudySession, after: string, busy: BusyBlock[], taken: { start: string; end: string }[], due: string | null): { start: string; end: string } | null {
  const length = Math.round((Date.parse(session.end) - Date.parse(session.start)) / 60_000);
  const keep = Number(asMalaysiaIso(Date.parse(session.start)).slice(11, 13)) * 60 + Number(asMalaysiaIso(Date.parse(session.start)).slice(14, 16));
  for (let d = 1; d <= 6; d++) {
    const day = addDays(after, d);
    const starts = [keep, ...Array.from({ length: 24 }, (_, i) => 9 * 60 + i * 30).filter((m) => m !== keep)];
    for (const from of starts) {
      if (from < 9 * 60 || from + length > 21 * 60) continue;
      const slot = { start: at(day, hhmm(from)), end: at(day, hhmm(from + length)) };
      if (due && Date.parse(slot.end) > Date.parse(due)) continue;
      if (busy.some((b) => overlaps(b, slot)) || taken.some((t) => overlaps(t, slot))) continue;
      return slot;
    }
  }
  return null;
}

export function planDayOff(text: string, sources: DayOffSources, now: Date = DEMO_NOW): DayOffPlan {
  const made = draftLeave(text, now);
  const leave: LeaveDraft = { ...made.draft, reason: "sick" };
  const { start, end } = leave;
  const inLeave = (iso: string) => { const d = myDay(iso); return d >= start && d <= end; };

  const missed = classesMissed(start, end, sources.classes).filter((m) => !m.cancelled);
  const byCourse = new Map<string, typeof missed>();
  for (const m of missed) byCourse.set(m.session.courseId, [...(byCourse.get(m.session.courseId) ?? []), m]);
  const mails = [...byCourse.entries()].map(([courseId, list]) => sickMail(courseId, list));

  const cancelling = sources.bookings.filter((b) => b.date >= start && b.date <= end);
  const bookings = cancelling.map((b): DayOffBooking => {
    const check = checkCancel(b, now);
    const room = LIBRARY_ROOM_BY_ID[b.roomId];
    return { id: b.id, label: `${room?.name ?? b.roomId}, ${ymdLabel(b.date)}, ${SLOTS[b.slot]?.start ?? ""} to ${SLOTS[b.slot]?.end ?? ""}`, canCancel: check.ok, ...(check.ok ? {} : { note: check.error }) };
  });

  const nowIso = asMalaysiaIso(now.getTime());
  const keptBookings = sources.bookings.filter((b) => !cancelling.some((c) => c.id === b.id && checkCancel(c, now).ok));
  const busy: BusyBlock[] = [
    ...classBlocksFrom(sources.classes),
    ...extraHardBlocks(keptBookings),
    ...sources.personalEvents.map((e) => ({ label: e.title, start: e.start, end: e.end })),
  ];
  const affected = sources.studySessions.filter((s) => inLeave(s.start) && Date.parse(s.end) > Date.parse(nowIso));
  const taken = sources.studySessions.filter((s) => !affected.some((a) => a.id === s.id)).map((s) => ({ start: s.start, end: s.end }));
  const moves: Fix[] = affected.map((s) => {
    const due = sources.assignments.find((a) => a.id === s.taskId)?.due ?? null;
    const slot = freeSlot(s, end, busy, taken, due);
    if (!slot) return { id: `dayoff-remove-${s.id}`, type: "remove_study_session", sessionId: s.id, reason: `You are off sick then and I found no free time before it is due, so I suggest dropping it.`, source: "Your plan" };
    taken.push(slot);
    return { id: `dayoff-move-${s.id}`, type: "move_study_session", sessionId: s.id, start: slot.start, end: slot.end, reason: `You are off sick on ${ymdLabel(myDay(s.start))}, so I suggest moving ${s.title} to the next free time.`, source: "Your plan" };
  });

  const warnings: string[] = [];
  for (const a of sources.assignments) {
    if (a.status === "submitted" || sources.submitted.includes(a.id) || !inLeave(a.due)) continue;
    warnings.push(`${COURSE_BY_ID[a.courseId]?.code ?? a.courseId} ${a.title} is still due ${ymdLabel(myDay(a.due))}. Leave does not move a deadline.`);
  }

  return { leave, datesAssumed: made.datesAssumed, days: rangeLabel(start, end), classCount: missed.length, mails, moves, bookings, warnings };
}

/** One line for the chat: what the plan covers, counted. */
export function dayOffSummary(plan: DayOffPlan): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const moved = plan.moves.filter((f) => f.type === "move_study_session").length;
  const dropped = plan.moves.length - moved;
  const cancels = plan.bookings.filter((b) => b.canCancel).length;
  const parts = [
    "a leave slip",
    plan.mails.length ? `${n(plan.mails.length, "email", "emails")} to your lecturers` : "",
    moved ? `${n(moved, "study session", "study sessions")} moved` : "",
    dropped ? `${n(dropped, "study session", "study sessions")} to drop` : "",
    cancels ? `${n(cancels, "library booking", "library bookings")} to cancel` : "",
  ].filter(Boolean);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0];
  return `For ${plan.days} I prepared ${list}. You attach your ${LEAVE_REASON_INFO.sick.proof.toLowerCase()} and approve once, and one Undo puts everything back.`;
}
