import { COURSE_BY_ID, type Assignment, type ClassSession } from "./data/academics.ts";
import { EVENTS } from "./data/life.ts";
import { EXAMS, examName, phaseOfDate } from "./calendar/semester.ts";
import { addDays, dateLabel, isTime } from "./events/checks.ts";
import { classesOnDate } from "./eventfit/check.ts";
import { readEventText } from "./eventfit/read.ts";
import { estimateWalk, freeWindowsBetween, normalizePlaceLabel, placeId } from "./intelligence.ts";
import { isDate, slotWindow, ymd, type LibraryBooking } from "./library/policy.ts";
import { parseRelativeDate } from "./relative-date.ts";
import { asMalaysiaIso, validateStudySessions, type BusyBlock, type StudySession, type StudyTask } from "./planning.ts";
import { classBlocksFrom, tasksFrom } from "./planning-demo.ts";
import { DEMO_NOW, atDay, dateShort, dayShort, timeOf } from "./time.ts";
import type { Fix, PersonalEvent } from "./updates/types.ts";

export type SimulationScenarioKind = "attend_event" | "postpone_study" | "spend_time" | "lecturer_absence";

export type SimulationParams = {
  kind: SimulationScenarioKind;
  title: string;
  include: boolean;
  date: string;
  start: string;
  durationMinutes: number;
  place?: string;
  sessionId?: string;
  assignmentId?: string;
  targetDate?: string;
  targetStart?: string;
  assumedTime?: boolean;
  courseId?: string;
  courseCode?: string;
  lecturer?: string;
  affectedClassIds?: string[];
};

export type SimulationSources = {
  classes: readonly ClassSession[];
  assignments: readonly Assignment[];
  studySessions: readonly StudySession[];
  personalEvents: readonly PersonalEvent[];
  bookings: readonly LibraryBooking[];
  submitted: readonly string[];
  now?: Date;
};

export type SimulationConflict = {
  label: string;
  withLabel: string;
  timeRange: string;
  severity: "blocking" | "warning";
};

export type DeadlineImpact = {
  assignmentId: string;
  title: string;
  courseCode: string;
  due: string;
  status: "safe" | "tight" | "at-risk";
  reason: string;
};

export type SimulationAlternative = {
  id: string;
  label: string;
  description: string;
  fix: Fix;
};

export type SimulationResult = {
  params: SimulationParams;
  assumptions: string[];
  baseline: {
    availableStudyMinutesToday: number;
    availableStudyMinutesBeforeDeadline: number;
    conflictsCount: number;
  };
  simulated: {
    availableStudyMinutesToday: number;
    availableStudyMinutesBeforeDeadline: number;
    conflictsCount: number;
  };
  deltaStudyMinutes: number;
  conflicts: SimulationConflict[];
  benefits: string[];
  deadlineImpacts: DeadlineImpact[];
  travelImpact: {
    from?: string;
    to: string;
    onward?: string;
    outboundMin?: number;
    onwardMin?: number;
    note: string;
  } | null;
  alternatives: SimulationAlternative[];
  proposedChanges: Fix[];
  canApply: boolean;
  applyBlockReason?: string;
};

const MINUTE = 60_000;
const ESTIMATED_TASK_MINUTES = 60;

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const fromMin = (total: number) => {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
};
const atIso = (date: string, hhmm: string) => `${date}T${hhmm}:00+08:00`;
const overlapsIso = (a: { start: string; end: string }, b: { start: string; end: string }) =>
  Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end);

type DayCommitment = {
  id: string;
  kind: "class" | "exam" | "study" | "personal" | "booking";
  label: string;
  start: string;
  end: string;
  room?: string;
};

function commitmentsOnDate(date: string, s: SimulationSources): DayCommitment[] {
  const out: DayCommitment[] = [];
  for (const c of classesOnDate(date, s.classes)) {
    const code = COURSE_BY_ID[c.courseId]?.code ?? c.courseId;
    out.push({ id: c.id, kind: "class", label: `${code} ${c.kind}`, start: atIso(date, c.start), end: atIso(date, c.end), room: c.room });
  }
  for (const e of EXAMS) {
    if (ymd(Date.parse(e.start)) === date) {
      out.push({ id: e.id, kind: "exam", label: examName(e), start: e.start, end: e.end, room: e.room });
    }
  }
  for (const st of s.studySessions) {
    if (ymd(Date.parse(st.start)) === date) {
      out.push({ id: st.id, kind: "study", label: `Study: ${st.title}`, start: st.start, end: st.end });
    }
  }
  for (const p of s.personalEvents) {
    if (ymd(Date.parse(p.start)) === date) {
      out.push({ id: p.id, kind: "personal", label: p.title, start: p.start, end: p.end, room: p.place });
    }
  }
  for (const b of s.bookings) {
    if (b.date === date && SLOTS_VALID(b.slot)) {
      const w = slotWindow(b.date, b.slot);
      out.push({ id: b.id, kind: "booking", label: `Library room ${b.roomId}`, start: w.start, end: w.end, room: b.roomId });
    }
  }
  return out.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
}

