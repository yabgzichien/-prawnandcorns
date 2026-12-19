import { COURSE_BY_ID, type Assignment, type ClassSession, type Notice } from "./data/academics.ts";
import { EVENTS, type EventItem } from "./data/life.ts";
import { EXAMS, phaseOfDate, semesterStatus, type Exam, type Phase } from "./calendar/semester.ts";
import { timeAlerts } from "./calendar/alerts.ts";
import { commitments, estimateWalk, freeWindowsBetween, placeId, recoverDay } from "./intelligence.ts";
import { ymd, type LibraryBooking } from "./library/policy.ts";
import { asMalaysiaIso, type StudySession } from "./planning.ts";
import type { Todo } from "./plans/entries.ts";
import { markedHereOnly } from "./sync/view.ts";
import { DEMO_NOW, dateShort, dayLong, dueLabel, timeOf } from "./time.ts";
import type { PersonalEvent } from "./updates/types.ts";

export type BriefingInput = {
  classes: readonly ClassSession[];
  assignments: readonly Assignment[];
  exams?: readonly Exam[];
  studySessions: readonly StudySession[];
  personalEvents: readonly PersonalEvent[];
  todos?: readonly Todo[];
  bookings: readonly LibraryBooking[];
  campusEvents?: readonly EventItem[];
  notices?: readonly Notice[];
  submitted: readonly string[];
  changesCount?: number;
  liveMoodle?: boolean;
  now?: Date;
};

export type BriefingAction = {
  id: "view-plan" | "find-study" | "resolve-conflict" | "ask-compass";
  label: string;
  prompt?: string;
};

export type DailyBriefing = {
  fingerprint: string;
  dateIso: string;
  dateLabel: string;
  semesterLabel: string;
  phase: Phase;
  stateKind: "normal" | "empty" | "all-done" | "holiday-break";
  metrics: {
    classesToday: number;
    cancelledToday: number;
    urgentDeadlines: number;
    bestFreeSlotMinutes: number;
    bestFreeSlotLabel: string | null;
    conflictsCount: number;
  };
  nextCommitment: {
    kind: string;
    kindLabel: string;
    label: string;
    start: string;
    end: string;
    room?: string;
    startsInMinutes: number;
    departure?: {
      leaveAt: string;
      walkMinutes: number;
      from: string;
      to: string;
      note: string;
    };
  } | null;
  nextClass: {
    label: string;
    start: string;
    end: string;
    room?: string;
  } | null;
  nextDeadline: {
    title: string;
    courseCode: string;
    dueLabel: string;
  } | null;
  urgentTask: {
    id: string;
    title: string;
    courseCode: string;
    dueLabel: string;
    dueAt: string;
    status: string;
    weight: number;
    why: string;
    markedHereOnly: boolean;
  } | null;
  additionalDeadlines: { id: string; title: string; dueLabel: string; overdue: boolean }[];
  nextStudy: { title: string; when: string } | null;
  changesToday: { glance?: { label: string; status: string }; title: string; detail: string; why: string }[];
  conflicts: { label: string; withLabel: string; resolution: string; why: string }[];
  freeOpportunity: {
    start: string;
    end: string;
    minutes: number;
    suggestion: string;
    why: string;
  } | null;
  campusEventSoon: {
    id: string;
    title: string;
    when: string;
    where: string;
    date: string;
    start: string;
    end: string;
  } | null;
  fallbackHeadline: string;
  fallbackRecommendation: string;
  actions: BriefingAction[];
  sourcesSummary: string;
};

const MINUTE = 60_000;

