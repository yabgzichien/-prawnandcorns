import { ASSIGNMENTS, CLASSES, COURSE_BY_ID, STUDENT, type Assignment, type ClassSession } from "./data/academics.ts";
import { EXAMS, examName, type Exam } from "./calendar/semester.ts";
import { DEMO_NOW } from "./time.ts";

/**
 * A leave slip is filed on the university's leave page (not by email). The student gives a reason, the dates and
 * proof, sees which classes they will miss, and confirms. This module holds the rules and never submits anything:
 * the student confirms, and the slip is only saved in this browser. The demo contacts no real office.
 */

export type LeaveReason = "sick" | "bereavement" | "emergency";
export const LEAVE_REASONS: readonly LeaveReason[] = ["sick", "bereavement", "emergency"];

export const LEAVE_REASON_INFO: Record<LeaveReason, { label: string; proof: string; hint: string }> = {
  sick: { label: "Sick", proof: "Doctor's medical certificate", hint: "A medical certificate from a doctor or clinic that covers these dates." },
  bereavement: { label: "Death of a close relative", proof: "Supporting document", hint: "For example a death certificate, funeral notice or an official letter that names the relative." },
  emergency: { label: "Emergency", proof: "Supporting document", hint: "For example a hospital letter, an accident or police report, or an official letter that shows what happened." },
};

export type LeaveProof = { name: string; size: number };

/** What the student fills in. Dates are Malaysia calendar days as YYYY-MM-DD. */
export type LeaveDraft = {
  reason: LeaveReason;
  start: string;
  end: string;
  /** The student's own words about why they are absent. */
  note: string;
  proof: LeaveProof | null;
};

export type MissedClass = { date: string; session: ClassSession; cancelled: boolean };

export type LeaveSlip = {
  id: string;
  reason: LeaveReason;
  start: string;
  end: string;
  note: string;
  proof: LeaveProof;
  /** Ids of the timetable classes the leave covers, with the date of each one. */
  missed: { date: string; classId: string }[];
  submittedAt: string;
};

export const MAX_LEAVE_DAYS = 14;
export const MAX_SAVED_SLIPS = 10;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
export const PROOF_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"] as const;

/* ---------- dates ---------- */

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const utc = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isYmd = (v: unknown): v is string => typeof v === "string" && YMD.test(v) && fromUtc(utc(v)) === v;
export const addDays = (ymd: string, n: number) => fromUtc(utc(ymd) + n * 86_400_000);
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000);
/** Monday is 0, like the timetable. */
export const weekdayIndex = (ymd: string) => (new Date(utc(ymd)).getUTCDay() + 6) % 7;
/** Today in Malaysia time. */
export const todayYmd = (now: Date = DEMO_NOW) => fromUtc(now.getTime() + 8 * 3_600_000);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const ymdLabel = (ymd: string) => `${DAYS[weekdayIndex(ymd)]} ${Number(ymd.slice(8))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]}`;
export const rangeLabel = (start: string, end: string) => (start === end ? ymdLabel(start) : `${ymdLabel(start)} to ${ymdLabel(end)}`);

const DAY_WORDS: [RegExp, number][] = [
  [/\bmon(?:day)?\b/, 0], [/\btue(?:s|sday)?\b/, 1], [/\bwed(?:nesday)?\b/, 2], [/\bthu(?:r|rs|rsday)?\b/, 3], [/\bfri(?:day)?\b/, 4], [/\bsat(?:urday)?\b/, 5], [/\bsun(?:day)?\b/, 6],
];
const COUNT_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, a: 1 };

/** The dates a message talks about. With nothing said, it is today and the card says the date was assumed. */
export function parseLeaveDates(text: string, now: Date = DEMO_NOW): { start: string; end: string; assumed: boolean } {
  const t = text.toLowerCase();
  const today = todayYmd(now);
  const iso = [...t.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)].map((m) => m[1]).filter(isYmd);
  if (iso.length > 0) {
    const [a, b = iso[0]] = iso;
    return a <= b ? { start: a, end: b, assumed: false } : { start: b, end: a, assumed: false };
  }
  let start = today;
  let assumed = true;
  if (/\btomorrow\b/.test(t)) { start = addDays(today, 1); assumed = false; }
  else if (/\bto ?day\b/.test(t)) { assumed = false; }
  else {
    for (const [re, idx] of DAY_WORDS) {
      if (!re.test(t)) continue;
      let ahead = (idx - weekdayIndex(today) + 7) % 7;
      if (ahead === 0 && /\bnext\b/.test(t)) ahead = 7;
      start = addDays(today, ahead);
      assumed = false;
      break;
    }
  }
  const count = t.match(/\b(?:for|next|the next)\s+(\d{1,2}|one|two|three|four|five|six|seven)\s+days?\b/) ?? t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven)[- ]days?\b/);
  const n = count ? (COUNT_WORDS[count[1]] ?? Number(count[1])) : 1;
  const days = Math.min(Math.max(n, 1), MAX_LEAVE_DAYS);
  return { start, end: addDays(start, days - 1), assumed: assumed && !count };
}