function SLOTS_VALID(slot: number) {
  return Number.isInteger(slot) && slot >= 0 && slot <= 5;
}

function studyWindowBounds(date: string, now: Date): [number, number] {
  const startOfStudy = Date.parse(atIso(date, "09:00"));
  const endOfStudy = Date.parse(atIso(date, "21:00"));
  const effectiveStart = date === ymd(now.getTime()) ? Math.max(now.getTime(), startOfStudy) : startOfStudy;
  return [effectiveStart, endOfStudy];
}

function availableStudyMinutesOnDay(date: string, blocks: readonly BusyBlock[], now: Date, deadlineLimitMs?: number): number {
  const [fromMs, toMs] = studyWindowBounds(date, now);
  const cappedEnd = deadlineLimitMs !== undefined ? Math.min(toMs, deadlineLimitMs) : toMs;
  if (cappedEnd <= fromMs) return 0;
  return freeWindowsBetween(blocks, fromMs, cappedEnd, 15).reduce((sum, w) => sum + w.minutes, 0);
}

function availableStudyMinutesBefore(
  now: Date,
  dueIso: string,
  s: SimulationSources,
  extraBlocks: readonly BusyBlock[] = [],
  overrideStudySessions?: readonly StudySession[],
): number {
  const dueMs = Date.parse(dueIso);
  if (!Number.isFinite(dueMs) || dueMs <= now.getTime()) return 0;
  const startDay = ymd(now.getTime());
  const endDay = ymd(dueMs);
  let total = 0;
  let cursor = startDay;
  for (let i = 0; i < 7; i++) {
    const blocks: BusyBlock[] = [
      ...commitmentsOnDate(cursor, { ...s, studySessions: overrideStudySessions ?? s.studySessions }),
      ...extraBlocks.filter((b) => ymd(Date.parse(b.start)) === cursor),
    ];
    total += availableStudyMinutesOnDay(cursor, blocks, now, cursor === endDay ? dueMs : undefined);
    if (cursor === endDay) break;
    cursor = addDays(cursor, 1);
  }
  return total;
}

function parseClockTime(raw: string): string | null {
  const m = raw.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? "0");
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function parseDurationMinutes(prompt: string): number | null {
  const hrMatch = prompt.match(/\b(?:(\d+(?:\.\d+)?)|one|two|three|half\s+an?)\s*hours?\b/i);
  if (hrMatch) {
    const raw = hrMatch[0].toLowerCase();
    if (raw.startsWith("half")) return 30;
    if (raw.startsWith("one")) return 60;
    if (raw.startsWith("two")) return 120;
    if (raw.startsWith("three")) return 180;
    const val = Number(hrMatch[1]);
    if (Number.isFinite(val) && val > 0) return Math.min(360, Math.round(val * 60));
  }
  const minMatch = prompt.match(/\b(\d{1,3})\s*[- ]?\s*(?:minutes?|mins?)\b/i);
  if (minMatch) return Math.max(15, Math.min(360, Number(minMatch[1])));
  return null;
}

function resolveDayFromPrompt(prompt: string, now: Date): string | null {
  return parseRelativeDate(prompt, now, {
    includeLaterAsToday: true,
    bareSameWeekdayNextWeek: true,
    nextWeekdayAlwaysNextWeek: false,
  })?.date ?? null;
}

export const isWhatIfRequest = (s: string): boolean =>
  /\b(what if|suppose i|can i attend .* and (?:still )?(?:finish|complete|submit|make it)|if i (?:attend|go to|skip|postpone|move|spend|leave|reschedule))\b/i.test(s);

