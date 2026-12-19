import { COURSE_BY_ID, COURSES, type ClassSession, type Course, type Notice } from "./data/academics.ts";
import { ymd } from "./library/policy.ts";
import type { SimulationParams } from "./simulation.ts";
import { DEMO_NOW, atDay, dateShort, dayShort, timeOf } from "./time.ts";

export type AffectedClassSummary = {
  id: string;
  courseCode: string;
  kind: ClassSession["kind"];
  dayLabel: string;
  dateLabel: string;
  start: string;
  end: string;
  room: string;
  officialStatus: ClassSession["status"];
};

export type LecturerAbsenceAnalysis =
  | {
      status: "needs-clarification";
      question: string;
      options: string[];
      officialNoticesSummary: string;
    }
  | {
      status: "identified";
      course: Course;
      affectedUpcoming: AffectedClassSummary[];
      earlierThisWeek: AffectedClassSummary[];
      alreadyOfficiallyCancelled: AffectedClassSummary[];
      officialNoticesSummary: string;
      totalFreedMinutes: number;
      simulationParams: SimulationParams;
    };

const LECTURER_WORD = /\b(?:lecturer|lecturers|prof(?:essor)?|teacher|teachers|instructor|tutor)\b/;
const NAMED_TEACHER = /\b(?:dr\.?|prof\.?|ms\.?|mr\.?)\s+(?:lim|chen|ooi|rao|siti)\b/;
const ABSENCE_CUE = /\b(?:absent|away|sick|ill|unwell|on\s+leave|out\s+of\s+town|hospital|medical\s+leave|mc|unable\s+to\s+teach|cannot\s+teach|can'?t\s+make\s+it|won'?t\s+(?:be\s+)?(?:in|here|around|coming|able|teach(?:ing)?)|not\s+(?:coming|in\s+class|available)|cancelled?\s+all|canceled?\s+all)\b/;

/**
 * Detect user-reported lecturer absence statements so Compass separates student-reported updates
 * from official timetable notices and avoids mutating official schedule records.
 */
export function isLecturerAbsenceQuery(text: string): boolean {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return false;
  return (LECTURER_WORD.test(t) || NAMED_TEACHER.test(t)) && ABSENCE_CUE.test(t);
}

/** Match a course code, unambiguous course title keyword, or demo lecturer surname from user text. */
export function matchCourseOrLecturer(text: string, courses: readonly Course[] = COURSES): Course | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return null;

  for (const c of courses) {
    const codePat = new RegExp(`\\b${c.code.slice(0, 3)}\\s*${c.code.slice(3)}\\b`, "i");
    if (codePat.test(t)) return c;
  }

  for (const c of courses) {
    const cleanLecturer = c.lecturer.replace(/\s*\(demo\)/i, "").trim().toLowerCase();
    const parts = cleanLecturer.split(/\s+/);
    const surname = parts[parts.length - 1];
    if (cleanLecturer && t.includes(cleanLecturer)) return c;
    if (surname && new RegExp(`\\b(?:dr\\.?|prof\\.?|ms\\.?|mr\\.?)?\\s*${surname}\\b`, "i").test(t) && new RegExp(`\\b${surname}\\b`, "i").test(t)) {
      return c;
    }
  }

  const titlePatterns: Array<[string, RegExp]> = [
    ["cst1101", /\bprogramming(?:\s+fundamentals)?\b/i],
    ["mat1101", /\bcalculus\b/i],
    ["cst1103", /\bdigital\s+logic(?:\s+design)?\b/i],
    ["eng1101", /\b(?:academic\s+)?english\b/i],
    ["gen1201", /\bmalaysian\s+studies\b/i],
  ];
  for (const [id, re] of titlePatterns) {
    if (re.test(t)) return courses.find((c) => c.id === id) ?? null;
  }

  return null;
}

function summarizeOfficialNotices(notices: readonly Notice[]): string {
  const scheduleNotices = notices.filter((n) => n.kind === "cancellation" || n.kind === "room");
  if (scheduleNotices.length === 0) return "No official class cancellation or room-change notices are currently on record.";
  return scheduleNotices.map((n) => `${n.title} (${n.source})`).join("; ");
}

function toSummary(c: ClassSession): AffectedClassSummary {
  const d = atDay(c.day, c.start);
  const code = COURSE_BY_ID[c.courseId]?.code ?? c.courseId.toUpperCase();
  return {
    id: c.id,
    courseCode: code,
    kind: c.kind,
    dayLabel: dayShort(d),
    dateLabel: dateShort(d),
    start: c.start,
    end: c.end,
    room: c.room,
    officialStatus: c.status,
  };
}

function durationMin(c: ClassSession): number {
  const start = Number(c.start.slice(0, 2)) * 60 + Number(c.start.slice(3, 5));
  const end = Number(c.end.slice(0, 2)) * 60 + Number(c.end.slice(3, 5));
  return Math.max(30, end - start);
}

/**
 * Inspect weekly timetable and official notices without modifying either, and prepare clarification
 * or an isolated hypothetical simulation when a course or lecturer is identified.
 */
export function analyzeReportedAbsence(input: {
  text: string;
  courseHint?: string;
  classes: readonly ClassSession[];
  notices: readonly Notice[];
  now?: Date;
}): LecturerAbsenceAnalysis {
  const now = input.now ?? DEMO_NOW;
  const nowMs = now.getTime();
  const officialNoticesSummary = summarizeOfficialNotices(input.notices);
  const course =
    (input.courseHint ? matchCourseOrLecturer(input.courseHint) : null) ??
    matchCourseOrLecturer(input.text);

  if (!course) {
    return {
      status: "needs-clarification",
      question:
        "Which course or lecturer is affected this week? Your message is treated as a user report (your official demo timetable has not been changed).",
      options: COURSES.map((c) => `${c.code} (${c.lecturer.replace(/\s*\(demo\)/i, "")})`),
      officialNoticesSummary,
    };
  }

  const courseSessions = input.classes
    .filter((c) => c.courseId === course.id)
    .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));

  const affectedUpcoming: AffectedClassSummary[] = [];
  const earlierThisWeek: AffectedClassSummary[] = [];
  const alreadyOfficiallyCancelled: AffectedClassSummary[] = [];
  let totalFreedMinutes = 0;

  for (const session of courseSessions) {
    if (session.status === "cancelled") {
      alreadyOfficiallyCancelled.push(toSummary(session));
      continue;
    }
    const endMs = atDay(session.day, session.end).getTime();
    if (endMs <= nowMs) {
      earlierThisWeek.push(toSummary(session));
    } else {
      affectedUpcoming.push(toSummary(session));
      totalFreedMinutes += durationMin(session);
    }
  }

  const first = affectedUpcoming[0];
  const simulationParams: SimulationParams = {
    kind: "lecturer_absence",
    title: `${course.code} reported lecturer absence`,
    include: true,
    date: first ? ymd(atDay(courseSessions.find((c) => c.id === first.id)!.day, first.start).getTime()) : ymd(nowMs),
    start: first?.start ?? timeOf(now),
    durationMinutes: Math.max(30, Math.min(360, totalFreedMinutes || 60)),
    courseId: course.id,
    courseCode: course.code,
    lecturer: course.lecturer,
    affectedClassIds: affectedUpcoming.map((c) => c.id),
  };

  return {
    status: "identified",
    course,
    affectedUpcoming,
    earlierThisWeek,
    alreadyOfficiallyCancelled,
    officialNoticesSummary,
    totalFreedMinutes,
    simulationParams,
  };
}