/* ---------- reading the request ---------- */

const SICK = /\b(sick|ill|unwell|fever|flu|cough|migraine|headache|vomit\w*|stomach ?ache|food poisoning|dengue|covid|injur\w*|medical|mc|doctor|clinic|hospital)\b/;
const BEREAVEMENT = /\b(passed away|passed on|pass(?:es)? away|died|death|funeral|bereave\w*|wake)\b/;
const EMERGENCY = /\b(emergency|accident|urgent family|house fire|fire at home|flood at home|police|court)\b/;

export function detectLeaveReason(text: string): LeaveReason | null {
  const t = text.toLowerCase();
  if (BEREAVEMENT.test(t)) return "bereavement";
  if (EMERGENCY.test(t)) return "emergency";
  if (SICK.test(t)) return "sick";
  return null;
}

const ABSENT_WORD = /\b(class|classes|lecture|lectures|tutorials?|labs?|school|uni|university|attend|absent|absence|leave|miss)\b/;
const CANNOT_ATTEND = /\b(?:can(?:no|')?t|cannot|unable to|not able to|won'?t be able to|am not able to)\b.{0,24}\b(?:attend|go to|come to|make it to|be in)\b.{0,16}\b(?:class(?:es)?|lectures?|tutorials?|labs?|school|uni|university)\b/;

/** Is this message about being away from class? Matches "apply for sick leave" and "I cannot attend class today because I am sick", not "leave a review". */
export function isLeaveRequest(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(sick|medical|emergency|compassionate|bereavement|casual|annual)\s+leave\b/.test(t)) return true;
  if (/\bleave (?:slip|application|form|of absence)\b|\bmedical certificate\b|\babsence (?:slip|form)\b/.test(t)) return true;
  if (/\b(?:apply|applying|request|requesting|file|filing|book|booking|submit|take|taking|need|want|get)\b.{0,24}\bleave\b/.test(t) && !/\bleave (?:a|the|my|it|me|them)\b/.test(t)) return true;
  if (CANNOT_ATTEND.test(t)) return true;
  if (/\babsent\b/.test(t) && /\b(class|classes|lecture|today|tomorrow)\b/.test(t)) return true;
  if (BEREAVEMENT.test(t) && ABSENT_WORD.test(t)) return true;
  return false;
}

/** The words that carry the reason, without the request wrapper ("help me apply for a sick leave"). */
export function extractLeaveNote(text: string): string {
  const cleaned = text
    .replace(/[,;]?\s*(?:please\s+)?(?:can you\s+)?help me\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?\s]+$/, "");
  const out = cleaned.length >= 8 ? cleaned : text.trim().replace(/\s+/g, " ");
  return (out.charAt(0).toUpperCase() + out.slice(1)).slice(0, 300);
}

export function draftLeave(text: string, now: Date = DEMO_NOW): { draft: LeaveDraft; datesAssumed: boolean; reasonAssumed: boolean } {
  const reason = detectLeaveReason(text);
  const dates = parseLeaveDates(text, now);
  return { draft: { reason: reason ?? "sick", start: dates.start, end: dates.end, note: extractLeaveNote(text), proof: null }, datesAssumed: dates.assumed, reasonAssumed: reason === null };
}

/* ---------- what the leave covers ---------- */

/** Timetable classes that fall on the given days. The demo timetable repeats every week from Monday to Friday. */
export function classesMissed(start: string, end: string, classes: readonly ClassSession[] = CLASSES): MissedClass[] {
  if (!isYmd(start) || !isYmd(end) || end < start) return [];
  const out: MissedClass[] = [];
  for (let d = start, guard = 0; d <= end && guard <= MAX_LEAVE_DAYS; d = addDays(d, 1), guard++) {
    const day = weekdayIndex(d);
    for (const session of classes.filter((c) => c.day === day).sort((a, b) => a.start.localeCompare(b.start))) {
      out.push({ date: d, session, cancelled: session.status === "cancelled" });
    }
  }
  return out;
}

export type LeaveWarning = { kind: "exam" | "deadline"; text: string };

