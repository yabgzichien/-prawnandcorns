import { academicAnswer, assignmentFacts, SUBMISSION_NOTE } from "./academic-answer.ts";
import { nextWeek } from "./schedule.ts";
import { courseLocation, timetableCard, openWeek, rankDeadlines, feeCard } from "./campus-cards.ts";
import { normalizePlaceLabel, placeId, smartGap, recoverDay, type GapOverrides } from "./intelligence.ts";
import { parseWhatIfRequest, simulateScenario, type SimulationParams } from "./simulation.ts";
import { computeScheduleStamp, formatMemoryForGemini, sanitizeAgentMemory, type AgentSessionMemory } from "./agent-memory.ts";
import { isTime } from "./events/checks.ts";
import { findClubs, getMyClubs, sanitizeJoinedClubs } from "./clubs.ts";
import { analyzeReportedAbsence } from "./lecturer-absence.ts";
import { isDate, sanitizeBookings, sanitizeCancelledBookings } from "./library/policy.ts";
import { detectBookingDate, detectBookingFilter, getMyLibraryBookings, type BookingFilter } from "./library/bookings.ts";
import { hasExplicitClockTime, parseRelativeDate } from "./relative-date.ts";
import { readingFromArgs } from "./plans/parse.ts";
import { ASSIGNMENTS } from "./data/academics.ts";
import { DEPARTMENTS } from "./data/life.ts";
import { directoryAlias, photoOnly } from "./reply-places.ts";
import { findRoom, PLACE_BY_ID, searchCampus, type Room } from "./data/campus.ts";
import { walkingEndpoints, isDirectionsRequest, resolveWalkStop } from "./navigation/route.ts";
import { emailQuestions, needsOnset, needsSymptom } from "./communication.ts";
import { makeModelGuidedRequest } from "./model-guided-questions.ts";
import { composeEmail } from "./email.ts";
import { cleanStudentName } from "./onboarding.ts";
import { draftTicket } from "./aska.ts";
import type { SearchResponse } from "./knowledge/search.ts";
import { LEAVE_REASON_INFO, classesMissed, draftLeave, isLeaveRequest, leaveWarnings, rangeLabel } from "./leave.ts";
import { dayOffSummary, isSickDayRequest, planDayOff } from "./day-off.ts";
import { PARTY_ERROR, explicitParty, validParty } from "./library/party-size.ts";
import { findRooms, parseRoomRequest } from "./library/search.ts";
import { checkApplication, problemsOf, warningsOf } from "./events/checks.ts";
import { draftFromRequest, explicitEventName, parseEventRequest } from "./events/request.ts";
import { eventStatusOf, pendingCount } from "./events/decisions.ts";
import { SEEDED_APPLICATIONS, SEEDED_DECISIONS } from "./events/seed.ts";
import { lineWhenText } from "./events/summary.ts";
import { upcomingCampusEvents } from "./events/upcoming.ts";
import type { Decisions, EventApplication } from "./events/types.ts";
import { buildLedger, outstanding } from "./finance/ledger.ts";
import { findDocuments, parseDocumentRequest } from "./finance/search.ts";
import { libraryRooms } from "./world/payloads.ts";
import { buildWorld, cleanEventIds } from "./world/world.ts";
import { DEMO_NOW } from "./time.ts";
import { DEFAULT_TARGET, GE_BY_CODE, GE_CATALOGUE, STUDENT_STREAM } from "./electives/catalogue.ts";
import { meetingLabel } from "./electives/parse.ts";
import { courseStatus, parsedOf, suggestSets } from "./electives/plan.ts";
import { parseGeRequest, plannerHref } from "./electives/request.ts";
import { ALLOWED_STREAMS, DEFAULT_PREFS } from "./electives/types.ts";
import { demoStudyProposal, sanitizeDemoStudySessions } from "./planning-demo.ts";
import { sanitizeGoals, sanitizePreferences } from "./goals/sanitize.ts";
import { goalFromReading, parseGoalRequest, readingFromGoalArgs } from "./goals/request.ts";
import { planGoal } from "./goals/plan.ts";
import { describeGoalPlan } from "./goals/summary.ts";
import { parsePreferenceRequest } from "./goals/preferences-request.ts";
import { assessCommitment, parseCommitmentQuestion } from "./advice/commitment.ts";
import { POLICY_NOTE } from "./advice/policy.ts";
import { assessEntry } from "./plans/assess.ts";
import type { GeminiToolResult } from "./gemini-agent.ts";
import type { AiProvider } from "./ai-provider.ts";
import { checkEventFit } from "./eventfit/check.ts";
import { findUrl, readEventLink, readEventText, sanitizeFields, type EventReading } from "./eventfit/read.ts";
import { EXAMS, examName, semesterStatus } from "./calendar/semester.ts";
import { timeAlerts } from "./calendar/alerts.ts";
import { detectConflictsTool, getRecentChanges, noticeItems, proposeUpdatesTool, readNotice } from "./agent-tools/campus.ts";
import { extractNotice } from "./agent-tools/gemini-extract.ts";
import { buildCampusContext, EMPTY_CAMPUS_REQUEST, sanitizeCampusRequest, sanitizePlanExtras, type DemoAgentContext } from "./agent-tools/server-context.ts";
import type { ExtractedFact } from "./world/types.ts";

export type { DemoAgentContext };

export type SanitizedDemoRequest = DemoAgentContext & {
  memory: AgentSessionMemory | null;
  gapOverrides?: GapOverrides;
};