function formatMinutesPhrase(mins: number): string {
  if (mins < 60) return `${mins}-minute`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${h}-hour` : `${h}h ${rem}m`;
}

function commitmentKindLabel(kind: string): string {
  switch (kind) {
    case "class":
      return "Next class";
    case "study":
      return "Next study session";
    case "booking":
      return "Next library booking";
    case "personal":
      return "Next personal event";
    case "exam":
      return "Next exam";
    default:
      return "Next commitment";
  }
}

export function buildDailyBriefing(input: BriefingInput): DailyBriefing {
  const now = input.now ?? DEMO_NOW;
  const nowMs = now.getTime();
  const today = ymd(nowMs);
  const exams = input.exams ?? EXAMS;
  const campusEvents = input.campusEvents ?? EVENTS;
  const notices = input.notices ?? [];
  const sem = semesterStatus(now, exams);
  const { phase } = phaseOfDate(today);
  const dayStartIdx = (new Date(nowMs + 8 * 3_600_000).getUTCDay() + 6) % 7;
  const isTeachingDay = phase === "teaching" && dayStartIdx < 5;

  const todayClassesRaw = isTeachingDay ? input.classes.filter((c) => c.day === dayStartIdx) : [];
  const activeClassesToday = todayClassesRaw.filter((c) => c.status !== "cancelled");
  const cancelledToday = todayClassesRaw.filter((c) => c.status === "cancelled");

  const allCommitments = commitments({
    classes: isTeachingDay ? input.classes : [],
    assignments: input.assignments,
    studySessions: input.studySessions,
    personalEvents: input.personalEvents,
    bookings: input.bookings,
    submitted: [...input.submitted],
    now,
  });

  const dayCommitments = allCommitments.filter(
    (b) => ymd(Date.parse(b.start)) === today || ymd(Date.parse(b.end)) === today,
  );
  const lastCommitment = dayCommitments
    .filter((b) => Date.parse(b.end) <= nowMs)
    .sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0];
  const nextRaw = dayCommitments.find((b) => Date.parse(b.start) > nowMs);

  let nextCommitment: DailyBriefing["nextCommitment"] = null;
  if (nextRaw) {
    const startMs = Date.parse(nextRaw.start);
    const startsInMinutes = Math.max(0, Math.round((startMs - nowMs) / MINUTE));
    let departure: NonNullable<DailyBriefing["nextCommitment"]>["departure"];
    if (lastCommitment?.room && nextRaw.room && placeId(lastCommitment.room) && placeId(nextRaw.room)) {
      const walkMinutes = estimateWalk(lastCommitment.room, nextRaw.room);
      if (walkMinutes !== null) {
        const leaveMs = Math.max(nowMs, startMs - (walkMinutes + 5) * MINUTE);
        departure = {
          leaveAt: timeOf(new Date(leaveMs)),
          walkMinutes,
          from: lastCommitment.room,
          to: nextRaw.room,
          note: `Estimated ${walkMinutes} min walk from ${lastCommitment.room} plus 5 min buffer.`,
        };
      }
    }
    nextCommitment = {
      kind: nextRaw.kind,
      kindLabel: commitmentKindLabel(nextRaw.kind),
      label: nextRaw.kind === "study" ? nextRaw.label.replace(/^Study:\s*/i, "") : nextRaw.label,
      start: timeOf(new Date(nextRaw.start)),
      end: timeOf(new Date(nextRaw.end)),
      room: nextRaw.room,
      startsInMinutes,
      departure,
    };
  }
  const nextStudy = allCommitments.find((b) => b.kind === "study" && Date.parse(b.start) > nowMs);
  const nextClassRaw = dayCommitments.find((b) => b.kind === "class" && Date.parse(b.start) > nowMs);
  const nextClass: DailyBriefing["nextClass"] = nextClassRaw
    ? {
        label: nextClassRaw.label,
        start: timeOf(new Date(nextClassRaw.start)),
        end: timeOf(new Date(nextClassRaw.end)),
        room: nextClassRaw.room,
      }
    : null;

  // Academic deadlines and exams using shared timeAlerts rules
  const alerts = timeAlerts({
    now,
    assignments: input.assignments,
    markedDone: input.submitted,
    exams,
  });
  const openAssignments = input.assignments.filter((a) => a.status !== "submitted");
  const urgentAlerts = alerts.filter(
    (a) => a.kind !== "phase" && (a.level === "urgent" || (a.level === "soon" && a.kind === "deadline")),
  );

  // Pick the single most urgent academic task (not yet submitted on Moodle, respecting local ticks honestly)
  const prioritizedTasks = openAssignments
    .filter((a) => !input.submitted.includes(a.id) || markedHereOnly(a, input.submitted, { live: input.liveMoodle ? ["moodle"] : [] } as never))
    .map((a) => {
      const dueMs = Date.parse(a.due);
      const isOverdue = dueMs <= nowMs;
      const hoursLeft = (dueMs - nowMs) / (60 * MINUTE);
      const score = !isOverdue && hoursLeft <= 24 ? 0 : isOverdue && a.note ? 1 : hoursLeft <= 72 ? 2 : a.weight >= 10 ? 3 : 4;
      return { a, score, dueMs, isOverdue };
    })
    .filter((x) => !x.isOverdue || Boolean(x.a.note))
    .sort((x, y) => x.score - y.score || x.dueMs - y.dueMs || y.a.weight - x.a.weight);

  const top = prioritizedTasks[0]?.a;
  const urgentTask: DailyBriefing["urgentTask"] = top
    ? {
        id: top.id,
        title: top.title,
        courseCode: COURSE_BY_ID[top.courseId]?.code ?? top.courseId.toUpperCase(),
        dueLabel: top.status === "overdue" ? `Overdue (${top.note ?? "check late window"})` : dueLabel(new Date(top.due), now),
        dueAt: dueLabel(new Date(top.due), now),
        status: top.status,
        weight: top.weight,
        why:
          top.status === "overdue"
            ? `Past deadline with late submission note (${top.note ?? "check Moodle"}).`
            : Date.parse(top.due) - nowMs <= 24 * 60 * MINUTE
              ? `Due within 24 hours (${dueLabel(new Date(top.due), now)}) and carries ${top.weight}% weight.`
              : `Next major open coursework (${top.weight}% weight), due ${dueLabel(new Date(top.due), now)}.`,
        markedHereOnly: input.submitted.includes(top.id),
      }
    : null;

  // Relevant schedule changes today
  const changesToday: DailyBriefing["changesToday"] = [];
  for (const c of cancelledToday) {
    const code = COURSE_BY_ID[c.courseId]?.code ?? c.courseId.toUpperCase();
    const notice = notices.find((n) => n.id === c.noticeId);
    changesToday.push({
      glance: { label: `${code} ${c.kind}`, status: `${c.start} cancelled` },
      title: `${code} ${c.kind} (${c.start} to ${c.end}) cancelled`,
      detail: notice?.body ?? `Normally in ${c.room}; this frees ${c.start} to ${c.end} today.`,
      why: `Timetable marks ${code} ${c.kind} as cancelled for today.`,
    });
  }
  for (const c of activeClassesToday) {
    if (c.status === "room-changed") {
      const code = COURSE_BY_ID[c.courseId]?.code ?? c.courseId.toUpperCase();
      changesToday.push({
        glance: { label: `${code} ${c.kind}`, status: `${c.start} moved to ${c.room}` },
        title: `${code} ${c.kind} moved to ${c.room}`,
        detail: `Was ${c.originalRoom ?? "earlier room"}, ${c.start} to ${c.end}.`,
        why: "Room update recorded in the timetable.",
      });
    } else if (c.status === "makeup") {
      const code = COURSE_BY_ID[c.courseId]?.code ?? c.courseId.toUpperCase();
      changesToday.push({
        glance: { label: `${code} ${c.kind}`, status: `${c.start} ${c.replacementId ? "replacement" : "make-up"} class` },
        title: `${code} ${c.replacementId ? "replacement" : "make-up"} class at ${c.start}`,
        detail: `${c.start} to ${c.end} in ${c.room}.`,
        why: "Added to today's timetable.",
      });
    }
  }
  if ((input.changesCount ?? 0) > 0) {
    changesToday.push({
      title: `${input.changesCount} unreviewed campus update${input.changesCount === 1 ? "" : "s"}`,
      detail: "Open Compass Review to check how sync updates affect your plan.",
      why: "Detected by the campus sync engine.",
    });
  }

  // Conflicts today
  const recovery = recoverDay({
    classes: isTeachingDay ? input.classes : [],
    assignments: input.assignments,
    studySessions: input.studySessions,
    personalEvents: input.personalEvents,
    bookings: input.bookings,
    submitted: [...input.submitted],
    now,
  });
  const conflicts = recovery.conflicts.map((c) => ({
    label: c.label,
    withLabel: c.with,
    resolution: c.resolution,
    why: `Overlapping time blocks detected on ${dateShort(now)}.`,
  }));

  // Free-time opportunities between now (or 09:00) and 21:00
  const studyStartMs = Math.max(nowMs, Date.parse(`${today}T09:00:00+08:00`));
  const studyEndMs = Date.parse(`${today}T21:00:00+08:00`);
  const freeWindows = freeWindowsBetween(dayCommitments, studyStartMs, studyEndMs, 30);
  // Prefer an upcoming pre-commitment window (>= 60 min) when urgent work is due soon, else longest window.
  const immediateWindow = nextRaw
    ? freeWindows.find((w) => w.endMs <= Date.parse(nextRaw.start) && w.minutes >= 60)
    : undefined;
  const bestWindow = immediateWindow ?? [...freeWindows].sort((a, b) => b.minutes - a.minutes)[0];
  const freeOpportunity: DailyBriefing["freeOpportunity"] = bestWindow
    ? {
        start: timeOf(new Date(bestWindow.startMs)),
        end: timeOf(new Date(bestWindow.endMs)),
        minutes: bestWindow.minutes,
        suggestion: urgentTask
          ? `Use ${timeOf(new Date(bestWindow.startMs))} to ${timeOf(new Date(bestWindow.endMs))} (${bestWindow.minutes} min) to work on ${urgentTask.title}.`
          : `You have ${bestWindow.minutes} minute${bestWindow.minutes === 1 ? "" : "s"} free from ${timeOf(new Date(bestWindow.startMs))} to ${timeOf(new Date(bestWindow.endMs))}.`,
        why:
          cancelledToday.length > 0 && bestWindow.startMs <= Date.parse(`${today}T${cancelledToday[0].end}:00+08:00`)
            ? `Includes time freed by the cancelled ${COURSE_BY_ID[cancelledToday[0].courseId]?.code ?? ""} ${cancelledToday[0].kind}.`
            : "Longest uninterrupted free slot before 21:00 MYT.",
      }
    : null;

  // Upcoming campus event within 5 days (including today)
  const upcomingEvent = campusEvents
    .filter((ev) => ev.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

  const urgentDeadlinesCount = alerts.filter(
    (a) => a.kind === "deadline" || a.kind === "overdue" || a.kind === "unsubmitted",
  ).filter((a) => a.level === "urgent").length;

  // Determine overall state
  const hasAnyItems =
    todayClassesRaw.length > 0 ||
    openAssignments.length > 0 ||
    input.studySessions.length > 0 ||
    input.personalEvents.length > 0 ||
    input.bookings.length > 0 ||
    exams.some((e) => ymd(Date.parse(e.start)) === today);

  let stateKind: DailyBriefing["stateKind"] = "normal";
  if (phase === "break" || phase === "before") stateKind = "holiday-break";
  else if (!hasAnyItems) stateKind = "empty";
  else if (openAssignments.length === 0 && activeClassesToday.length === 0 && conflicts.length === 0) stateKind = "all-done";

  // Build deterministic offline fallback summary
  let fallbackHeadline = "";
  let fallbackRecommendation = "";
  if (stateKind === "holiday-break") {
    fallbackHeadline = `${sem.label}. ${sem.detail}`;
    fallbackRecommendation = urgentTask
      ? `${urgentTask.title} (${urgentTask.courseCode}) is still open (${urgentTask.dueLabel}).`
      : "No classes today. Review upcoming coursework or events if needed.";
  } else if (stateKind === "empty") {
    fallbackHeadline = "No classes, bookings, or open deadlines are on your schedule today.";
    fallbackRecommendation = "Use Ask Compass to plan study blocks or add personal commitments.";
  } else if (stateKind === "all-done") {
    fallbackHeadline = "All coursework is marked complete and your schedule is clear today.";
    fallbackRecommendation = freeOpportunity
      ? `${freeOpportunity.minutes} minute${freeOpportunity.minutes === 1 ? "" : "s"} free starting at ${freeOpportunity.start}.`
      : "Check upcoming campus events or future deadlines when ready.";
  } else {
    const parts: string[] = [];
    if (urgentTask) parts.push(`${urgentTask.title} (${urgentTask.courseCode}) is ${urgentTask.dueLabel.toLowerCase()}`);
    if (conflicts.length > 0) parts.push(`${conflicts.length} schedule conflict${conflicts.length === 1 ? "" : "s"} need attention`);
    if (cancelledToday.length > 0) {
      const c = cancelledToday[0];
      parts.push(`${COURSE_BY_ID[c.courseId]?.code ?? ""} ${c.start} ${c.kind.toLowerCase()} is cancelled`);
    }
    fallbackHeadline = parts.length
      ? `${parts.join(", ")}.`
      : `${activeClassesToday.length} active class${activeClassesToday.length === 1 ? "" : "es"} today, with no urgent clashes.`;

    if (conflicts.length > 0) {
      fallbackRecommendation = `${conflicts[0].label} overlaps ${conflicts[0].withLabel}. Use Resolve conflict to inspect safe moves.`;
    } else if (freeOpportunity && urgentTask && bestWindow) {
      const nextRelation = nextRaw && nextCommitment
        ? bestWindow.endMs <= Date.parse(nextRaw.start)
          ? ` before ${nextCommitment.label} at ${nextCommitment.start}`
          : bestWindow.startMs >= Date.parse(nextRaw.end)
            ? nextCommitment.label === urgentTask.title
              ? " after that study session"
              : ` after ${nextCommitment.label}`
            : ""
        : "";
      fallbackRecommendation = `You could use your ${formatMinutesPhrase(freeOpportunity.minutes)} free slot (${freeOpportunity.start} to ${freeOpportunity.end}) to make progress on ${urgentTask.title}${nextRelation}.`;
    } else if (nextCommitment) {
      fallbackRecommendation = `${nextCommitment.kindLabel}: ${nextCommitment.label} at ${nextCommitment.start}${nextCommitment.room ? ` in ${nextCommitment.room}` : ""}.`;
    } else {
      fallbackRecommendation = "No upcoming commitments left today.";
    }
  }

  const actions: BriefingAction[] = [{ id: "view-plan", label: "View today's plan" }];
  if (freeOpportunity || urgentTask) {
    actions.push({
      id: "find-study",
      label: "Find a study slot",
      prompt: urgentTask
        ? `Help me plan study time for ${urgentTask.title} around my classes`
        : "Help me plan my week around my deadlines",
    });
  }
  if (conflicts.length > 0) {
    actions.push({ id: "resolve-conflict", label: "Resolve conflict", prompt: "Recover my day" });
  }
  actions.push({ id: "ask-compass", label: "Open assistant" });

  const fingerprint = JSON.stringify([
    today,
    todayClassesRaw.map((c) => `${c.id}:${c.status}:${c.room}:${c.start}`),
    openAssignments.map((a) => `${a.id}:${a.status}:${a.due}`),
    [...input.submitted].sort(),
    input.studySessions.map((s) => `${s.id}:${s.start}-${s.end}`),
    input.personalEvents.map((e) => `${e.id}:${e.start}-${e.end}`),
    input.bookings.map((b) => `${b.id}:${b.date}:${b.slot}`),
    input.changesCount ?? 0,
    urgentAlerts.length,
  ]);

  return {
    fingerprint,
    dateIso: asMalaysiaIso(nowMs),
    dateLabel: `${dayLong(now)} ${dateShort(now)}`,
    semesterLabel: sem.label,
    phase,
    stateKind,
    metrics: {
      classesToday: activeClassesToday.length,
      cancelledToday: cancelledToday.length,
      urgentDeadlines: urgentDeadlinesCount,
      bestFreeSlotMinutes: bestWindow?.minutes ?? 0,
      bestFreeSlotLabel: bestWindow ? `${timeOf(new Date(bestWindow.startMs))} to ${timeOf(new Date(bestWindow.endMs))}` : null,
      conflictsCount: conflicts.length,
    },
    nextCommitment,
    nextClass,
    nextDeadline: urgentTask
      ? {
          title: urgentTask.title,
          courseCode: urgentTask.courseCode,
          dueLabel: urgentTask.dueLabel,
        }
      : null,
    urgentTask,
    additionalDeadlines: prioritizedTasks.slice(1).map(({ a }) => ({ id: a.id, title: a.title, overdue: a.status === "overdue", dueLabel: dueLabel(new Date(a.due), now) })),
    nextStudy: nextStudy ? { title: nextStudy.label.replace(/^Study:\s*/i, ""), when: dueLabel(new Date(nextStudy.start), now) } : null,
    changesToday,
    conflicts,
    freeOpportunity,
    campusEventSoon: upcomingEvent
      ? {
          id: upcomingEvent.id,
          title: upcomingEvent.title,
          when: upcomingEvent.when,
          where: upcomingEvent.where,
          date: upcomingEvent.date,
          start: upcomingEvent.start,
          end: upcomingEvent.end,
        }
      : null,
    fallbackHeadline,
    fallbackRecommendation,
    actions,
    sourcesSummary: `Deterministic calculation from fictional timetable, deadlines, saved browser plans and ${input.liveMoodle ? "connected demo Moodle" : "built-in demo data"}.`,
  };
}