/** Things a leave slip does not excuse. Code finds them, so the card never depends on what a model says. */
export function leaveWarnings(start: string, end: string, assignments: readonly Assignment[] = ASSIGNMENTS, exams: readonly Exam[] = EXAMS, submitted: readonly string[] = []): LeaveWarning[] {
  const out: LeaveWarning[] = [];
  const inRange = (iso: string) => { const d = fromUtc(Date.parse(iso) + 8 * 3_600_000); return d >= start && d <= end; };
  for (const e of exams) {
    if (inRange(e.start)) out.push({ kind: "exam", text: `${examName(e)} is on ${ymdLabel(fromUtc(Date.parse(e.start) + 8 * 3_600_000))}. A class leave slip does not cover an exam. Contact the Exam Office with your proof as well.` });
  }
  for (const a of assignments) {
    if (a.status === "submitted" || submitted.includes(a.id) || !inRange(a.due)) continue;
    out.push({ kind: "deadline", text: `${COURSE_BY_ID[a.courseId]?.code ?? a.courseId} ${a.title} is due ${ymdLabel(fromUtc(Date.parse(a.due) + 8 * 3_600_000))}. Leave does not move a deadline. Ask your lecturer if you need more time.` });
  }
  return out;
}

/* ---------- checks ---------- */

export type LeaveProblem = { field: "reason" | "dates" | "note" | "proof"; message: string };

export function proofProblem(file: { name: string; size: number }): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!PROOF_EXTENSIONS.includes(ext as (typeof PROOF_EXTENSIONS)[number])) return "Attach a PDF, JPG or PNG file.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > MAX_PROOF_BYTES) return "That file is over 5 MB. Attach a smaller copy.";
  return null;
}

/** Every rule a slip must pass before it can be saved. Run again on confirm, whatever the form showed. */
export function checkLeave(d: LeaveDraft, now: Date = DEMO_NOW): LeaveProblem[] {
  const out: LeaveProblem[] = [];
  if (!LEAVE_REASONS.includes(d.reason)) out.push({ field: "reason", message: "Choose why you are absent." });
  if (!isYmd(d.start) || !isYmd(d.end)) out.push({ field: "dates", message: "Choose the first and last day you are absent." });
  else if (d.end < d.start) out.push({ field: "dates", message: "The last day cannot be before the first day." });
  else if (daysBetween(d.start, d.end) + 1 > MAX_LEAVE_DAYS) out.push({ field: "dates", message: `One slip covers at most ${MAX_LEAVE_DAYS} days. For longer, contact the Academic Affairs Office.` });
  else if (daysBetween(d.start, todayYmd(now)) > 14) out.push({ field: "dates", message: "A slip cannot start more than 14 days ago. Contact the Academic Affairs Office." });
  if (d.note.trim().length < 5) out.push({ field: "note", message: "Write a short reason for being absent." });
  if (d.note.length > 300) out.push({ field: "note", message: "Keep the reason under 300 characters." });
  if (!d.proof) out.push({ field: "proof", message: `Attach your proof: ${LEAVE_REASON_INFO[d.reason]?.proof.toLowerCase() ?? "a supporting document"}.` });
  else { const p = proofProblem(d.proof); if (p) out.push({ field: "proof", message: p }); }
  return out;
}

export const nextSlipId = (existing: readonly LeaveSlip[]) => `LV-${1001 + existing.length}`;

export function slipFrom(d: LeaveDraft, id: string, submittedAt: string): LeaveSlip {
  return {
    id, reason: d.reason, start: d.start, end: d.end, note: d.note.trim().slice(0, 300),
    proof: { name: d.proof!.name.slice(0, 120), size: d.proof!.size },
    missed: classesMissed(d.start, d.end).filter((m) => !m.cancelled).map((m) => ({ date: m.date, classId: m.session.id })),
    submittedAt,
  };
}

const MY_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/;

export function sanitizeSlips(raw: unknown): LeaveSlip[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: LeaveSlip[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const s = e as Partial<LeaveSlip>;
    if (typeof s.id !== "string" || !/^LV-\d{4,6}$/.test(s.id) || seen.has(s.id)) continue;
    if (!LEAVE_REASONS.includes(s.reason as LeaveReason) || !isYmd(s.start) || !isYmd(s.end) || s.end < s.start) continue;
    if (typeof s.note !== "string" || s.note.length === 0 || s.note.length > 300) continue;
    if (!s.proof || typeof s.proof.name !== "string" || s.proof.name.length === 0 || s.proof.name.length > 120 || typeof s.proof.size !== "number" || !(s.proof.size > 0)) continue;
    if (typeof s.submittedAt !== "string" || !MY_ISO.test(s.submittedAt)) continue;
    const known = new Set(CLASSES.map((c) => c.id));
    const missed = Array.isArray(s.missed) ? s.missed.filter((m) => m && isYmd(m.date) && typeof m.classId === "string" && known.has(m.classId)).slice(0, 80) : [];
    seen.add(s.id);
    out.push({ id: s.id, reason: s.reason as LeaveReason, start: s.start, end: s.end, note: s.note, proof: { name: s.proof.name, size: s.proof.size }, missed, submittedAt: s.submittedAt });
  }
  return out.slice(0, MAX_SAVED_SLIPS);
}

/** "Alex Tan (CYS2404000)" for the slip header. */
export const slipOwner = () => `${STUDENT.name} (${STUDENT.id})`;