/** Never trust browser-provided demo state as real academic information. Only ids and capped text arrive. */
export function sanitizeDemoContext(raw: unknown): SanitizedDemoRequest {
  const value = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const ids = new Set(ASSIGNMENTS.map((task) => task.id));
  const submitted = Array.isArray(value.submitted)
    ? [...new Set(value.submitted.filter((id): id is string => typeof id === "string" && ids.has(id)))].slice(0, 30)
    : [];
  const rawGap = value.gapOverrides && typeof value.gapOverrides === "object" && !Array.isArray(value.gapOverrides)
    ? value.gapOverrides as Record<string, unknown>
    : null;
  const gapOverrides: GapOverrides | undefined = rawGap
    ? {
        ...(typeof rawGap.origin === "string" && placeId(rawGap.origin) ? { origin: rawGap.origin.toUpperCase() } : {}),
        ...(typeof rawGap.destination === "string" && normalizePlaceLabel(rawGap.destination) ? { destination: normalizePlaceLabel(rawGap.destination)! } : {}),
        ...(typeof rawGap.requestedMinutes === "number" && Number.isFinite(rawGap.requestedMinutes) && rawGap.requestedMinutes > 0
          ? { requestedMinutes: Math.min(180, Math.round(rawGap.requestedMinutes)) }
          : {}),
      }
    : undefined;
  const candidate = sanitizeAgentMemory(value.memory);
  const scope = value.memoryScope && typeof value.memoryScope === "object" && !Array.isArray(value.memoryScope)
    ? value.memoryScope as Record<string, unknown> : null;
  const memory = candidate && scope && typeof scope.conversationId === "string" &&
    typeof scope.temporary === "boolean" && candidate.conversationId === scope.conversationId &&
    candidate.temporary === scope.temporary ? candidate : null;
  const rawEvents = value.events && typeof value.events === "object" && !Array.isArray(value.events)
    ? value.events as Record<string, unknown>
    : null;
  const events = rawEvents && Array.isArray(rawEvents.applications)
    ? {
        applications: rawEvents.applications.slice(0, 20) as EventApplication[],
        decisions: rawEvents.decisions && typeof rawEvents.decisions === "object" && !Array.isArray(rawEvents.decisions)
          ? rawEvents.decisions as Decisions
          : {},
      }
    : undefined;
  return {
    submitted,
    joined: sanitizeJoinedClubs(value.joined),
    ...(events ? { events } : {}),
    ...(cleanStudentName(value.studentName) ? { studentName: cleanStudentName(value.studentName) } : {}),
    studySessions: sanitizeDemoStudySessions(value.studySessions),
    ...sanitizePlanExtras(value),
    goals: sanitizeGoals(value.goals),
    preferences: sanitizePreferences(value.preferences),
    campus: value.campus ? sanitizeCampusRequest(value.campus) : EMPTY_CAMPUS_REQUEST,
    library: value.library && typeof value.library === "object"
      ? {
          events: cleanEventIds(Array.isArray((value.library as { events?: unknown }).events) ? (value.library as { events: unknown[] }).events : []),
          bookings: sanitizeBookings((value.library as { bookings?: unknown }).bookings),
          cancelledBookings: sanitizeCancelledBookings((value.library as { cancelledBookings?: unknown }).cancelledBookings),
        }
      : { events: [], bookings: [], cancelledBookings: [] },
    memory,
    gapOverrides: memory ? gapOverrides : undefined,
  };
}

/** Use one server-rebuilt snapshot for prompt memory and tool defaults. */
export function prepareDemoMemoryContext(raw: unknown) {
  const context = sanitizeDemoContext(raw);
  const rebuilt = buildCampusContext(context);
  const currentStamp = computeScheduleStamp({
    classes: rebuilt.data.classes, assignments: rebuilt.data.assignments,
    submitted: context.submitted, studySessions: context.studySessions,
    personalEvents: context.personalEvents, bookings: context.library.bookings,
    cancelledBookings: context.library.cancelledBookings, asOf: context.campus.asOf,
  });
  const stale = Boolean(context.memory && context.memory.scheduleStamp !== currentStamp);
  const memoryContext = formatMemoryForGemini(context.memory, stale);
  if (stale) {
    context.memory = null;
    context.gapOverrides = undefined;
  }
  return { context, memoryContext, currentStamp, discardedMemory: !context.memory };
}

export type DemoExecutorOptions = {
  prompt: string;
  context: DemoAgentContext & { memory?: AgentSessionMemory | null; gapOverrides?: GapOverrides };
  apiKey: string;
  provider?: AiProvider;
  /** Model for the second, stricter call that reads one email. */
  model: string;
  fetcher?: typeof fetch;
  signal?: AbortSignal;
  /** Public-page search, injected by the route so this file stays loadable in Node tests. */
  searchKnowledge?: (query: string) => Promise<SearchResponse>;
};

/**
 * The only actions the model can execute. All are read-only or proposal-only. The server rebuilds the campus
 * from ids, so nothing the browser sends can add an email, change a date or invent an update.
 */