export function parseWhatIfRequest(
  prompt: string,
  sources: SimulationSources,
  hints?: { eventTitle?: string; date?: string; start?: string; end?: string; place?: string; assignmentId?: string },
): SimulationParams {
  const now = sources.now ?? DEMO_NOW;
  const today = ymd(now.getTime());
  const lower = prompt.toLowerCase();

  // 1. Spend time at a campus location ("What if I spend one hour at D6?")
  const placeMatch = prompt.match(/\b(D6|CANTEEN|LY3|CAFE|lakefront(?:\s+caf[eé])?|library|A3-LIB|B1(?:\s+Hall)?)\b/i);
  const matchedPlace = placeMatch?.[1] ? normalizePlaceLabel(placeMatch[1]) ?? placeMatch[1].toUpperCase() : hints?.place;
  if (/\b(spend|stay|hang out|chill|eat|lunch|break)\b/.test(lower) && matchedPlace && !/\b(club|event|session|postpone|move)\b/.test(lower)) {
    const durationMinutes = parseDurationMinutes(prompt) ?? 60;
    const explicitStart = parseClockTime(prompt);
    return {
      kind: "spend_time",
      title: `Spend ${durationMinutes} min at ${matchedPlace}`,
      include: true,
      date: resolveDayFromPrompt(prompt, now) ?? today,
      start: explicitStart ?? timeOf(now),
      durationMinutes,
      place: matchedPlace,
      assumedTime: !explicitStart,
    };
  }

  // 2. Postpone / move a study or revision session ("What if I postpone my study session until tomorrow?", "move my revision session to Wednesday")
  if (/\b(postpone|delay|push back|move|reschedule|shift)\b/.test(lower) && /\b(study|revision|session|plan|prep)\b/.test(lower)) {
    const targetSession = sources.studySessions[0];
    const targetDate = resolveDayFromPrompt(prompt, now) ?? addDays(today, 1);
    const explicitStart = parseClockTime(prompt);
    const defaultStart = targetSession ? timeOf(new Date(targetSession.start)) : "16:00";
    const durationMinutes = targetSession
      ? Math.max(30, Math.round((Date.parse(targetSession.end) - Date.parse(targetSession.start)) / MINUTE))
      : 60;
    return {
      kind: "postpone_study",
      title: targetSession ? `Move "${targetSession.title}"` : "Postpone study session",
      include: true,
      date: targetSession ? ymd(Date.parse(targetSession.start)) : today,
      start: targetSession ? timeOf(new Date(targetSession.start)) : "14:00",
      durationMinutes,
      sessionId: targetSession?.id,
      assignmentId: targetSession?.taskId ?? hints?.assignmentId,
      targetDate,
      targetStart: explicitStart ?? defaultStart,
      assumedTime: !explicitStart,
    };
  }

  // 3. Attend an event / club event ("What if I attend the club event tonight?", "Can I attend this event and still finish my assignment?")
  const reading = readEventText(prompt, now);
  const matchingDemoEvent = EVENTS.find((e) => lower.includes(e.title.toLowerCase()));
  const date = hints?.date ?? (isDate(reading.fields.date) ? reading.fields.date : matchingDemoEvent?.date ?? resolveDayFromPrompt(prompt, now) ?? today);
  const explicitStart = hints?.start ?? (isTime(reading.fields.start) ? reading.fields.start : matchingDemoEvent?.start ?? parseClockTime(prompt));
  const start = explicitStart ?? (/\b(tonight|evening)\b/.test(lower) ? "19:00" : /\bafternoon\b/.test(lower) ? "15:00" : "19:00");
  const parsedDur = parseDurationMinutes(prompt);
  let durationMinutes = parsedDur ?? 120;
  if (!parsedDur && isTime(reading.fields.start) && isTime(reading.fields.end) && !reading.assumedEnd) {
    durationMinutes = Math.max(30, Math.min(360, toMin(reading.fields.end) - toMin(reading.fields.start)));
  } else if (!parsedDur && hints?.start && hints?.end && isTime(hints.start) && isTime(hints.end)) {
    durationMinutes = Math.max(30, Math.min(360, toMin(hints.end) - toMin(hints.start)));
  } else if (!parsedDur && matchingDemoEvent) {
    durationMinutes = Math.max(30, toMin(matchingDemoEvent.end) - toMin(matchingDemoEvent.start));
  }
  const rawTitle = reading.fields.title?.trim() ?? "";
  const isPromptEcho = /^what if\b|^suppose\b|^can i attend\b/i.test(rawTitle);
  const title = hints?.eventTitle
    ?? (rawTitle && !isPromptEcho
      ? rawTitle
      : matchingDemoEvent?.title ?? (/\bclub\b/.test(lower) ? "Club event" : "Hypothetical event"));

  return {
    kind: "attend_event",
    title,
    include: true,
    date,
    start,
    durationMinutes,
    place: hints?.place ?? (reading.fields.place || matchingDemoEvent?.room || undefined),
    assignmentId: hints?.assignmentId,
    assumedTime: !explicitStart && !matchingDemoEvent,
  };
}