export function createDemoExecutor(options: DemoExecutorOptions) {
  const { prompt, context } = options;
  const ctx = buildCampusContext(context);
  const fitSources = () => ({ thisWeek: ctx.data.classes, studySessions: context.studySessions, personalEvents: context.personalEvents, bookings: context.library.bookings, assignments: ctx.data.assignments });
  // Facts the extraction tool produced this run. Later tools use these, never facts supplied by the model.
  const extracted = new Map<string, ExtractedFact[]>();
  const facts = () => [...extracted].flatMap(([noticeId, list]) => list.map((fact) => ({ noticeId, fact })));

  async function executeDemoTool(name: string, args: Record<string, unknown>, attemptSignal?: AbortSignal): Promise<GeminiToolResult> {
    switch (name) {
      case "ask_guided_questions": {
        // With earlier turns in memory the model asks for the effort itself and skips plan_goal, whose card is the real control.
        if (parseGoalRequest(prompt, DEMO_NOW, ctx.data.assignments).isGoal) return executeDemoTool("plan_goal", { request: prompt }, attemptSignal);
        const request = makeModelGuidedRequest(prompt, args.questions);
        return request
          ? { value: { pending: true }, summary: "Asked the student for details", card: { kind: "model-questions", request } }
          : { value: { pending: false, reason: "Invalid question group. Ask a concise question in chat instead." }, summary: "Question group rejected" };
      }
      case "evaluate_smart_gap":
      case "simulate_what_if":
      case "propose_day_recovery": {
        const sources = { classes: ctx.data.classes, assignments: ctx.data.assignments, studySessions: context.studySessions, personalEvents: context.personalEvents, bookings: context.library.bookings, submitted: context.submitted, now: ctx.now };
        if (name === "evaluate_smart_gap") {
          const argDest = typeof args.destination === "string" ? normalizePlaceLabel(args.destination) ?? undefined : undefined;
          const argOrigin = typeof args.origin === "string" && placeId(args.origin) ? args.origin.toUpperCase() : undefined;
          const argMins = typeof args.requestedMinutes === "number" && Number.isFinite(args.requestedMinutes) && args.requestedMinutes > 0
            ? Math.min(180, Math.round(args.requestedMinutes))
            : undefined;
          const overrides: GapOverrides = {
            origin: argOrigin ?? context.gapOverrides?.origin ?? context.memory?.confirmed.origin ?? context.memory?.assumed.origin,
            destination: argDest ?? context.gapOverrides?.destination ?? context.memory?.confirmed.destination,
            requestedMinutes: argMins ?? context.gapOverrides?.requestedMinutes ?? context.memory?.confirmed.timeBudgetMinutes,
          };
          const result = smartGap(prompt, sources, overrides);
          const fitCount = result.options.filter((o) => o.fits).length;
          return { value: { ...result, source: "fictional_demo", saved: false }, summary: `${result.minutes} free min; ${fitCount} estimated option${fitCount === 1 ? " fits" : "s fit"}`, card: { kind: "smart-gap", result } };
        }
        if (name === "simulate_what_if") {
          const req = typeof args.request === "string" && args.request.trim() ? args.request.slice(0, 400) : prompt;
          const prev = context.memory?.entities.lastSimulation;
          const parsed = parseWhatIfRequest(req, sources);
          const relDate = parseRelativeDate(req, DEMO_NOW, { includeLaterAsToday: true, bareSameWeekdayNextWeek: true })?.date;
          const kind = args.kind === "attend_event" || args.kind === "postpone_study" || args.kind === "spend_time"
            ? args.kind
            : prev?.kind && /\b(earlier|shorter|longer|skip|leave|make it)\b/i.test(req)
              ? prev.kind
              : parsed.kind;
          const simParams: SimulationParams = {
            ...(prev && /\b(earlier|shorter|longer|skip|leave|make it)\b/i.test(req) ? prev : parsed),
            kind,
            title: typeof args.title === "string" && args.title.trim() ? args.title.trim().slice(0, 80) : (prev && /\b(earlier|shorter|longer|skip|leave|make it)\b/i.test(req) ? prev.title : parsed.title),
            date: relDate ?? (typeof args.date === "string" && isDate(args.date) ? args.date : (prev && /\b(earlier|shorter|longer|skip|leave|make it)\b/i.test(req) ? prev.date : parsed.date)),
            start: typeof args.start === "string" && isTime(args.start) ? args.start : (prev && /\b(earlier|shorter|longer|skip|leave|make it)\b/i.test(req) ? prev.start : parsed.start),
            durationMinutes: typeof args.durationMinutes === "number" && Number.isFinite(args.durationMinutes)
              ? Math.max(15, Math.min(360, Math.round(args.durationMinutes)))
              : prev && /\b(earlier|shorter|cut short)\b/i.test(req) && !/\b\d+\s*(?:min|minutes|hour|hours)\b/i.test(req)
                ? Math.max(30, prev.durationMinutes >= 90 ? 60 : prev.durationMinutes - 30)
                : parsed.durationMinutes,
            place: typeof args.place === "string" && args.place.trim() ? args.place.trim().slice(0, 40) : parsed.place,
            include: typeof args.include === "boolean" ? args.include : parsed.include,
            ...(typeof args.targetDate === "string" && isDate(args.targetDate) ? { targetDate: args.targetDate } : {}),
            ...(typeof args.targetStart === "string" && isTime(args.targetStart) ? { targetStart: args.targetStart } : {}),
          };
          const result = simulateScenario(simParams, sources);
          return {
            value: { ...result, source: "fictional_demo", saved: false },
            summary: `${result.simulated.availableStudyMinutesToday} min study time left; ${result.conflicts.length} conflict${result.conflicts.length === 1 ? "" : "s"}; ${result.alternatives.length} alternative${result.alternatives.length === 1 ? "" : "s"}`,
            card: { kind: "what-if", result },
          };
        }
        const result = recoverDay(sources);
        return { value: { ...result, source: "fictional_demo", saved: false }, summary: `${result.conflicts.length} affected commitment${result.conflicts.length === 1 ? "" : "s"}; ${result.proposal.fixes.length} proposed move${result.proposal.fixes.length === 1 ? "" : "s"}, not saved`, card: { kind: "day-recovery", result } };
      }
      case "get_demo_assignments": {
        const tasks = assignmentFacts(ctx.data, context.submitted);
        const showDeadlines = /\b(deadlines?|assignments?|homework|due)\b/i.test(prompt)
          && !/\b(plan|schedule|fees?|tuition)\b/i.test(prompt);
        return {
          value: { source: ctx.data.live.includes("moodle") ? "connected_moodle_demo" : "fictional_demo", tasks, note: SUBMISSION_NOTE },
          card: showDeadlines ? { kind: "deadlines", items: rankDeadlines(openWeek(ctx.data.assignments, context.submitted)) } : undefined,
          summary: `Read ${tasks.length} fictional assignment${tasks.length === 1 ? "" : "s"}`,
        };
      }
      case "get_demo_timetable": {
        const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
        const classes = ctx.data.classes.map(item => ({
          id: item.id, day: days[item.day], course: item.courseId.toUpperCase(), kind: item.kind, noticeId: item.noticeId,
          start: item.start, end: item.end, room: item.room, originalRoom: item.originalRoom, status: item.status,
        }));
        const showTimetable = courseLocation(prompt) || /\b(timetable|classes|lectures?|next class|class schedule)\b|课表/i.test(prompt);
        return {
          value: { source: ctx.data.live.includes("ac") ? "connected_academic_centre_demo" : "fictional_demo", weekStart: "2026-12-14", regularNextWeek: nextWeek(ctx.data.classes).map(c => ({ date: "2026-12-" + (14 + c.day), course: c.courseId.toUpperCase(), start: c.start, end: c.end, room: c.room })), timeZone: "Asia/Kuala_Lumpur", classes },
          card: showTimetable ? timetableCard(prompt, ctx.data.classes) : undefined,
          summary: `Read ${classes.length} fictional class slot${classes.length === 1 ? "" : "s"}`,
        };
      }
      case "propose_study_plan": {
        // Original prompt, not an LLM-rewritten time, is the input to this deterministic safety check.
        const proposal = demoStudyProposal(prompt, context.submitted, context.studySessions, { assignments: ctx.data.assignments, classes: ctx.data.classes });
        return {
          value: { source: "fictional_demo", proposal, saved: false, requiresStudentConfirmation: true },
          summary: `${proposal.sessions.length} proposed session${proposal.sessions.length === 1 ? "" : "s"}; ${proposal.skipped.length} omitted; not saved`,
          card: { kind: "study-plan", proposal },
        };
      }
      case "find_demo_room": {
        const endpoints = walkingEndpoints(prompt);
        const query = endpoints?.to ?? (typeof args.query === "string" ? args.query.slice(0, 80).trim() : "");
        const rawFrom = typeof args.from === "string" ? args.from.slice(0, 80).trim() : "";
        const alias = process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" ? directoryAlias(query) : undefined;
        if (alias?.startsWith("scene-")) {
          const landmark = photoOnly.get(Number(alias.slice(6)))?.[0];
          return { value: { source:"local_panorama", landmark, walkingStop:false }, summary:"Matched a panorama only" };
        }
        const hits = query ? searchCampus(alias ?? query, 5) : [];
        const matches = hits.map((hit) => hit.type === "room"
          ? { code: hit.room.code, name: hit.room.name, floor: hit.room.floor, place: hit.place.name }
          : { id: hit.place.id, place: hit.place.name, category: hit.place.kind });
        const top = hits[0];
        const wantsDirections = args.navigate === true || isDirectionsRequest(prompt);
        const origin = endpoints?.from ?? (rawFrom ? resolveWalkStop(rawFrom)?.code : undefined);
        let card: GeminiToolResult["card"];
        const exactRoom = query ? findRoom(alias ?? query) ?? findRoom(query) : undefined;
        const exactPlace = !exactRoom && top?.type === "place" ? top.place : undefined;
        if (exactRoom && PLACE_BY_ID[exactRoom.place]) {
          const canWalk = wantsDirections && Boolean(resolveWalkStop(exactRoom.code));
          card = { kind: "room", room: exactRoom, place: PLACE_BY_ID[exactRoom.place], ...(canWalk ? { navigate: true } : {}), ...(origin ? { from: origin } : {}) };
        } else if (exactPlace) {
          const room: Room = { code: exactPlace.id, place: exactPlace.id, floor: "Campus building", name: exactPlace.name, type: "Hall" };
          const canWalk = wantsDirections && Boolean(resolveWalkStop(exactPlace.id));
          card = { kind: "room", room, place: exactPlace, ...(canWalk ? { navigate: true } : {}), ...(origin ? { from: origin } : {}) };
        }
        return {
          value: { source: "illustrative_campus_directory", matches, directionsOpened: Boolean(card && card.kind === "room" && card.navigate) },
          summary: `${matches.length} illustrative match${matches.length === 1 ? "" : "es"}`,
          ...(card ? { card } : {}),
        };
      }
      case "get_demo_finance": {
        const f = ctx.data.fees;
        return {
          value: { source: f.live ? "connected_finance_demo" : "fictional_demo", currency: f.currency, total: f.tuitionTotal, paid: f.paid, dues: f.dues },
          card: /\b(fees?|tuition|owe|instalments?|installments?|balance|finance)\b/i.test(prompt) ? feeCard(f) : undefined,
          summary: "Read fictional tuition example",
        };
      }
      case "get_recent_changes":
        return getRecentChanges(ctx, { forModel: true });
      case "read_notice":
        return readNotice(ctx, args.noticeId);
      case "extract_notice": {
        const id = typeof args.noticeId === "string" ? args.noticeId.slice(0, 120) : "";
        const notice = noticeItems(ctx).find((n) => n.id === id);
        if (!notice) return { value: { error: "No such notice." }, summary: "Notice not found" };
        const result = await extractNotice({ notice, ctx, apiKey: options.apiKey, provider: options.provider, model: options.model, fetcher: options.fetcher, signal: attemptSignal ?? options.signal });
        extracted.set(notice.id, result.facts);
        const acts = result.facts.filter((f) => f.type !== "no_action");
        return {
          value: {
            noticeId: notice.id, readBy: result.via, ...(result.note ? { note: result.note } : {}),
            facts: result.facts.map((f) => ({ ...f, willBeTreatedAs: f.confidence === "low" && f.type !== "no_action" ? "a question for the student, never a change" : f.type === "no_action" ? "nothing to do" : "a fact checked by code" })),
            rule: "Never present a low-confidence fact as certain. Ask the student instead.",
          },
          summary: result.facts.length === 0 ? "No facts extracted" : acts.length ? `${acts.length} fact${acts.length === 1 ? "" : "s"} (${result.facts.map((f) => f.confidence).join("/")} confidence), read by ${result.via}` : "No action needed",
        };
      }
      case "detect_conflicts":
        return detectConflictsTool(ctx, facts());
      case "propose_updates":
        return proposeUpdatesTool(ctx, args.items, facts());
      case "draft_email": {
        const dept = DEPARTMENTS.find((d) => d.id === args.department);
        const need = typeof args.need === "string" ? args.need.slice(0, 300) : "";
        if (!dept || !need.trim()) return { value: { error: "Choose an office from the list and say what the student needs." }, summary: "Draft not created" };
        const draft = composeEmail(dept, need, "formal", context.studentName);
        const questions = emailQuestions(need);
        return {
          value: { draft: { to: `${dept.name} <${dept.email}>`, subject: draft.subject, body: draft.body }, sent: false, questions, ready: !questions.some(q => !q.optional), note: "Compass never sends email. If questions remain, the student answers them in the review form before sending." },
          summary: `Drafted an email to ${dept.name}; not sent`,
          card: { kind: "email", draft, need },
        };
      }
      case "find_finance_documents": {
        const finance = context.campus.asOf.finance;
        if (!finance) return { value: { error: "The Finance Office demo is not connected. Official access is unavailable. Fictional statements are optional in Connections." }, summary: "Finance not connected" };
        const request = typeof args.request === "string" ? args.request.slice(0, 300) : "";
        const parsed = parseDocumentRequest(request);
        const entries = buildLedger(buildWorld(finance));
        const found = parsed.statement && !parsed.kind && !parsed.topic ? { items: [], exact: true } : findDocuments(entries, parsed);
        return {
          value: {
            understood: parsed.summary, exactMatch: found.exact, outstandingRM: outstanding(entries), sent: false,
            documents: found.items.map(({ doc, other }) => ({ docNo: doc.id, kind: doc.kind, date: doc.date.slice(0, 10), description: doc.description, status: doc.status ?? null, pairedWith: other?.id ?? null })),
            note: "The student downloads the PDF by tapping a button on the card. Nothing is emailed or uploaded.",
          },
          summary: `${found.items.length} document${found.items.length === 1 ? "" : "s"}${found.exact ? "" : " (nearest match)"}; not sent`,
          card: { kind: "documents", summary: parsed.summary, items: found.items, exact: found.exact, entries },
        };
      }
      case "get_my_library_bookings": {
        const rawFilter = typeof args.filter === "string" ? args.filter : "";
        const filter: BookingFilter =
          rawFilter === "upcoming" || rawFilter === "recent" || rawFilter === "completed" || rawFilter === "cancelled" || rawFilter === "all"
            ? rawFilter
            : detectBookingFilter(prompt);
        const promptDate = detectBookingDate(prompt);
        const date = promptDate ?? (typeof args.date === "string" && isDate(args.date) ? args.date : undefined);
        const result = getMyLibraryBookings({
          bookings: context.library.bookings,
          cancelledBookings: context.library.cancelledBookings ?? [],
          events: context.library.events,
          filter,
          date,
          query: prompt,
        });
        return {
          value: {
            filter: result.filter,
            dateFilter: result.dateFilter ?? null,
            activeCount: result.activeCount,
            upcomingCount: result.upcomingCount,
            completedCount: result.completedCount,
            recentCount: result.recentCount,
            cancelledCount: result.cancelledCount,
            ambiguous: result.ambiguous,
            nextScheduledBooking: result.nextScheduledBooking
              ? { roomId: result.nextScheduledBooking.roomId, date: result.nextScheduledBooking.date, startTime: result.nextScheduledBooking.startTime, endTime: result.nextScheduledBooking.endTime }
              : null,
            mostRecentBooking: result.mostRecentBooking
              ? { roomId: result.mostRecentBooking.roomId, date: result.mostRecentBooking.date, startTime: result.mostRecentBooking.startTime, endTime: result.mostRecentBooking.endTime }
              : null,
            bookings: result.items.map((item) => ({
              roomId: item.roomId,
              roomName: item.roomName,
              location: item.location,
              date: item.date,
              dateLabel: item.dateLabel,
              startTime: item.startTime,
              endTime: item.endTime,
              status: item.status,
              canCancel: item.canCancel,
              closedRemark: item.closedRemark ?? null,
            })),
            saved: false,
            note: "Read directly from the latest saved browser bookings. Bookings outside Compass are not visible. Nothing was modified. To cancel, confirm on the card.",
          },
          summary: `${result.activeCount} active, ${result.completedCount} completed, ${result.cancelledCount} cancelled (${result.filter}${result.dateFilter ? `, ${result.dateFilter}` : ""})`,
          card: { kind: "bookings", result },
        };
      }
      case "get_my_clubs": {
        const result = getMyClubs(context.joined ?? []);
        return {
          value: {
            savedInterests: result.savedInterests,
            waitlisted: result.waitlisted,
            confirmedMemberships: result.confirmedMemberships,
            totalSaved: result.totalSaved,
            disclaimer: result.disclaimer,
            saved: false,
          },
          summary: `${result.savedInterests.length} saved interest${result.savedInterests.length === 1 ? "" : "s"}, ${result.waitlisted.length} waitlisted, 0 confirmed`,
          card: { kind: "my-clubs", result },
        };
      }
      case "find_clubs": {
        const query = typeof args.query === "string" && args.query.trim() ? args.query.slice(0, 300) : prompt;
        const result = findClubs(query, ctx.data.classes);
        const clashes = result.clashes.map((x) => ({
          clubId: x.club.id,
          clubName: x.club.name,
          meets: x.club.meets,
          session: `${x.session.courseId} ${x.session.kind} (${x.session.start} to ${x.session.end})`,
        }));
        return {
          value: {
            matched: result.matched,
            totalCatalogCount: result.totalCatalogCount,
            clubs: result.clubs.map((c) => ({
              id: c.id,
              name: c.name,
              category: c.category,
              blurb: c.blurb,
              meets: c.meets,
              ...(c.room ? { room: c.room } : {}),
              members: c.members,
              recruiting: c.recruiting,
              tags: c.tags,
            })),
            clashes,
            assumedMeetingMinutes: 60,
            note: "Fictional demo club directory. Nothing was saved or joined; the student can register interest on the card or in Clubs.",
          },
          summary: result.matched
            ? `${result.clubs.length} matching club${result.clubs.length === 1 ? "" : "s"}; ${clashes.length ? `${clashes.length} clash${clashes.length === 1 ? "" : "es"}` : "no timetable clashes"}`
            : `Top ${result.clubs.length} recruiting clubs (no exact interest match)`,
          card: { kind: "clubs", items: result.clubs },
        };
      }
      case "get_upcoming_events": {
        const events = upcomingCampusEvents(DEMO_NOW);
        return {
          value: {
            asOf: new Date(Date.now() + 28800000).toISOString().slice(0, 10),
            events: events.map((e) => ({
              id: e.id,
              title: e.title,
              when: e.when,
              date: e.date,
              start: e.start,
              end: e.end,
              where: e.where,
              ...(e.clubId ? { clubId: e.clubId } : {}),
              ...(e.room ? { room: e.room } : {}),
            })),
            note: "Fictional demo campus events.",
          },
          summary: `${events.length} upcoming fictional campus event${events.length === 1 ? "" : "s"}`,
          ...(events.length ? { card: { kind: "upcoming-events" as const, eventIds: events.map(event => event.id) } } : {}),
        };
      }
      case "get_event_applications": {
        const applications = context.events?.applications ?? SEEDED_APPLICATIONS;
        const decisions = context.events?.decisions ?? SEEDED_DECISIONS;
        const items = applications.map((a) => ({
          id: a.id,
          name: a.name,
          date: a.date,
          status: eventStatusOf(a, decisions),
          answered: a.lines.length - pendingCount(a, decisions),
          total: a.lines.length,
        }));
        return {
          value: {
            applications: items,
            note: items.length
              ? "Fictional demo club event applications. Open Club events to view remarks, room swaps, or download the booking slip."
              : "No club event applications saved yet.",
          },
          summary: items.length
            ? `${items.length} club event application${items.length === 1 ? "" : "s"}`
            : "No club event applications saved",
          ...(items.length ? { card: { kind: "event-status" as const, items } } : {}),
        };
      }
      case "assess_reported_lecturer_absence": {
        const rawReq = typeof args.request === "string" && args.request.trim() ? args.request.slice(0, 400) : prompt;
        const courseHint = typeof args.courseOrLecturer === "string" && args.courseOrLecturer.trim()
          ? args.courseOrLecturer.slice(0, 120)
          : context.memory?.confirmed.courseCode;
        const analysis = analyzeReportedAbsence({
          text: rawReq,
          courseHint,
          classes: ctx.data.classes,
          notices: ctx.data.notices,
          now: ctx.now,
        });
        if (analysis.status === "needs-clarification") {
          return {
            value: {
              status: "needs_clarification",
              userReported: true,
              officialNoticesOnFile: analysis.officialNoticesSummary,
              question: analysis.question,
              courseOptions: analysis.options,
              officialTimetableModified: false,
              saved: false,
            },
            summary: "Needs course or lecturer clarification; official timetable unchanged",
            card: { kind: "suggest", prompts: analysis.options.map((opt) => `My lecturer for ${opt} will be absent this week`) },
          };
        }
        const sources = {
          classes: ctx.data.classes,
          assignments: ctx.data.assignments,
          studySessions: context.studySessions,
          personalEvents: context.personalEvents,
          bookings: context.library.bookings,
          submitted: context.submitted,
          now: ctx.now,
        };
        const simResult = simulateScenario(analysis.simulationParams, sources);
        const recovery = recoverDay(sources);
        return {
          value: {
            status: "identified",
            userReported: true,
            course: { code: analysis.course.code, title: analysis.course.title, lecturer: analysis.course.lecturer },
            affectedUpcoming: analysis.affectedUpcoming,
            earlierThisWeek: analysis.earlierThisWeek,
            alreadyOfficiallyCancelled: analysis.alreadyOfficiallyCancelled,
            officialNoticesOnFile: analysis.officialNoticesSummary,
            simulationSummary: {
              date: simResult.params.date,
              freedMinutesOnTargetDay: simResult.deltaStudyMinutes,
              alternativesCount: simResult.alternatives.length,
            },
            dayRecoveryConflicts: recovery.conflicts.length,
            officialTimetableModified: false,
            saved: false,
            note: "Treated as user-reported information. Official demo timetable entries and saved plans remain unchanged.",
          },
          summary: `${analysis.course.code}: ${analysis.affectedUpcoming.length} upcoming session${analysis.affectedUpcoming.length === 1 ? "" : "s"} identified; isolated simulation ready`,
          card: { kind: "what-if", result: simResult },
        };
      }
      case "find_library_rooms": {
        const request = typeof args.request === "string" ? args.request.slice(0, 300) : "";
        const count = explicitParty(prompt);
        const original = parseRoomRequest(prompt);
        const parsed = parseRoomRequest(original.isRoomRequest ? prompt : request, new Date(), count ?? (args.people !== undefined ? String(args.people) : undefined));
        const requested = explicitParty(request);
        if (parsed.invalidParty || (requested !== undefined && !validParty(requested)) ||
            (args.people !== undefined && !validParty(String(args.people)))) {
          return { value: { error: PARTY_ERROR, rooms: [], saved: false }, summary: PARTY_ERROR };
        }
        const world = buildWorld(context.library.events);
        const found = await findRooms(async (date) => libraryRooms(world, date)!, parsed, context.library.bookings);
        return {
          value: {
            understood: parsed.summary, reason: found.reason, exactMatch: !found.alternatives, saved: false,
            rooms: found.options.map((o) => ({ room: o.roomId, date: o.date, slot: `${o.slot}`, note: "free and allowed by the booking rules" })),
            note: "No new booking was made. The student taps Book on a room in the card. Each person can book one two-hour slot a day, up to 3 days ahead.",
          },
          summary: found.options.length ? `${found.options.length} free room${found.options.length === 1 ? "" : "s"}${found.alternatives ? " (nearest match)" : ""}; not booked` : "No free room matched",
          card: { kind: "rooms", summary: found.reason ?? parsed.summary, options: found.options, alternatives: found.alternatives },
        };
      }
      case "plan_goal": {
        const request = typeof args.request === "string" ? args.request.slice(0, 600) : "";
        const reading = readingFromGoalArgs(args, request, DEMO_NOW, ctx.data.assignments);
        const goal = goalFromReading(reading, DEMO_NOW);
        if (!goal) return { value: { understood: reading, stillNeeded: reading.missing, saved: false, note: "The card asks the student for what is missing. Do not guess it, and do not invent sessions." }, summary: `Goal read, still need ${reading.missing.join(" and ") || "a valid deadline"}; not planned`, card: { kind: "goal-plan", reading } };
        const plan = planGoal({ goal, prefs: context.preferences, sources: { ...fitSources(), studySessions: context.studySessions.filter((s) => s.taskId !== goal.id) } });
        return {
          value: { goal: { title: goal.title, deadline: goal.deadline, effortMinutes: goal.effortMinutes }, feasible: plan.feasible, shortfallMinutes: plan.shortfallMinutes, sessions: plan.sessions.map((s) => ({ start: s.start, end: s.end })), reasons: plan.rationale.map((r) => r.text), routineKept: plan.protectedKept, changesThatWouldFit: plan.options.map((o) => o.label), assumptions: [...reading.notes, ...plan.assumptions], plainSummary: describeGoalPlan(goal, plan), saved: false, note: "Code placed and checked every session. The student approves the card; nothing is saved before that." },
          summary: plan.feasible ? `${plan.sessions.length} session${plan.sessions.length === 1 ? "" : "s"} placed and checked; not saved` : `${plan.shortfallMinutes} minutes do not fit; ${plan.options.length} change${plan.options.length === 1 ? "" : "s"} would; not saved`,
          card: { kind: "goal-plan", reading },
        };
      }
      case "assess_commitment": {
        const request = typeof args.request === "string" ? args.request.slice(0, 600) : "";
        const parsed = parseCommitmentQuestion(request, DEMO_NOW, { force: true });
        const given = typeof args.hoursPerWeek === "number" && Number.isFinite(args.hoursPerWeek) && args.hoursPerWeek > 0 && args.hoursPerWeek <= 40 ? args.hoursPerWeek : 0;
        const req = given ? { ...parsed, hoursPerWeek: given, hoursAssumed: false, assumptions: [] } : parsed;
        const a = assessCommitment({ request: req, sources: fitSources(), prefs: context.preferences, goals: context.goals, assignments: ctx.data.assignments, submitted: context.submitted, now: DEMO_NOW });
        return {
          value: { commitment: req.title, hoursPerWeek: req.hoursPerWeek, hoursAssumed: req.hoursAssumed, verdict: a.verdict, weeks: a.weeks, collisions: a.collisions, pressurePoints: a.pressure, routineHit: a.protectedHit, reasons: a.reasons, assumptions: a.assumptions, policyNote: POLICY_NOTE, saved: false, note: "Code decided the verdict from these numbers. Quote it and explain it. Do not change it." },
          summary: `Verdict ${a.verdict}; tightest week leaves ${Math.min(...a.weeks.map((w) => w.slackAfter))} hours; nothing saved`,
          card: { kind: "advice", request: req },
        };
      }
      case "prepare_preference": {
        const request = typeof args.request === "string" ? args.request.slice(0, 400) : "";
        const reading = parsePreferenceRequest(request);
        if (!reading.isRequest || !reading.block) return { value: { error: "That does not read as a routine to keep free. Ask the student for the days and the time." }, summary: "Not a routine" };
        return { value: { routine: reading.block, stillNeeded: reading.missing, saved: false, note: "The student checks the days and times and presses Save. Nothing is saved before that." }, summary: `Prepared a routine: ${reading.block.label}; not saved`, card: { kind: "preference", reading } };
      }
      case "prepare_calendar_entry": {
        const rawReq = typeof args.request === "string" && args.request.trim() ? args.request.slice(0, 600) : prompt;
        const promptHasDate = Boolean(parseRelativeDate(prompt, DEMO_NOW, { includeLaterAsToday: true }));
        const rawHasDate = Boolean(parseRelativeDate(rawReq, DEMO_NOW, { includeLaterAsToday: true }));
        const request = (promptHasDate && !rawHasDate) || (hasExplicitClockTime(prompt) !== hasExplicitClockTime(rawReq)) ? prompt : rawReq;
        const reading = readingFromArgs(args, request, DEMO_NOW);
        const assessment = reading.kind === "event" && !reading.missing.length ? assessEntry(reading.draft, fitSources(), context.preferences, DEMO_NOW) : null;
        return {
          value: { kind: reading.kind, entry: reading.draft, missing: reading.missing, notes: reading.notes, ...(assessment ? { assessment: { verdict: assessment.verdict, headline: assessment.headline, clashes: assessment.clashes.map((c) => `${c.label.split(",")[0]} ${c.start} to ${c.end}`), displacesStudySessions: assessment.displaces.length, alternatives: assessment.alternatives.map((a) => `${a.date} ${a.start} to ${a.end}`) } } : {}), saved: false, currentDemoDate: new Date(Date.now() + 28800000).toISOString().slice(0, 10) },
          summary: `Prepared a ${reading.kind === "todo" ? "to-do" : "calendar event"}, not saved`,
          card: { kind: "plan-entry", reading },
        };
      }
      case "check_event_fit": {
        const request = typeof args.request === "string" ? args.request.slice(0, 2000) : "";
        const given = sanitizeFields(args, "typed");
        let reading: EventReading = given.missing.length === 0 ? given : readEventText(request, DEMO_NOW);
        const url = findUrl(request);
        if (url && given.missing.length) {
          const link = readEventLink(url);
          reading = "unknownLink" in link ? { ...readEventText(request.replace(url, " "), DEMO_NOW), notes: [`Compass does not open links from other sites (${link.unknownLink}). Ask the student to paste the event's text or a screenshot.`] } : link;
        }
        const result = checkEventFit(reading.fields, { thisWeek: ctx.data.classes, studySessions: context.studySessions, personalEvents: context.personalEvents, bookings: context.library.bookings, assignments: ctx.data.assignments });
        return {
          value: { event: reading.fields, assumedEnd: reading.assumedEnd, missing: reading.missing, notes: reading.notes, verdict: result.verdict, headline: result.headline, clashes: result.clashes, warnings: result.warnings.map((w) => w.text), saved: false, booked: false, note: "Plain code decided this. The student decides whether to go. Demo timetable." },
          summary: `Event check: ${result.verdict}`,
          card: { kind: "event-fit", reading },
        };
      }
      case "get_semester_status": {
        const status = semesterStatus(DEMO_NOW);
        const exams = EXAMS.filter((e) => new Date(e.end) > DEMO_NOW).sort((a, b) => a.start.localeCompare(b.start));
        const alerts = timeAlerts({ now: DEMO_NOW, assignments: ctx.data.assignments, markedDone: context.submitted });
        return {
          value: { status, exams: exams.map((e) => ({ name: examName(e), start: e.start, end: e.end, room: e.room, weight: e.weight })), alerts: alerts.map((a) => ({ level: a.level, title: a.title, detail: a.detail })), source: "demo_calendar" },
          summary: status.label,
          card: { kind: "exams", status, exams, alerts: alerts.filter((a) => a.kind === "exam" || a.kind === "phase") },
        };
      }
      case "suggest_general_electives": {
        const request = typeof args.request === "string" ? args.request.slice(0, 600) : "";
        const req = parseGeRequest(request);
        const target = req.credits ?? DEFAULT_TARGET;
        const sets = suggestSets({ stream: STUDENT_STREAM, target, interests: req.interests, prefs: DEFAULT_PREFS });
        const others = GE_CATALOGUE.map((c) => ({ c, st: courseStatus(c, STUDENT_STREAM) })).filter((x) => x.st.kind !== "stream" && x.st.kind !== "fits");
        return {
          value: {
            stream: STUDENT_STREAM, mayTake: ALLOWED_STREAMS[STUDENT_STREAM], creditsNeeded: target, creditsAssumed: !req.credits, interests: req.interests,
            sets: sets.map((s) => ({ credits: s.credits, exact: s.exact, reasons: s.reasons, warnings: s.warnings, courses: s.codes.map((code) => ({ code, title: GE_BY_CODE[code].title, stream: GE_BY_CODE[code].stream, credits: GE_BY_CODE[code].credits, times: parsedOf(code).meetings.map(meetingLabel) })) })),
            cannotTake: others.map((x) => ({ code: x.c.code, title: x.c.title, why: x.st.message })),
            saved: false, registered: false,
            note: "Nothing is saved or registered. The student compares the sets in the GE planner and registers in the AC system themselves. Every course, time and seat count is invented demo data.",
          },
          summary: sets.length ? `${sets.length} GE set${sets.length === 1 ? "" : "s"} for ${target} credits; nothing saved` : `No GE set adds up to ${target} credits`,
          card: { kind: "ge-plan", stream: STUDENT_STREAM, target, interests: req.interests, sets, href: plannerHref(req.credits, req.interests) },
        };
      }
      case "prepare_event_application": {
        const request = typeof args.request === "string" ? args.request.slice(0, 600) : "";
        const parsed = parseEventRequest(request, DEMO_NOW, explicitEventName(prompt));
        if (!parsed.isEventRequest && !parsed.looksLikeEvent) {
          // The model writes this argument, so keep a short trace of what it sent when the check refuses it.
          console.warn(`prepare_event_application refused ${request.length} characters: ${JSON.stringify(request.slice(0, 200))}`);
          return { value: { error: "Code could not find a room or item and an event detail (date, time, head count or club) in that text. If the student did ask for rooms or items for a club event, call prepare_event_application again with their message copied word for word. Otherwise do not prepare an event application." }, summary: "Not a club event request" };
        }
        const made = draftFromRequest(parsed, SEEDED_APPLICATIONS, SEEDED_DECISIONS);
        const issues = checkApplication(made.draft, SEEDED_APPLICATIONS, SEEDED_DECISIONS, DEMO_NOW);
        const problems = problemsOf(issues);
        return {
          value: {
            understood: parsed.summary, stillNeeded: parsed.missing, notes: made.notes, submitted: false,
            lines: made.draft.lines.map((l) => lineWhenText(l)),
            problemsToFix: problems.map((i) => i.message), thingsToCheck: warningsOf(issues).map((i) => i.message),
            note: "Nothing is submitted or approved. The student opens the card, goes through each step and submits. Each office then answers each line, so some may be refused or changed.",
          },
          summary: `Prepared one event application with ${made.draft.lines.length} line${made.draft.lines.length === 1 ? "" : "s"}; ${problems.length} to fix; not submitted`,
          card: { kind: "event", draft: made.draft, issues, notes: made.notes, missing: parsed.missing },
        };
      }
      case "prepare_leave_slip": {
        const request = typeof args.request === "string" ? args.request.slice(0, 400) : "";
        if (!isLeaveRequest(request) && !isSickDayRequest(request)) return { value: { error: "That is not about missing class, or it is not in English. If the student did write about missing class in another language, call again once with an English translation of their words. Otherwise do not prepare a leave slip." }, summary: "Not a leave request" };
        if (isSickDayRequest(request)) {
          const plan = planDayOff(request, { classes: ctx.data.classes, assignments: ctx.data.assignments, studySessions: context.studySessions, personalEvents: context.personalEvents, bookings: context.library.bookings, submitted: context.submitted }, DEMO_NOW);
          return {
            value: {
              sickDay: { days: plan.days, datesAssumedToday: plan.datesAssumed, proofRequired: LEAVE_REASON_INFO.sick.proof, classesMissed: plan.classCount, lecturerEmails: plan.mails.map((m) => m.to.name), studySessions: plan.moves.map((f) => f.reason), libraryBookings: plan.bookings.map((b) => b.label + (b.canCancel ? "" : ` (${b.note})`)), warnings: plan.warnings },
              submitted: false, note: "One card holds the leave slip, the lecturer emails, the study-session moves and the library cancellations. The student attaches proof and approves once; one Undo puts everything back. Nothing is saved or sent yet.",
            },
            summary: dayOffSummary(plan).split(". ")[0],
            card: { kind: "day-off", plan },
          };
        }
        const made = draftLeave(request, DEMO_NOW);
        const missed = classesMissed(made.draft.start, made.draft.end).filter((m) => !m.cancelled);
        const info = LEAVE_REASON_INFO[made.draft.reason];
        return {
          value: {
            leave: { reason: info.label, days: rangeLabel(made.draft.start, made.draft.end), datesAssumedToday: made.datesAssumed, proofRequired: info.proof, classesMissed: missed.map((m) => `${m.date} ${m.session.start} ${m.session.courseId} ${m.session.kind}`), warnings: leaveWarnings(made.draft.start, made.draft.end).map((w) => w.text) },
            submitted: false, note: "The student attaches proof and presses Confirm on the card. Nothing is booked or sent.",
          },
          summary: `Prepared a leave slip for ${rangeLabel(made.draft.start, made.draft.end)}; ${missed.length} class${missed.length === 1 ? "" : "es"}; not confirmed`,
          card: { kind: "leave", draft: made.draft, datesAssumed: made.datesAssumed, reasonAssumed: made.reasonAssumed },
        };
      }
      case "search_campus_info": {
        const query = typeof args.query === "string" ? args.query.trim().slice(0, 300) : "";
        if (!query || !options.searchKnowledge) return { value: { error: "Public page search is not available. Say so; do not answer from memory." }, summary: "Public page search unavailable" };
        const found = await options.searchKnowledge(query);
        const best = found.results[0];
        return {
          value: { coverage: found.coverage, mode: found.mode, suggestedOffice: found.suggestedOffice, results: found.results.map((r) => ({ n: r.n, title: r.title, section: r.section, owner: r.owner, fetchedOn: r.fetchedOn, stale: r.stale, text: r.text })) },
          summary: `${found.mode === "hybrid" ? "Hybrid" : "Keyword"} search of public pages: ${found.coverage === "none" ? "nothing matched" : `${found.results.length} passage${found.results.length === 1 ? "" : "s"}, best ${best?.title}`}`,
          card: { kind: "sources", search: found, query },
        };
      }
      case "prepare_aska_ticket": {
        const problem = typeof args.problem === "string" ? args.problem.slice(0, 400) : "";
        const draft = draftTicket(problem, {}, context.studentName);
        if (!draft) return { value: { error: "That does not look like a hostel fault, or it is not in English. If the student did describe a fault in another language, call prepare_aska_ticket again right now with an English translation of their words, and do not use draft_email. Otherwise do not prepare a help desk ticket." }, summary: "Not a hostel fault" };
        return {
          value: { ticket: { path: draft.path, location: draft.block && draft.room ? `${draft.block}-${draft.room}` : "missing, ask the student to add it", urgent: draft.urgent, title: draft.title }, submitted: false, questions: [!draft.block || !draft.room ? "Which block and room?" : null, needsSymptom(problem) ? "What exactly happens?" : null, needsOnset(problem) ? "When did it start?" : null].filter(Boolean), note: "The student can provide these details in the review form, then review and submit. Nothing is sent." },
          summary: `Prepared a help desk ticket: ${draft.path}; not submitted`,
          card: { kind: "aska", draft },
        };
      }
      default:
        throw new Error("Unsupported Gemini tool");
    }
  }
  return Object.assign(executeDemoTool, { academicAnswer: () => academicAnswer(prompt, ctx.data, context.submitted, context.memory?.recentTurns) });
}