function findBestStudySlot(
  task: StudyTask,
  day: string,
  durationMin: number,
  busyBlocks: readonly BusyBlock[],
  existingSessions: readonly StudySession[],
  tasks: readonly StudyTask[],
  now: Date,
): StudySession | null {
  const [fromMs, toMs] = studyWindowBounds(day, now);
  const dueMs = Date.parse(task.due);
  const upper = Math.min(toMs, dueMs);
  if (upper - fromMs < durationMin * MINUTE) return null;
  const firstStep = Math.ceil(fromMs / (30 * MINUTE)) * 30 * MINUTE;
  for (let startMs = firstStep; startMs + durationMin * MINUTE <= upper; startMs += 30 * MINUTE) {
    const candidate: StudySession = {
      id: `sim-study-${task.id}-${startMs}`,
      taskId: task.id,
      title: task.title,
      start: asMalaysiaIso(startMs),
      end: asMalaysiaIso(startMs + durationMin * MINUTE),
    };
    const errs = validateStudySessions([candidate], [...tasks], [...busyBlocks], [...existingSessions], asMalaysiaIso(now.getTime()));
    if (errs.length === 0) return candidate;
  }
  return null;
}

export function simulateScenario(params: SimulationParams, sources: SimulationSources): SimulationResult {
  const now = sources.now ?? DEMO_NOW;
  const nowIso = asMalaysiaIso(now.getTime());
  const tasks = tasksFrom(sources.assignments, [...sources.submitted]);
  const openTasks = tasks
    .filter((t) => t.status !== "submitted" && Date.parse(t.due) > now.getTime())
    .sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
  const primaryTask = (params.assignmentId ? openTasks.find((t) => t.id === params.assignmentId) : undefined) ?? openTasks[0];
  const assumptions: string[] = [];
  if (params.assumedTime) assumptions.push(`Assumed start time ${params.start} (not specified in your message).`);

  // Baseline evaluation
  const activeDate = params.kind === "postpone_study" ? (params.targetDate ?? params.date) : params.date;
  const baselineDayBlocks = commitmentsOnDate(activeDate, sources);
  const baselineStudyToday = availableStudyMinutesOnDay(activeDate, baselineDayBlocks, now);
  const baselineStudyBeforeDeadline = primaryTask ? availableStudyMinutesBefore(now, primaryTask.due, sources) : baselineStudyToday;

  const endMin = Math.min(23 * 60 + 55, toMin(params.start) + params.durationMinutes);
  const endTime = fromMin(endMin);
  const hypStartIso = atIso(params.date, params.start);
  const hypEndIso = atIso(params.date, endTime);

  const conflicts: SimulationConflict[] = [];
  const benefits: string[] = [];
  const alternatives: SimulationAlternative[] = [];
  const proposedChanges: Fix[] = [];
  let simulatedClasses = [...sources.classes];
  let simulatedSessions = [...sources.studySessions];
  const extraSimulatedBlocks: BusyBlock[] = [];

  if (params.kind === "lecturer_absence") {
    const affectedIds = new Set(params.affectedClassIds ?? []);
    const affectedList = sources.classes
      .filter((c) => affectedIds.has(c.id))
      .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
    const courseCode = params.courseCode ?? (params.courseId ? (COURSE_BY_ID[params.courseId]?.code ?? params.courseId.toUpperCase()) : "Course");
    assumptions.push(
      `Based on your report that your ${courseCode} lecturer${params.lecturer ? ` (${params.lecturer.replace(/\s*\(demo\)/i, "")})` : ""} is absent this week. No official Academic Centre or email cancellation is on record, so official timetable entries remain unchanged.`,
    );

    if (params.include) {
      simulatedClasses = sources.classes.filter((c) => !affectedIds.has(c.id));
      if (affectedList.length > 0) {
        const listLabel = affectedList
          .map((c) => `${dayShort(atDay(c.day, c.start))} ${dateShort(atDay(c.day, c.start))} ${c.start} to ${c.end} (${c.kind})`)
          .join(", ");
        benefits.push(`Hypothetically frees ${affectedList.length} upcoming ${courseCode} slot${affectedList.length === 1 ? "" : "s"}: ${listLabel}.`);
      } else {
        benefits.push(`No upcoming active ${courseCode} classes remain this week to adjust.`);
      }

      if (primaryTask && !sources.studySessions.some((s) => s.taskId === primaryTask.id)) {
        const todayIso = ymd(now.getTime());
        const candidateDays = [...new Set([params.date, todayIso])];
        for (const day of candidateDays) {
          const officialDayBusy = commitmentsOnDate(day, sources);
          const slot = findBestStudySlot(primaryTask, day, 60, officialDayBusy, sources.studySessions, tasks, now)
            ?? findBestStudySlot(primaryTask, day, 30, officialDayBusy, sources.studySessions, tasks, now);
          if (slot && !alternatives.some((a) => a.id === slot.id)) {
            alternatives.push({
              id: slot.id,
              label: `Optional study session for ${primaryTask.title}: ${dateLabel(day)}, ${timeOf(new Date(slot.start))} to ${timeOf(new Date(slot.end))}`,
              description: "Conflict-free even with official classes, so nothing breaks if a replacement class is scheduled.",
              fix: {
                id: `sim-absence-study-${primaryTask.id}-${day}`,
                type: "add_study_session",
                sessionId: slot.id,
                taskId: slot.taskId,
                title: slot.title,
                start: slot.start,
                end: slot.end,
                reason: `Optional study session added while evaluating ${courseCode} lecturer absence`,
                source: "User-reported absence simulation",
              },
            });
          }
        }
      }
    } else {
      benefits.push(`Keeps all ${courseCode} classes active in this simulation.`);
    }
  } else if (params.kind === "postpone_study") {
    const targetDate = params.targetDate ?? addDays(params.date, 1);
    const targetStart = params.targetStart ?? params.start;
    const targetEnd = fromMin(Math.min(23 * 60 + 55, toMin(targetStart) + params.durationMinutes));
    const movedStartIso = atIso(targetDate, targetStart);
    const movedEndIso = atIso(targetDate, targetEnd);
    const session = params.sessionId ? sources.studySessions.find((s) => s.id === params.sessionId) : sources.studySessions[0];
    const targetTask = (session ? tasks.find((t) => t.id === session.taskId) : undefined) ?? primaryTask;

    if (!session) {
      assumptions.push("You have no saved study session yet, so this simulates scheduling a new session on the target day.");
      if (params.include && targetTask) {
        const candidate: StudySession = { id: `sim-postpone-${targetTask.id}`, taskId: targetTask.id, title: targetTask.title, start: movedStartIso, end: movedEndIso };
        const dayBusy = commitmentsOnDate(targetDate, sources);
        const errors = validateStudySessions([candidate], tasks, dayBusy, [...sources.studySessions], nowIso);
        for (const err of errors) {
          conflicts.push({ label: targetTask.title, withLabel: err, timeRange: `${targetStart} to ${targetEnd}`, severity: "blocking" });
        }
        if (errors.length === 0) {
          simulatedSessions = [...sources.studySessions, candidate];
          benefits.push(`Schedules ${params.durationMinutes} min for ${targetTask.title} on ${dateLabel(targetDate)}.`);
          proposedChanges.push({
            id: `sim-add-study-${targetTask.id}`,
            type: "add_study_session",
            sessionId: candidate.id,
            taskId: candidate.taskId,
            title: candidate.title,
            start: candidate.start,
            end: candidate.end,
            reason: "Proposed from what-if simulation",
            source: "What-if simulation",
          });
        } else if (targetTask) {
          const alt = findBestStudySlot(targetTask, targetDate, params.durationMinutes, dayBusy, sources.studySessions, tasks, now)
            ?? findBestStudySlot(targetTask, ymd(now.getTime()), params.durationMinutes, commitmentsOnDate(ymd(now.getTime()), sources), sources.studySessions, tasks, now);
          if (alt) {
            const altFix: Fix = {
              id: `sim-alt-study-${targetTask.id}`,
              type: "add_study_session",
              sessionId: alt.id,
              taskId: alt.taskId,
              title: alt.title,
              start: alt.start,
              end: alt.end,
              reason: `Avoids clashes and stays before ${targetTask.title} deadline`,
              source: "What-if simulation",
            };
            alternatives.push({
              id: alt.id,
              label: `Schedule ${targetTask.title} at ${timeOf(new Date(alt.start))} on ${dateLabel(ymd(Date.parse(alt.start)))}`,
              description: "Free slot before the assignment deadline.",
              fix: altFix,
            });
          }
        }
      } else {
        benefits.push("Keeps your current plan unchanged.");
      }
    } else if (params.include) {
      const moved: StudySession = { ...session, start: movedStartIso, end: movedEndIso };
      const otherSessions = sources.studySessions.filter((s) => s.id !== session.id);
      const dayBusy: BusyBlock[] = [
        ...classBlocksFrom(sources.classes),
        ...sources.personalEvents.map((e) => ({ label: e.title, start: e.start, end: e.end })),
        ...sources.bookings.filter((b) => SLOTS_VALID(b.slot)).map((b) => ({ label: `Library ${b.roomId}`, ...slotWindow(b.date, b.slot) })),
        ...EXAMS.map((e) => ({ label: examName(e), start: e.start, end: e.end })),
      ];
      const errors = validateStudySessions([moved], tasks, dayBusy, otherSessions, nowIso);
      for (const err of errors) {
        conflicts.push({ label: session.title, withLabel: err, timeRange: `${targetStart} to ${targetEnd}`, severity: "blocking" });
      }
      simulatedSessions = [...otherSessions, moved];
      if (errors.length === 0) {
        benefits.push(`Frees ${params.durationMinutes} min on ${dateLabel(params.date)} and moves ${session.title} to ${dateLabel(targetDate)} ${targetStart}.`);
        proposedChanges.push({
          id: `sim-move-${session.id}`,
          type: "move_study_session",
          sessionId: session.id,
          start: movedStartIso,
          end: movedEndIso,
          reason: `Postponed to ${dateLabel(targetDate)} ${targetStart} in simulation`,
          source: "What-if simulation",
        });
      } else if (targetTask) {
        const alt = findBestStudySlot(targetTask, targetDate, params.durationMinutes, commitmentsOnDate(targetDate, { ...sources, studySessions: otherSessions }), otherSessions, tasks, now)
          ?? findBestStudySlot(targetTask, params.date, params.durationMinutes, commitmentsOnDate(params.date, { ...sources, studySessions: otherSessions }), otherSessions, tasks, now);
        if (alt) {
          alternatives.push({
            id: alt.id,
            label: `Move "${session.title}" to ${dateLabel(ymd(Date.parse(alt.start)))}, ${timeOf(new Date(alt.start))} to ${timeOf(new Date(alt.end))}`,
            description: "Earliest valid slot before the deadline with no clashes.",
            fix: {
              id: `sim-move-alt-${session.id}`,
              type: "move_study_session",
              sessionId: session.id,
              start: alt.start,
              end: alt.end,
              reason: "Conflict-free slot before deadline",
              source: "What-if simulation",
            },
          });
        }
      }
    } else {
      benefits.push(`Keeps "${session.title}" at its current time.`);
    }
  } else {
    // attend_event or spend_time
    if (params.include) {
      extraSimulatedBlocks.push({ label: params.title, start: hypStartIso, end: hypEndIso });
      const dayItems = commitmentsOnDate(params.date, sources);
      for (const item of dayItems) {
        if (overlapsIso({ start: hypStartIso, end: hypEndIso }, item)) {
          conflicts.push({
            label: params.title,
            withLabel: item.label,
            timeRange: `${timeOf(new Date(item.start))} to ${timeOf(new Date(item.end))}`,
            severity: item.kind === "class" || item.kind === "exam" || item.kind === "booking" ? "blocking" : "warning",
          });
        }
      }
      // If a saved study session clashes with this hypothetical event, propose moving it earlier or later!
      for (const st of sources.studySessions) {
        if (overlapsIso({ start: hypStartIso, end: hypEndIso }, st)) {
          const task = tasks.find((t) => t.id === st.taskId);
          if (task) {
            const dur = Math.max(30, Math.round((Date.parse(st.end) - Date.parse(st.start)) / MINUTE));
            const others = sources.studySessions.filter((x) => x.id !== st.id);
            const busyWithEvent = [...commitmentsOnDate(params.date, { ...sources, studySessions: others }), ...extraSimulatedBlocks];
            const alt = findBestStudySlot(task, params.date, dur, busyWithEvent, others, tasks, now);
            if (alt) {
              const altFix: Fix = {
                id: `sim-move-${st.id}`,
                type: "move_study_session",
                sessionId: st.id,
                start: alt.start,
                end: alt.end,
                reason: `Rescheduled around ${params.title}`,
                source: "What-if simulation",
              };
              alternatives.push({
                id: alt.id,
                label: `Move "${st.title}" to ${timeOf(new Date(alt.start))} to ${timeOf(new Date(alt.end))}`,
                description: "Avoids the event and stays before the deadline.",
                fix: altFix,
              });
            }
          }
        }
      }

      if (params.kind === "attend_event") {
        benefits.push(`Attends ${params.title} (${params.start} to ${endTime}) on ${dateLabel(params.date)}.`);
      } else {
        benefits.push(`Allocates ${params.durationMinutes} min at ${params.place ?? "campus"} (${params.start} to ${endTime}).`);
      }

      const eventIdSuffix = `${params.date}-${params.start.replace(":", "")}-${params.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 28)}`;
      proposedChanges.push({
        id: `sim-evt-${eventIdSuffix}`,
        type: "add_calendar_event",
        title: params.title,
        start: hypStartIso,
        end: hypEndIso,
        ...(params.place ? { place: params.place } : {}),
        reason: "Confirmed from what-if simulation",
        source: "What-if simulation",
      });

      // Suggest a proactive study block for the most urgent open assignment if none is scheduled for it yet!
      if (primaryTask && !sources.studySessions.some((s) => s.taskId === primaryTask.id)) {
        const dayBusy = [...dayItems, ...extraSimulatedBlocks];
        const slot = findBestStudySlot(primaryTask, params.date, 60, dayBusy, sources.studySessions, tasks, now)
          ?? findBestStudySlot(primaryTask, params.date, 30, dayBusy, sources.studySessions, tasks, now);
        if (slot) {
          const studyFix: Fix = {
            id: `sim-study-${primaryTask.id}`,
            type: "add_study_session",
            sessionId: slot.id,
            taskId: slot.taskId,
            title: slot.title,
            start: slot.start,
            end: slot.end,
            reason: `Protects ${primaryTask.title} before its deadline while fitting ${params.title}`,
            source: "What-if simulation",
          };
          alternatives.push({
            id: slot.id,
            label: `Add study slot for ${primaryTask.title}: ${timeOf(new Date(slot.start))} to ${timeOf(new Date(slot.end))}`,
            description: `Keeps coursework on track before ${timeOf(new Date(primaryTask.due))}.`,
            fix: studyFix,
          });
        }
      }
    } else {
      benefits.push(`Skips ${params.title}, keeping ${baselineStudyToday} min of study time free.`);
    }
  }

  // Travel check when place and adjacent commitment exist
  let travelImpact: SimulationResult["travelImpact"] = null;
  if (params.include && params.place && placeId(params.place)) {
    const dayItems = commitmentsOnDate(params.date, sources);
    const prev = dayItems.filter((c) => Date.parse(c.end) <= Date.parse(hypStartIso)).sort((a, b) => Date.parse(b.end) - Date.parse(a.end))[0];
    const next = dayItems.find((c) => Date.parse(c.start) >= Date.parse(hypEndIso));
    const outboundMin = prev?.room && placeId(prev.room) ? estimateWalk(prev.room, params.place) ?? undefined : undefined;
    const onwardMin = next?.room && placeId(next.room) ? estimateWalk(params.place, next.room) ?? undefined : undefined;
    if (outboundMin !== undefined || onwardMin !== undefined) {
      const gapAfter = next ? Math.round((Date.parse(next.start) - Date.parse(hypEndIso)) / MINUTE) : undefined;
      if (gapAfter !== undefined && onwardMin !== undefined && gapAfter < onwardMin) {
        conflicts.push({
          label: `Travel from ${params.place} to ${next?.room}`,
          withLabel: `${next?.label} starts ${gapAfter} min later`,
          timeRange: `${endTime} to ${timeOf(new Date(next!.start))}`,
          severity: "warning",
        });
      }
      travelImpact = {
        from: prev?.room,
        to: params.place,
        onward: next?.room,
        outboundMin,
        onwardMin,
        note: "Estimated walking times from campus geometry with buffer, not live directions.",
      };
    }
  }

  const simulatedSources: SimulationSources = { ...sources, classes: simulatedClasses, studySessions: simulatedSessions };
  const simulatedDayBlocks: BusyBlock[] = [
    ...commitmentsOnDate(activeDate, simulatedSources),
    ...extraSimulatedBlocks.filter((b) => ymd(Date.parse(b.start)) === activeDate),
  ];
  const simulatedStudyToday = availableStudyMinutesOnDay(activeDate, simulatedDayBlocks, now);
  const simulatedStudyBeforeDeadline = primaryTask
    ? availableStudyMinutesBefore(now, primaryTask.due, simulatedSources, extraSimulatedBlocks, simulatedSessions)
    : simulatedStudyToday;

  const deadlineImpacts: DeadlineImpact[] = openTasks.slice(0, 3).map((t) => {
    const remainingMin = availableStudyMinutesBefore(now, t.due, simulatedSources, extraSimulatedBlocks, simulatedSessions);
    const hasSession = simulatedSessions.some((s) => s.taskId === t.id && Date.parse(s.end) <= Date.parse(t.due));
    const sessionMovedPastDue = simulatedSessions.some((s) => s.taskId === t.id && Date.parse(s.end) > Date.parse(t.due));
    const dueLabelStr = `${dateLabel(ymd(Date.parse(t.due)))} ${timeOf(new Date(t.due))}`;
    const taskCourse = sources.assignments.find((a) => a.id === t.id)?.courseId;
    const courseCode = taskCourse ? COURSE_BY_ID[taskCourse]?.code ?? taskCourse.toUpperCase() : "Course";
    if (sessionMovedPastDue) {
      return { assignmentId: t.id, title: t.title, courseCode, due: t.due, status: "at-risk", reason: `Simulated study session ends after the ${dueLabelStr} deadline.` };
    }
    if (remainingMin < 30 && !hasSession) {
      return { assignmentId: t.id, title: t.title, courseCode, due: t.due, status: "at-risk", reason: `Only ${remainingMin} min of daytime study window left before ${dueLabelStr} (estimated ${ESTIMATED_TASK_MINUTES} min needed).` };
    }
    if (!hasSession && remainingMin < ESTIMATED_TASK_MINUTES + 30) {
      return { assignmentId: t.id, title: t.title, courseCode, due: t.due, status: "tight", reason: `${remainingMin} min free before ${dueLabelStr} with no saved study session yet (estimated ${ESTIMATED_TASK_MINUTES} min needed).` };
    }
    return {
      assignmentId: t.id,
      title: t.title,
      courseCode,
      due: t.due,
      status: "safe",
      reason: hasSession
        ? `Study session scheduled before ${dueLabelStr}, plus ${remainingMin} min free.`
        : `${remainingMin} min free before ${dueLabelStr} (estimated ${ESTIMATED_TASK_MINUTES} min needed).`,
    };
  });

  // Phase check (revision / exam weeks)
  const phase = phaseOfDate(params.date).phase;
  if (params.include && (phase === "revision" || phase === "exams")) {
    assumptions.push(`Selected date falls in ${phase === "revision" ? "revision week" : "exam weeks"}.`);
  }

  const blockingConflicts = conflicts.filter((c) => c.severity === "blocking");
  const canApply = params.include && proposedChanges.length > 0 && (params.kind !== "postpone_study" || blockingConflicts.length === 0);
  const applyBlockReason = !params.include
    ? "Switch the scenario On to apply changes."
    : params.kind === "postpone_study" && blockingConflicts.length > 0
      ? blockingConflicts[0].withLabel
      : params.kind === "lecturer_absence"
        ? (alternatives.length > 0
          ? "Tick an optional study adjustment above before saving, or keep simulating."
          : "Official timetable classes cannot be cancelled by simulation.")
        : proposedChanges.length === 0
          ? "No valid schedule modification to apply."
          : undefined;

  return {
    params,
    assumptions,
    baseline: {
      availableStudyMinutesToday: baselineStudyToday,
      availableStudyMinutesBeforeDeadline: baselineStudyBeforeDeadline,
      conflictsCount: 0,
    },
    simulated: {
      availableStudyMinutesToday: simulatedStudyToday,
      availableStudyMinutesBeforeDeadline: simulatedStudyBeforeDeadline,
      conflictsCount: conflicts.length,
    },
    deltaStudyMinutes: simulatedStudyToday - baselineStudyToday,
    conflicts,
    benefits,
    deadlineImpacts,
    travelImpact,
    alternatives,
    proposedChanges,
    canApply,
    applyBlockReason,
  };
}
