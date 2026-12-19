import { COURSE_BY_ID, STUDENT, type Assignment, type ClassSession, type Notice } from "./data/academics";
import { fixCampusTypos } from "./spelling.ts";
import { withoutLeadingCourtesy } from "./courtesy.ts";
import { type Club } from "./data/life";
import { isDueTodayQuery, todayDeadlines, type TodayDeadline } from "./calendar/due-today.ts";
import { isUpcomingCampusEventsQuery, upcomingCampusEvents } from "./events/upcoming.ts";
import { findClubs, getMyClubs, isMyClubsQuery, type MyClubsResult } from "./clubs";
import { analyzeReportedAbsence, isLecturerAbsenceQuery } from "./lecturer-absence";
import { PLACE_BY_ID, ROOM_BY_CODE, searchCampus, type Place, type Room } from "./data/campus";
import { walkingEndpoints, isDirectionsRequest, resolveWalkStop } from "./navigation/route";
import { CONSTRUCTION_ZONES } from "./data/construction.ts";
import { DEMO_NOW, dateShort, dayLong, dayShort, dueLabel, relative, timeOf, atDay } from "./time";
import { WIDGET_META, type WidgetPref } from "./state";
import { academicAnswer } from "./academic-answer.ts";
import { courseLocation, timetableCard, openWeek, rankDeadlines, feeCard } from "./campus-cards.ts";
import { TODAY_IDX, upcomingClasses, classesOn } from "./schedule";
import { emailQuestions } from "./communication";
import { socialReactionFor, type MessageReaction, type ReplyReference } from "./chat-history/interactions";
import type { GuidedCommunication } from "./guided-communication";
import type { ModelGuidedRequest } from "./model-guided-questions";
import { composeEmail, extractNeed, routeDepartment, type Draft } from "./email";
import { classBlocksFrom, demoStudyProposal, tasksFrom } from "./planning-demo";
import { asMalaysiaIso, validateStudySessions, type StudyProposal, type StudySession } from "./planning";
import type { Goal, Preferences } from "./goals/types";
import { DEFAULT_PREFERENCES } from "./goals/types";
import { goalFromReading, parseGoalRequest, type GoalReading } from "./goals/request";
import { planGoal } from "./goals/plan";
import { describeGoalPlan } from "./goals/summary";
import { parsePreferenceRequest, type PreferenceReading } from "./goals/preferences-request";
import { assessCommitment, parseCommitmentQuestion, type CommitmentRequest } from "./advice/commitment";
import type { HubSection } from "../components/hub/sections";
import { assessEntry } from "./plans/assess";
import type { FitSources } from "./eventfit/check";
import type { UpdatesProposal } from "./updates/types";
import { LEAVE_REASON_INFO, classesMissed, draftLeave, isLeaveRequest, rangeLabel, type LeaveDraft } from "./leave";
import { dayOffSummary, isSickDayRequest, planDayOff, type DayOffPlan } from "./day-off";
import { DORM_KIND_LABEL, detectDormIssue, draftTicket, type AskaDraft } from "./aska";
import { fetchLibraryDay } from "./library/client";
import { PARTY_ERROR } from "./library/party-size.ts";
import { findRooms, parseRoomRequest, type RoomOption } from "./library/search";
import { detectBookingDate, detectBookingFilter, getMyLibraryBookings, isMyBookingsQuery, type MyLibraryBookingsResult } from "./library/bookings";
import { SLOTS, ymd, type CancelledLibraryBooking, type LibraryBooking } from "./library/policy";
import { draftFromRequest, EVENT_EXAMPLE, isEventStatusQuestion, parseEventRequest } from "./events/request";
import { checkApplication, problemsOf, warningsOf } from "./events/checks";
import { eventStatusOf, pendingCount } from "./events/decisions";
import { SEEDED_APPLICATIONS } from "./events/seed";
import type { Decisions, EventApplication, EventDraft, Issue, LineStatus } from "./events/types";
import { fetchLedger } from "./finance/client";
import { findDocuments, parseDocumentRequest, type DocumentMatch } from "./finance/search";
import type { LedgerEntry } from "./finance/ledger";
import type { CampusToolContext } from "./agent-tools/campus";
import { detectConflictsTool, getRecentChanges, noticeItems, conflictsFor, readNotice } from "./agent-tools/campus";
import { expectedFacts } from "./agent-tools/expected";
import { validateFacts } from "./agent-tools/facts";
import { planFixes } from "./agent-tools/review";
import { baseCampusData, markedHereOnly } from "./sync/view";
import { privateLookup } from "./knowledge/scope.ts";
import { isSyncReviewPrompt } from "./sync/review";
import type { ExtractedFact } from "./world/types";
import { CORE_CREDITS, DEFAULT_TARGET, GE_BY_CODE, GE_CATALOGUE, STUDENT_STREAM } from "./electives/catalogue";
import { coreClashes, courseStatus, suggestSets, type SetSuggestion } from "./electives/plan";
import { parseGeRequest, plannerHref } from "./electives/request";
import { ALLOWED_STREAMS, DEFAULT_PREFS, type Interest, type Stream } from "./electives/types";
import { EXAMS, examName, semesterStatus, type Exam, type SemesterStatus } from "./calendar/semester";
import { timeAlerts, type TimeAlert } from "./calendar/alerts";
import { checkEventFit } from "./eventfit/check";
import { dateLabel } from "./events/checks";
import { parsePlanRequest, type PlanReading } from "./plans/parse";
import { findUrl, isEventFitQuestion, readEventLink, readEventText, type EventReading } from "./eventfit/read";
import type { PersonalEvent } from "./updates/types";
import { smartGap, recoverDay, isGapRequest, isRecoveryRequest, type GapOverrides, type GapResult, type RecoveryResult } from "./intelligence";
import { isWhatIfRequest, parseWhatIfRequest, simulateScenario, type SimulationParams, type SimulationResult } from "./simulation";
import type { AgentSessionMemory, MemoryGapOption } from "./agent-memory";
import type { SearchResponse } from "./knowledge/search";
import { isCampusInfoQuestion, offlineAnswer } from "./knowledge/offline";

/* ───────────────────────────────────────────────────────────
   Agent runtime (front-end mock).
   Everything goes through runAgent(): prompt in, event stream out.
   Swap this one function for a server route that streams events
   from a real LLM tool-calling loop : the UI will not change.
   The tools below only read invented demo data.
   ─────────────────────────────────────────────────────────── */

export type AgentCard =
  | { kind: "smart-gap"; result: GapResult }
  | { kind: "what-if"; result: SimulationResult }
  | { kind: "day-recovery"; result: RecoveryResult }
  | { kind: "study-plan"; proposal: StudyProposal }
  | { kind: "updates"; proposal: UpdatesProposal }
  | { kind: "aska"; draft: AskaDraft }
  | { kind: "leave"; draft: LeaveDraft; datesAssumed: boolean; reasonAssumed: boolean }
  | { kind: "day-off"; plan: DayOffPlan }
  | { kind: "event"; draft: EventDraft; issues: Issue[]; notes: string[]; missing: string[] }
  | { kind: "event-status"; items: { id: string; name: string; date: string; status: LineStatus; answered: number; total: number }[] }
  | { kind: "rooms"; summary: string; options: RoomOption[]; alternatives: boolean }
  | { kind: "bookings"; result: MyLibraryBookingsResult }
  | { kind: "my-clubs"; result: MyClubsResult }
  | { kind: "documents"; summary: string; items: DocumentMatch[]; exact: boolean; entries: LedgerEntry[] }
  | { kind: "due-today"; date: string; items: TodayDeadline[]; zh: boolean }
  | { kind: "deadlines"; items: Assignment[] }
  | { kind: "class"; session: ClassSession; notice?: Notice; makeup?: ClassSession; next?: ClassSession }
  | { kind: "schedule"; label: string; items: ClassSession[] }
  | { kind: "destination"; place: Place; room?: Room; walk: boolean }
  | { kind: "room"; room: Room; place: Place; navigate?: boolean; from?: string }
  | { kind: "email"; draft: Draft; need: string; clarified?: boolean; structured?: boolean }
  | { kind: "guided-questions"; request: GuidedCommunication }
  | { kind: "model-questions"; request: ModelGuidedRequest }
  | { kind: "layout"; summary: string[]; before: WidgetPref[]; after: WidgetPref[] }
  | { kind: "clubs"; items: Club[] }
  | { kind: "fees"; due: number; label: string; dueIso: string; paid: number; total: number }
  | { kind: "ge-plan"; stream: Stream; target: number; interests: Interest[]; sets: SetSuggestion[]; href: string }
  | { kind: "upcoming-events"; eventIds: string[] }
  /** The fields are a proposal the student can edit; the card runs the check itself, so editing re-checks. */
  | { kind: "event-fit"; reading: EventReading; picture?: { name: string; read: boolean } }
  /** What the student said, read into fields they can edit. The card saves only when they press Add. */
  | { kind: "plan-entry"; reading: PlanReading }
  | { kind: "exams"; status: SemesterStatus; exams: Exam[]; alerts: TimeAlert[] }
  | { kind: "goal-plan"; reading: GoalReading }
  | { kind: "advice"; request: CommitmentRequest }
  | { kind: "preference"; reading: PreferenceReading }
  /** A campus tool opened inside the chat from Campus tools; it shows the live workspace. */
  | { kind: "tool"; section: HubSection; taskId?: string }
  | { kind: "suggest"; prompts: string[] }
  /** Passages from public XMUM pages, built by code; the answer cites them as [n]. */
  | { kind: "sources"; search: SearchResponse; query: string };

export type AgentEvent =
  | { type: "reset" }
  | { type: "plan"; steps: string[] }
  | { type: "step"; index: number }
  | { type: "tool"; id: string; tool: string; input: string; status: "running" | "done"; output?: string; elapsedMs?: number }
  | { type: "text"; text: string }
  | { type: "card"; card: AgentCard }
  | { type: "social-reaction"; emoji: MessageReaction }
  | { type: "message-segments"; segments: string[] }
  | { type: "directed-reply"; reference: ReplyReference }
  | { type: "done" };

export type AgentContext = {
  /** The chat allows a reaction-only answer to this turn (a plain thanks, a celebration, a goodbye). */
  allowSocialReaction?: boolean;
  widgets: WidgetPref[];
  joined?: string[];
  submitted: string[];
  studySessions: StudySession[];
  /** The student's own goals and routine. Saved in this browser. */
  goals?: Goal[];
  preferences?: Preferences;
  /** What the connected campus systems last said. Absent before anything is connected. */
  campus?: CampusToolContext;
  /** The library: scenario events that change who has booked what, and the rooms this student has booked or cancelled. */
  library?: { events: string[]; bookings: LibraryBooking[]; cancelledBookings?: CancelledLibraryBooking[] };
  /** The club event applications the student has submitted, and what the ECA desk has said. */
  events?: { applications: EventApplication[]; decisions: Decisions };
  /** The timetable and notices as Compass shows them, with lecturers' replacement classes applied. Used before any system is connected. */
  timetable?: { classes: ClassSession[]; notices: Notice[] };
  /** Plans the student saved in Compass, for the event check. */
  personalEvents?: PersonalEvent[];
  /** Assignments as Compass shows them, for the event check. */
  assignments?: Assignment[];
  /** A picture the student attached. Demo mode cannot read it; only its name is here. */
  attachment?: { kind: "image"; name: string };
  /** Structured session memory for multi-turn follow-ups. */
  memory?: AgentSessionMemory;
  memoryScope?: { conversationId: string; temporary: boolean };
  intentOverride?: "gap" | "what-if" | "clarify" | "gap-option" | "lecturer-absence";
  gapOverrides?: GapOverrides;
  simulationParams?: SimulationParams;
  clarification?: { question: string; options: string[] };
  selectedGapOption?: { option: MemoryGapOption; meta: NonNullable<AgentSessionMemory["entities"]["gapMeta"]> };
  contextNotes?: string[];
};

export const SUGGESTIONS = [
  "I have 45 minutes free, can I eat at D6?",
  "Help me recover my day and resolve schedule conflicts",
  "Help me plan my week around my deadlines",
  "What's due this week?",
  "Is my 2pm class still on?",
  "Where is A3-G01?",
  "Draft an email to Finance about my fee instalment",
  "When is my next class?",
  "I like robotics and photography. Which clubs fit?",
  "The air-con in my room is leaking water",
  "Book a study room for 2 tomorrow at 3pm",
  "I have a dentist appointment this Friday at 3pm",
  "Remind me to print my lab report tomorrow",
  EVENT_EXAMPLE,
  "Find my tuition invoice and download it",
  "Which electives fit my timetable? I need 4 credits and like languages",
  "Can I go to this? https://events.compass.demo/hack-day",
  "When is my next exam? Is it revision week yet?",
  "What if I attend the club event tonight?",
  "What if I spend one hour at D6?",
];

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); }, { once: true });
  });

let toolSeq = 0;
async function* tool<T>(name: string, input: string, work: () => { output: string; value: T }, signal?: AbortSignal): AsyncGenerator<AgentEvent, T> {
  const id = `t${++toolSeq}`;
  yield { type: "tool", id, tool: name, input, status: "running" };
  await sleep(420 + Math.random() * 260, signal);
  const startedAt = performance.now();
  const r = work();
  yield { type: "tool", id, tool: name, input, status: "done", output: r.output, elapsedMs: Math.round(performance.now() - startedAt) };
  return r.value;
}

/** Like `tool`, for work that has to wait for an answer, such as asking the library's booking system. */
async function* toolAsync<T>(name: string, input: string, work: () => Promise<{ output: string; value: T }>): AsyncGenerator<AgentEvent, T> {
  const id = `t${++toolSeq}`;
  yield { type: "tool", id, tool: name, input, status: "running" };
  const startedAt = performance.now();
  const r = await work();
  yield { type: "tool", id, tool: name, input, status: "done", output: r.output, elapsedMs: Math.round(performance.now() - startedAt) };
  return r.value;
}

async function* say(text: string, signal?: AbortSignal): AsyncGenerator<AgentEvent> {
  // stream word-by-word so the answer arrives continuously
  const words = text.split(/(\s+)/);
  let acc = "";
  for (const w of words) {
    acc += w;
    if (/\S/.test(w)) {
      yield { type: "text", text: acc };
      await sleep(16, signal);
    }
  }
  yield { type: "text", text: acc };
}

const money = (n: number) => `RM ${n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const has = (t: string, re: RegExp) => re.test(t);

type Intent = "leave" | "goal" | "advice" | "preference" | "clarify" | "gap-option" | "lecturer-absence" | "what-if" | "gap" | "recovery" | "review" | "construction" | "eventfit" | "plan" | "exams" | "event" | "eventstatus" | "upcoming-events" | "my-bookings" | "booking" | "invoice" | "dorm" | "study" | "ge" | "next" | "layout" | "email" | "room" | "class" | "due-today" | "deadlines" | "fees" | "my-clubs" | "clubs" | "schedule" | "campus-info" | "help";

function detectIntent(raw: string, ctx?: AgentContext): Intent {
  if (ctx?.intentOverride) return ctx.intentOverride;
  const t = raw.toLowerCase();
  if (isSyncReviewPrompt(raw)) return "review";
  if (has(t, /\b(road ?block|road closure|construction|detour)\b/)) return "construction";
  if (isRecoveryRequest(raw)) return "recovery";
  if (!ctx?.attachment && isLecturerAbsenceQuery(raw)) return "lecturer-absence";
  // being away from class goes to the leave page, not to an email, unless the student asks for an email
  if (!/\b(e-?mail|mail)\b/.test(t) && (isLeaveRequest(raw) || isSickDayRequest(raw))) return "leave";
  if (isGapRequest(raw)) return "gap";
  // a routine to keep free ("remember that I play badminton on Tuesday 5 to 7pm"), before anything that reads times
  if (parsePreferenceRequest(raw).isRequest) return "preference";
  // "should I join the committee": a question about taking something on, not about going to one event
  if (parseCommitmentQuestion(raw).isQuestion) return "advice";
  if (!ctx?.attachment && isWhatIfRequest(raw)) return "what-if";
  // going to an event someone else runs, before organising one: a poster reads a lot like an organiser's request
  if (ctx?.attachment || isEventFitQuestion(raw)) return "eventfit";
  if (isDueTodayQuery(raw)) return "due-today";
  if (isUpcomingCampusEventsQuery(raw)) return "upcoming-events";
  // club events first: "book rooms and chairs for our event" is not a library study room
  if (parseEventRequest(raw).isEventRequest) return "event";
  if (isEventStatusQuestion(raw)) return "eventstatus";
  if (isMyClubsQuery(raw)) return "my-clubs";
  // "how much is tuition for software engineering", "how do I apply for a hostel room": about the university, so
  // public-page search, before the fee, booking, dorm and room routes read the student's own records.
  if (!detectDormIssue(raw) && isCampusInfoQuestion(raw)) return "campus-info";
  const bookingCtx =
    ctx?.memory?.entities.lastCardKind === "bookings" ||
    ctx?.memory?.entities.lastCardKind === "rooms" ||
    ctx?.memory?.activeIntent === "my-bookings" ||
    ctx?.memory?.activeIntent === "booking";
  if (isMyBookingsQuery(raw, { hasBookingContext: bookingCtx })) return "my-bookings";
  if (parseRoomRequest(raw).isRoomRequest) return "booking";
  if (parseDocumentRequest(raw).isRequest) return "invoice";
  // A hostel fault goes to the AskA help desk, not to an email, unless the student asks for an email.
  if (!/\b(e-?mail|mail)\b/.test(t) && detectDormIssue(raw)) return "dorm";
  // before layout and room: "add 4 credits of electives" and "find me electives" are elective questions
  if (parseGeRequest(raw).isGeRequest) return "ge";
  // "finish my part by Thursday, when should I work on it": a goal to schedule, not a to-do and not the weekly plan
  if (parseGoalRequest(raw, DEMO_NOW, ctx?.assignments ?? []).isGoal) return "goal";
  if (/\b(plan (my|the|this|next|our)?\s*week|weekly plan|study plan|study schedule|schedule (my|some|a)?\s*study|when can i (study|work on)|help me plan|plan (my|some) (study|assignment)|prioriti[sz]e my week|top priorities this week|priorities this week)\b/.test(t)) return "study";
  // "I have a dentist appointment on Friday at 3pm", "remind me to buy a calculator tomorrow": a statement, never a question
  if (parsePlanRequest(raw).isRequest) return "plan";
  // A read-only query should never become a dashboard mutation merely because
  // its topic matches a widget alias. Keep explicit customisation and legacy
  // commands such as "show only deadlines and fees" available.
  const aliasHit = Object.values(WIDGET_META).some((m) => m.aliases.some((a) => new RegExp(`\\b${a}\\b`).test(t)));
  const layoutTarget = has(t, /\b(widget|widgets|dashboard|home ?screen|layout)\b/);
  const layoutVerb = has(t, /\b(personali[sz]e|customi[sz]e|hide|remove|move|reorder|pin)\b/);
  const exclusiveWidgets = has(t, /^\s*show\s+only\b/) && !has(t, /\b(today|tomorrow|next week|this week)\b/);
  const explicitPlacement = has(t, /\b(add|show|put|include|bring)\b/) && has(t, /\b(on|to|in) (my |the )?(home|dashboard|home ?screen)\b|\b(at the top|above everything)\b/);
  const isMail = has(t, /\b(email|e-mail|mail|draft)\b/);
  if (!isMail && (layoutTarget || (aliasHit && (layoutVerb || exclusiveWidgets || explicitPlacement)))) return "layout";
  if (has(t, /\b(draft|write|compose)\b.*\b(email|e-mail|mail|message|letter)\b|\b(email|e-mail)\b/)) return "email";
  if (has(t, /\b(exams?|finals?|mid-?terms?|revision week|study week|exam weeks?|exam timetable)\b/)) return "exams";
  if (courseLocation(raw) || /课表/.test(raw)) return "schedule";
  if (walkingEndpoints(raw) || has(t, /\b(where|locate|find|directions?|how (do|can|to) (i )?get|(navigate|guide me|take me|way|route|path|walk)\s+to|walk\s+from)\b/) || has(t, /\b[a-d]\d?-?(g\d{2}|l\d|\d{3}|lib|hall)\b/i)) return "room";
  if (has(t, /\b(next|upcoming)\b.*\b(class|lecture|lesson|tutorial|lab)\b|\bwhat('?s| is) (on|next)\b(?!.*tomorrow)/)) return "next";
  if (has(t, /\b(cancel|cancelled|canceled|still on|still happening|replacement|re-?schedul|moved|changed|make-?up|is my .* class)\b/)) return "class";
  if (has(t, /\b(fee|fees|tuition|owe|instalment|installment|payment|pay|balance|finance)\b/)) return "fees";
  if (has(t, /\b(due|deadline|deadlines|assignment|assignments|homework|submit|moodle|quiz)\b/)) return "deadlines";
  if (has(t, /\b(club|clubs|society|societies|join|activity|activities|eca)\b/)) return "clubs";
  if (has(t, /\b(today|tomorrow|schedule|timetable|classes|lecture)\b/)) return "schedule";
  return "help";
}

function parseHour(t: string): number | null {
  const m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i) ?? t.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!m) return null;
  let h = parseInt(m[1], 10);
  const ap = (m[3] ?? "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return h;
}

const todayIdx = TODAY_IDX;


/* ───────────────── the runner ───────────────── */
export async function* runAgent(prompt: string, ctx: AgentContext, signal?: AbortSignal): AsyncGenerator<AgentEvent> {
  // "Thanks, when does the library open?" is a question, not small talk: route it without the greeting
  prompt = withoutLeadingCourtesy(prompt);
  // a plain thanks or a celebration needs no paragraph: answer with one reaction, like a person would
  const social = ctx.allowSocialReaction && !ctx.attachment ? socialReactionFor(prompt) : undefined;
  if (social) {
    yield { type: "social-reaction", emoji: social };
    yield { type: "done" };
    return;
  }
  // a misspelt campus word should not end in "not sure how to help": if nothing matched, read it again corrected
  if (detectIntent(prompt, ctx) === "help") {
    const corrected = fixCampusTypos(prompt);
    if (detectIntent(corrected, ctx) !== "help") prompt = corrected;
  }
  const intent = detectIntent(prompt, ctx);
  const t = prompt.toLowerCase();
  // Read connected systems when there are any, otherwise the built-in example data.
  const campusData = ctx.campus?.data ?? (ctx.timetable ? { ...baseCampusData(), ...ctx.timetable } : baseCampusData());
  const { classes: CLASSES, assignments: ASSIGNMENTS, notices: NOTICES, fees: FINANCE } = campusData;
  const prefs = ctx.preferences ?? DEFAULT_PREFERENCES;
  const fitSources: FitSources = { thisWeek: CLASSES, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents ?? ctx.campus?.plan.personalEvents ?? [], bookings: ctx.library?.bookings ?? [], assignments: ASSIGNMENTS };

  try {
    const facts = academicAnswer(prompt, campusData, ctx.submitted, ctx.memory?.recentTurns);
    if (facts) {
      yield* say(facts.text, signal);
      if (facts.card) yield { type: "card", card: facts.card };
      yield { type: "done" };
      return;
    }
    switch (intent) {
      case "clarify": {
        const question = ctx.clarification?.question ?? "Which assignment or option did you mean?";
        const options = ctx.clarification?.options ?? SUGGESTIONS.slice(0, 3);
        yield { type: "plan", steps: ["Check session context for ambiguity"] };
        yield { type: "step", index: 0 };
        yield* say(question, signal);
        if (options.length) yield { type: "card", card: { kind: "suggest", prompts: options } };
        break;
      }
      case "gap-option": {
        const picked = ctx.selectedGapOption;
        yield { type: "plan", steps: ["Recall previous gap check", "Show option breakdown"] };
        yield { type: "step", index: 0 };
        if (!picked) {
          yield* say("I could not find that option from an earlier check. Ask about your next free break again and I will recalculate.", signal);
          break;
        }
        const { option, meta } = picked;
        yield* tool("read_session_context", `Option ${option.index + 1}`, () => ({
          value: option,
          output: `${option.title}: ${option.total} min total (${option.fits ? "Estimated fit" : "Too tight"})`,
        }), signal);
        yield { type: "step", index: 1 };
        yield* say([
          `**Option ${option.index + 1}: ${option.title}** (${option.fits ? "Estimated fit" : "Too tight for your budget"})`,
          `- Walk there from ${meta.origin ?? "your previous spot"}: approx. ${option.outbound} min`,
          `- Activity time: ${option.activity} min`,
          `- Walk onward to ${meta.nextRoom ?? "your next class"}: approx. ${option.onward} min`,
          `- Buffer: ${option.buffer} min`,
          `- Total: **${option.total} min** out of **${meta.minutes} min** available`,
          option.note,
        ].join("\n"), signal);
        break;
      }
      case "lecturer-absence": {
        const sources = { classes: CLASSES, assignments: ASSIGNMENTS, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents ?? ctx.campus?.plan.personalEvents ?? [], bookings: ctx.library?.bookings ?? [], submitted: ctx.submitted, now: DEMO_NOW };
        yield { type: "plan", steps: ["Check existing official demo notices", "Identify affected classes for that course or lecturer", "Prepare a hypothetical schedule simulation"] };
        yield { type: "step", index: 0 };
        yield* tool("notices.check_official", "official demo notices", () => ({
          value: NOTICES,
          output: `${NOTICES.length} official demo notice${NOTICES.length === 1 ? "" : "s"} on record`,
        }), signal);
        yield { type: "step", index: 1 };
        const analysis = yield* tool("timetable.analyze_reported_absence", prompt.slice(0, 60), () => {
          const res = analyzeReportedAbsence({
            text: prompt,
            courseHint: ctx.memory?.confirmed.courseCode,
            classes: CLASSES,
            notices: NOTICES,
            now: DEMO_NOW,
          });
          return {
            value: res,
            output: res.status === "needs-clarification"
              ? "Course or lecturer not specified yet"
              : `${res.course.code}: ${res.affectedUpcoming.length} upcoming session${res.affectedUpcoming.length === 1 ? "" : "s"} identified`,
          };
        }, signal);
        yield { type: "step", index: 2 };
        if (analysis.status === "needs-clarification") {
          yield* say([
            `I checked your existing official demo notices (${analysis.officialNoticesSummary}), and there is no official notice about another lecturer being absent all week.`,
            "Your message is treated as **newly reported information**, so **nothing in your official timetable or saved plans was cancelled or changed**.",
            analysis.question,
          ].join("\n\n"), signal);
          yield { type: "card", card: { kind: "suggest", prompts: analysis.options.map((opt) => `My lecturer for ${opt} will be absent this week`) } };
          break;
        }
        const simResult = yield* tool("simulate_what_if", `${analysis.course.code} isolated simulation`, () => {
          const value = simulateScenario(analysis.simulationParams, sources);
          return {
            value,
            output: `${value.alternatives.length} optional study adjustment${value.alternatives.length === 1 ? "" : "s"}`,
          };
        }, signal);
        const recovery = recoverDay(sources);
        const upcomingList = analysis.affectedUpcoming.length
          ? analysis.affectedUpcoming.map((c) => `${c.dayLabel} ${c.dateLabel} ${c.start} to ${c.end} (${c.kind}, ${c.room})`).join(", ")
          : "no remaining active classes later this week";
        const officialCancelledNote = analysis.alreadyOfficiallyCancelled.length
          ? ` Separate from your report, official notices already list ${analysis.alreadyOfficiallyCancelled.map((c) => `${c.courseCode} ${c.dayLabel} ${c.start} ${c.kind}`).join(", ")} as cancelled.`
          : ` Official demo notices on file: ${analysis.officialNoticesSummary}.`;
        const recoveryNote = recovery.conflicts.length
          ? ` Today's schedule also has ${recovery.conflicts.length} existing conflict${recovery.conflicts.length === 1 ? "" : "s"}, so Day Recovery options are included below.`
          : "";
        yield* say([
          `**User-reported absence (${analysis.course.code}, ${analysis.course.lecturer.replace(/\s*\(demo\)/i, "")}):** Based on your report, the remaining scheduled sessions this week are ${upcomingList}.${officialCancelledNote}`,
          `I have **not** cancelled official timetable entries or altered your saved plans. Review the hypothetical simulation below to inspect the freed study window and optional conflict-free study adjustments.${recoveryNote}`,
        ].join("\n\n"), signal);
        yield { type: "card", card: { kind: "what-if", result: simResult } };
        if (recovery.conflicts.length > 0) {
          yield { type: "card", card: { kind: "day-recovery", result: recovery } };
        }
        break;
      }
      case "what-if": {
        const sources = { classes: CLASSES, assignments: ASSIGNMENTS, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents ?? ctx.campus?.plan.personalEvents ?? [], bookings: ctx.library?.bookings ?? [], submitted: ctx.submitted, now: DEMO_NOW };
        yield { type: "plan", steps: ["Clone current schedule into an isolated simulation", "Check conflicts, study windows and deadlines"] };
        yield { type: "step", index: 0 };
        yield* tool("read_student_context", "Isolated copy of fictional timetable, deadlines and browser plans", () => ({ value: null, output: `${sources.classes.length} class slot${sources.classes.length === 1 ? "" : "s"}, ${sources.studySessions.length} study session${sources.studySessions.length === 1 ? "" : "s"}, ${sources.bookings.length} library booking${sources.bookings.length === 1 ? "" : "s"}` }), signal);
        yield { type: "step", index: 1 };
        const result = yield* tool("simulate_what_if", "Isolated what-if evaluation", () => {
          const simParams = ctx.simulationParams ?? parseWhatIfRequest(prompt, sources);
          const value = simulateScenario(simParams, sources);
          return { value, output: `${value.simulated.availableStudyMinutesToday} min study time left; ${value.conflicts.length} conflict${value.conflicts.length === 1 ? "" : "s"}; ${value.alternatives.length} alternative${value.alternatives.length === 1 ? "" : "s"}` };
        }, signal);
        const contextPrefix = ctx.contextNotes?.length ? `${ctx.contextNotes.join(" ")} ` : "";
        yield* say(`${contextPrefix}Here is the isolated what-if comparison for **${result.params.title}**. Adjust the toggle or duration below to compare changes without modifying your saved schedule.`, signal);
        yield { type: "card", card: { kind: "what-if", result } };
        break;
      }
      case "gap":
      case "recovery": {
        const sources = { classes: CLASSES, assignments: ASSIGNMENTS, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents ?? ctx.campus?.plan.personalEvents ?? [], bookings: ctx.library?.bookings ?? [], submitted: ctx.submitted, now: DEMO_NOW };
        yield { type: "plan", steps: ["Read demo commitments and saved plans", intent === "gap" ? "Check available time and estimated travel" : "Find clashes and safe study-session moves"] };
        yield { type: "step", index: 0 };
        yield* tool("read_student_context", "Fictional timetable, assignments and browser plans", () => ({ value: null, output: `${sources.classes.length} class slots, ${sources.studySessions.length} study sessions, ${sources.bookings.length} library bookings` }), signal);
        yield { type: "step", index: 1 };
        if (intent === "gap") {
          const result = yield* tool("evaluate_smart_gap", "Demo clock and approximate campus geometry", () => { const value = smartGap(prompt, sources, ctx.gapOverrides); return { value, output: `${value.minutes} free minutes; ${value.options.filter(o => o.fits).length} estimated options fit` }; }, signal);
          const contextPrefix = ctx.contextNotes?.length ? `${ctx.contextNotes.join(" ")} ` : "";
          yield* say(`${contextPrefix}Here is what fits your available time, based on your schedule and approximate walking estimates. Nothing has been saved.`, signal);
          yield { type: "card", card: { kind: "smart-gap", result } };
        } else {
          const result = yield* tool("propose_day_recovery", "Fictional commitments, deadlines and saved plans", () => { const value = recoverDay(sources); return { value, output: `${value.conflicts.length} affected commitments; ${value.proposal.fixes.length} proposed moves, not saved` }; }, signal);
          yield* say(result.conflicts.length ? "I checked today's commitments. Review any suggested moves and the conflicts that still need your attention. Nothing has been saved." : "I found no class or exam clashes requiring changes to today's saved plan.", signal);
          yield { type: "card", card: { kind: "day-recovery", result } };
        }
        break;
      }
      case "review": {
        const c = ctx.campus;
        if (!c || c.changes.length === 0) {
          yield { type: "plan", steps: ["Check the latest sync"] };
          yield { type: "step", index: 0 };
          yield* tool("get_recent_changes", "latest sync", () => ({ output: "No new updates", value: [] }), signal);
          yield* say(c?.failed.length
            ? `Nothing new to review, but ${c.failed.map((f) => f.message.replace(/\.$/, "")).join(" and ")}. What I show for that system is from an earlier read. Try syncing again from the **Connections** page in a moment.`
            : c ? "You are up to date. There is nothing new to review since your last check." : "No campus system is connected yet, so there is nothing to review. Open **Connections** to enable fictional demo records. Official access is unavailable.", signal);
          break;
        }
        yield { type: "plan", steps: ["Read the latest changes", "Read and check any new emails", "Look for clashes in your plan", "Propose fixes for you to approve"] };
        yield { type: "step", index: 0 };
        const recent = yield* tool("get_recent_changes", "latest sync", () => { const r = getRecentChanges(c); return { output: r.summary, value: r.value as { changes: { summary: string }[] } }; }, signal);
        yield { type: "step", index: 1 };
        const facts = new Map<string, ExtractedFact[]>();
        for (const change of c.changes.filter((x) => x.itemKind === "notice" && x.system === "mail")) {
          const notice = noticeItems(c).find((n) => n.id === change.itemId);
          if (!notice) continue;
          yield* tool("read_notice", notice.id.replace("mail:notice:", ""), () => { const r = readNotice(c, notice.id); return { output: r.summary, value: r.value }; }, signal);
          const found = yield* tool("extract_notice", notice.id.replace("mail:notice:", ""), () => {
            const expected = expectedFacts(notice);
            if (!expected) return { output: "Cannot read this email offline", value: [] as ExtractedFact[] };
            const checked = validateFacts(expected, notice.text, c.data);
            const acts = checked.filter((f) => f.type !== "no_action");
            return { output: acts.length ? `${acts.length} fact${acts.length === 1 ? "" : "s"}, ${checked.map((f) => f.confidence).join("/")} confidence` : "No action needed", value: checked };
          }, signal);
          facts.set(notice.id, found);
        }
        yield { type: "step", index: 2 };
        const flat = [...facts].flatMap(([noticeId, list]) => list.map((fact) => ({ noticeId, fact })));
        const conflicts = yield* tool("detect_conflicts", "timetable, deadlines, study sessions, reminders", () => { const r = detectConflictsTool(c, flat); return { output: r.summary, value: conflictsFor(c, flat) }; }, signal);
        yield { type: "step", index: 3 };
        const proposal = yield* tool("propose_updates", "checked against your plan", () => { const p = planFixes({ ctx: c, facts, conflicts }); return { output: `${p.fixes.length} proposed, not saved`, value: p }; }, signal);
        const act = proposal.fixes.filter((f) => ["move_study_session", "remove_study_session", "add_reminder", "add_calendar_event"].includes(f.type)).length;
        const asks = proposal.fixes.filter((f) => f.type === "ask_question").length;
        const marks = proposal.fixes.filter((f) => f.type === "acknowledge").length;
        const lines = recent.changes.slice(0, 6).map((x) => `- ${x.summary}`).join("\n");
        const clash = conflicts.filter((x) => x.kind !== "fee-no-plan").slice(0, 3).map((x) => `- ${x.message}`).join("\n");
        yield* say([
          `You have **${c.changes.length} new update${c.changes.length === 1 ? "" : "s"}**. Here is what changed:`,
          lines,
          recent.changes.length > 6 ? `- and ${recent.changes.length - 6} more` : "",
          clash ? `**Worth a look:**\n${clash}` : "",
          ...proposal.fixes.flatMap(f => f.type === "ask_question" ? [f.question] : []),
          proposal.notes.length ? proposal.notes.map((n) => `**Note:** ${n}`).join("\n") : "",
          `I suggest ${act} change${act === 1 ? "" : "s"} to your plan${marks ? `, mark ${marks} as reviewed` : ""}${asks ? ` and I have ${asks} question${asks === 1 ? "" : "s"} for you` : ""}. **Nothing is saved until you approve.**`,
        ].filter(Boolean).join("\n\n"), signal);
        yield { type: "card", card: { kind: "updates", proposal } };
        break;
      }
      case "construction": {
        const zone = CONSTRUCTION_ZONES[0];
        yield { type: "plan", steps: ["Check synced Outlook notices for road closures", "Check marked construction zones on the campus map"] };
        yield { type: "step", index: 0 };
        const mailNotice = yield* tool("read_notice", "road-block", () => {
          const hit = ctx.campus?.items.find((x) => x.kind === "notice" && x.id === "mail:notice:mail-road-block");
          return { output: hit && hit.kind === "notice" ? hit.subject : "No new road-block email synced", value: hit && hit.kind === "notice" ? hit : null };
        }, signal);
        yield { type: "step", index: 1 };
        yield* tool("map.construction_zones", zone.id, () => ({ output: zone.title, value: zone }), signal);
        const canteen = PLACE_BY_ID.CANTEEN;
        const lines = [
          mailNotice
            ? `**Outlook road-block notice (${mailNotice.sender}):** ${mailNotice.subject}.`
            : `**Active construction on the campus map:** ${zone.title}.`,
          zone.summary,
          `**Detour:** ${zone.detour}`,
          mailNotice ? "Open the campus map below to see the blocked northeast parking area in 2D or 3D." : "No new Outlook road-block email has synced yet, though the zone is marked on both the 2D and 3D campus maps.",
        ];
        yield* say(lines.join("\n\n"), signal);
        yield { type: "card", card: { kind: "room", room: { code: "CANTEEN", place: canteen.id, floor: "Outdoor", name: zone.title, type: "Hall" }, place: canteen } };
        break;
      }
      case "event": {
        const req = parseEventRequest(prompt);
        const mine = ctx.events?.applications ?? [];
        const decisions = ctx.events?.decisions ?? {};
        yield { type: "plan", steps: ["Read what the event needs", "Check which rooms are free", "Check the rules and each office's limits", "Prepare one application for you to review"] };
        yield { type: "step", index: 0 };
        yield* tool("events.read_request", `"${prompt.slice(0, 48)}"`, () => ({ output: req.summary || "Not much detail yet", value: req }), signal);
        yield { type: "step", index: 1 };
        const made = yield* tool("events.find_free_rooms", req.date || "date missing", () => {
          const r = draftFromRequest(req, [...SEEDED_APPLICATIONS, ...mine], decisions);
          const rooms = r.draft.lines.filter((l) => l.kind === "venue").length;
          return { output: req.date ? `${rooms} room${rooms === 1 ? "" : "s"} chosen from the free ones` : "No date yet, so no room chosen", value: r };
        }, signal);
        yield { type: "step", index: 2 };
        const issues = yield* tool("events.check_rules", "capacity, clashes, item limits, dates", () => {
          const found = checkApplication(made.draft, [...SEEDED_APPLICATIONS, ...mine], decisions);
          return { output: `${problemsOf(found).length} to fix, ${warningsOf(found).length} to read`, value: found };
        }, signal);
        yield { type: "step", index: 3 };
        const d = made.draft;
        const rooms = d.lines.filter((l) => l.kind === "venue").length;
        const items = d.lines.filter((l) => l.kind === "item").length;
        const problems = problemsOf(issues);
        yield* say([
          `I read this as **${req.summary || "an event"}**. I prepared **one application** with ${d.lines.length === 0 ? "no lines yet" : `${rooms} room${rooms === 1 ? "" : "s"} and ${items} item${items === 1 ? "" : "s"}`}, so the ECA office gets one message instead of one for every request.`,
          ...made.notes,
          req.missing.length ? `I still need **${req.missing.join(", ")}**. You can add it on the form.` : "",
          problems.length ? `**${problems.length} thing${problems.length === 1 ? "" : "s"} to fix before you can submit**, shown on the card.` : "Nothing blocks you from submitting. Please read the checks on the card.",
          "**Nothing has been submitted.** Open the form, check each step, and submit when it looks right. Offices may still change or refuse a line.",
        ].filter(Boolean).join("\n\n"), signal);
        yield { type: "card", card: { kind: "event", draft: d, issues, notes: made.notes, missing: req.missing } };
        break;
      }
      case "eventstatus": {
        const mine = ctx.events?.applications ?? [];
        const decisions = ctx.events?.decisions ?? {};
        yield { type: "plan", steps: ["Find your club event applications", "Read what the ECA office has answered"] };
        yield { type: "step", index: 0 };
        yield* tool("events.list_applications", "this browser", () => ({ output: `${mine.length} saved`, value: mine }), signal);
        yield { type: "step", index: 1 };
        if (mine.length === 0) {
          yield* say("You have no club event applications saved yet. Tell me what the event needs, for example rooms, chairs and a speaker, and I'll prepare one for you to review.", signal);
          break;
        }
        const items = mine.map((a) => ({ id: a.id, name: a.name, date: a.date, status: eventStatusOf(a, decisions), answered: a.lines.length - pendingCount(a, decisions), total: a.lines.length }));
        yield* say(items.map((i) => `**${i.name}**: ${i.status}, ${i.answered} of ${i.total} line${i.total === 1 ? "" : "s"} answered.`).join("\n\n") + "\n\nOpen **Club events** to see each line, its remark and any room swap, and to download the booking slip.", signal);
        yield { type: "card", card: { kind: "event-status", items } };
        break;
      }
      case "my-clubs": {
        yield { type: "plan", steps: ["Read your browser club interests and waitlists", "Separate local records from official memberships"] };
        yield { type: "step", index: 0 };
        const result = yield* tool("clubs.get_my_clubs", "latest browser club state", () => {
          const r = getMyClubs(ctx.joined ?? []);
          return {
            output: `${r.savedInterests.length} saved interest${r.savedInterests.length === 1 ? "" : "s"}, ${r.waitlisted.length} waitlisted, 0 confirmed`,
            value: r,
          };
        }, signal);
        yield { type: "step", index: 1 };
        yield* say(result.message, signal);
        yield { type: "card", card: { kind: "my-clubs", result } };
        break;
      }
      case "my-bookings": {
        const filter = detectBookingFilter(prompt);
        const date = detectBookingDate(prompt);
        yield { type: "plan", steps: ["Read your latest browser bookings", "Check status and room times"] };
        yield { type: "step", index: 0 };
        const toolInput = date ? `filter=${filter}, date=${date}` : `filter=${filter}`;
        const result = yield* tool("library.get_my_library_bookings", toolInput, () => {
          const r = getMyLibraryBookings({
            bookings: ctx.library?.bookings ?? [],
            cancelledBookings: ctx.library?.cancelledBookings ?? [],
            events: ctx.library?.events ?? [],
            filter,
            date,
            query: prompt,
          });
          return { output: `${r.activeCount} active, ${r.completedCount} completed, ${r.cancelledCount} cancelled`, value: r };
        }, signal);
        yield { type: "step", index: 1 };
        yield* say(result.message + (/\bcancel\b/i.test(prompt) ? " Nothing was cancelled. Confirm on the card if you want to cancel a booking." : " Bookings outside Compass are not visible."), signal);
        yield { type: "card", card: { kind: "bookings", result } };
        break;
      }
      case "booking": {
        const req = parseRoomRequest(prompt);
        if (req.invalidParty) { yield* say(PARTY_ERROR, signal); break; }
        const mine = ctx.library?.bookings ?? [];
        yield { type: "plan", steps: ["Work out when and how many people", "Check the library's availability", "Check the booking rules", "Offer rooms for you to book"] };
        yield { type: "step", index: 0 };
        yield* tool("library.parse_request", `"${prompt.slice(0, 48)}"`, () => ({ output: req.summary, value: req }), signal);
        yield { type: "step", index: 1 };
        const found = yield* toolAsync("library.get_availability", req.date, async () => {
          const r = await findRooms((d) => fetchLibraryDay(d, ctx.library?.events ?? [], signal), req, mine);
          return { output: `${r.options.length} free room${r.options.length === 1 ? "" : "s"}${r.alternatives ? " (nearest match)" : ""}`, value: r };
        });
        yield { type: "step", index: 2 };
        const taken = mine.find((b) => b.date === req.date);
        yield* tool("library.check_rules", "one 2-hour slot a day, 3 days ahead", () => ({ output: taken ? `Already booked ${taken.roomId} that day` : "No rule is in the way", value: !taken }), signal);
        yield { type: "step", index: 3 };
        if (found.reason) {
          yield* say(found.reason + ". " + (found.options.length ? "Here are the closest available alternatives. No new booking has been made." : "No new booking has been made."), signal);
        } else if (taken && found.options.length === 0) {
          yield* say(`You already have a booking that day (**${taken.roomId}**, ${SLOTS[taken.slot].start}). The library allows one two-hour slot per person per day, so cancel that one first if you want a different room.`, signal);
        } else if (found.options.length === 0) {
          yield* say(`I understood **${req.summary}**, but no library room is free that fits, now or over the next two days. Try a different time, or open **Library rooms** to look yourself.`, signal);
        } else {
          yield* say(`I understood **${req.summary}**. ${found.alternatives ? "Nothing matched exactly, so these are the closest free rooms." : "These rooms are free and fit the library's rules."} Tap **Book** on one to reserve it, or **Review room** to see where it is on the map. **Nothing is booked until you tap.**${req.people === null ? " I didn't hear how many people, so I looked for any size." : ""}`, signal);
        }
        yield { type: "card", card: { kind: "rooms", summary: found.reason ?? (req.roomId ? req.roomId + ", " + req.summary : req.summary), options: found.options, alternatives: found.alternatives } };
        break;
      }
      case "invoice": {
        const req = parseDocumentRequest(prompt);
        yield { type: "plan", steps: ["Check the Finance Office connection", "Read your account statement", "Find the matching invoices and receipts", "Offer them for download"] };
        yield { type: "step", index: 0 };
        const connected = ctx.campus?.data.fees.live === true;
        yield* tool("finance.status", "Finance Office", () => ({ output: connected ? "Connected (demo, read only)" : "Not connected", value: connected }), signal);
        if (!connected) {
          yield* say("Official Finance Office access is unavailable. Open **Connections** and enable the **Finance Office** demo for fictional statements. Nothing was downloaded.", signal);
          break;
        }
        yield { type: "step", index: 1 };
        let ledger: { entries: LedgerEntry[]; outstanding: number };
        try {
          ledger = yield* toolAsync("finance.get_ledger", "account statement", async () => { const r = await fetchLedger(ctx.library?.events ?? [], signal); return { output: `${r.entries.length} documents, RM ${r.outstanding.toLocaleString("en-MY", { minimumFractionDigits: 2 })} outstanding`, value: r }; });
        } catch (error) {
          if ((error as DOMException)?.name === "AbortError") throw error;
          yield* say(`I couldn't read your account statement: ${error instanceof Error ? error.message : "the finance system did not answer"} Try again in a moment. Nothing was downloaded.`, signal);
          break;
        }
        yield { type: "step", index: 2 };
        const found = yield* tool("finance.find_documents", req.summary, () => {
          const r = req.statement && !req.kind && !req.topic ? { items: [] as DocumentMatch[], exact: true } : findDocuments(ledger.entries, req);
          return { output: req.statement && !req.kind && !req.topic ? "Whole statement" : `${r.items.length} document${r.items.length === 1 ? "" : "s"}${r.exact ? "" : " (nearest match)"}`, value: r };
        }, signal);
        yield { type: "step", index: 3 };
        yield* say(found.items.length === 0 && ledger.entries.length > 0
          ? `Here is your **account statement**: every invoice and receipt on one page, with a running balance. You owe **RM ${ledger.outstanding.toLocaleString("en-MY", { minimumFractionDigits: 2 })}** right now. Tap **Download** to save it as a PDF. **Nothing is sent anywhere**: the file is made on this device.`
          : found.items.length === 0 ? "I found no invoices or receipts in your account statement yet."
            : `${found.exact ? `I found ${found.items.length} matching document${found.items.length === 1 ? "" : "s"}.` : "I couldn't find an exact match, so these are the closest."} Tap **Download** to save a PDF, or **Open in portal** to see it on the student portal page. You owe **RM ${ledger.outstanding.toLocaleString("en-MY", { minimumFractionDigits: 2 })}** in total. **Nothing is sent anywhere**: the file is made on this device.`, signal);
        if (ledger.entries.length > 0) yield { type: "card", card: { kind: "documents", summary: req.summary, items: found.items, exact: found.exact, entries: ledger.entries } };
        break;
      }
      case "dorm": {
        yield { type: "plan", steps: ["Work out what kind of problem it is", "Check where hostel faults are reported", "Prepare a help desk ticket for you to review"] };
        yield { type: "step", index: 0 };
        const issue = yield* tool("aska.classify", `"${prompt.slice(0, 48)}"`, () => {
          const i = detectDormIssue(prompt)!;
          return { output: `${DORM_KIND_LABEL[i.kind]}${i.urgent ? ", urgent" : ""}`, value: i };
        }, signal);
        yield { type: "step", index: 1 };
        yield* tool("help_desk.route", DORM_KIND_LABEL[issue.kind], () => ({ output: "AskA (Operation and Maintenance Office), not an email", value: true }), signal);
        yield { type: "step", index: 2 };
        const draft = yield* tool("aska.prepare_ticket", "not submitted", () => {
          const d = draftTicket(prompt)!;
          return { output: `${d.path}, ${d.block && d.room ? `${d.block}-${d.room}` : "location missing"}`, value: d };
        }, signal);
        yield* say([
          `Hostel faults like this are reported on the **AskA** help desk, not by email to the Accommodation Office. I've prepared a ticket under **${draft.path}**.`,
          draft.urgent ? "**This sounds urgent.** If anyone could be hurt (flooding, sparks, no power), tell the hostel office in person right away, then submit the ticket." : "",
          !draft.block || !draft.room ? "I couldn't see your block and room number, so please add them on the form. A technician needs them." : "",
          "**Nothing has been submitted.** Check it, then submit. I'll show the help desk's updates under Help desk.",
        ].filter(Boolean).join("\n\n"), signal);
        yield { type: "card", card: { kind: "aska", draft } };
        break;
      }
      case "leave": {
        if (isSickDayRequest(prompt)) {
          // one sentence, one card: the slip, the lecturer emails, study sessions and library bookings together
          const sources = { classes: ctx.timetable?.classes ?? CLASSES, assignments: ctx.assignments ?? ASSIGNMENTS, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents ?? ctx.campus?.plan.personalEvents ?? [], bookings: ctx.library?.bookings ?? [], submitted: ctx.submitted };
          yield { type: "plan", steps: ["Work out which days you are off sick", "Check classes, study sessions and library bookings on those days", "Prepare one card to approve"] };
          yield { type: "step", index: 0 };
          const plan = yield* tool("plan_sick_day", `"${prompt.slice(0, 48)}"`, () => {
            const value = planDayOff(prompt, sources, DEMO_NOW);
            return { value, output: `${value.days}: ${value.classCount} classes, ${value.mails.length} lecturer emails, ${value.moves.length} study sessions, ${value.bookings.length} library bookings; nothing saved` };
          }, signal);
          yield { type: "step", index: 1 };
          yield { type: "step", index: 2 };
          yield* say([
            `Get some rest. ${dayOffSummary(plan)}`,
            plan.datesAssumed ? "I did not see a day, so I used today. Change it on the leave page if you need another day." : "",
            ...plan.warnings,
            "**Nothing is saved or sent until you approve.** This demo keeps everything in this browser and sends nothing to a real office or lecturer.",
          ].filter(Boolean).join("\n\n"), signal);
          yield { type: "card", card: { kind: "day-off", plan } };
          break;
        }
        yield { type: "plan", steps: ["Work out why you are absent and which days", "Check which classes fall on those days", "Prepare a leave slip for you to confirm"] };
        yield { type: "step", index: 0 };
        const made = yield* tool("leave.classify", `"${prompt.slice(0, 48)}"`, () => {
          const m = draftLeave(prompt, DEMO_NOW);
          return { output: `${LEAVE_REASON_INFO[m.draft.reason].label}, ${rangeLabel(m.draft.start, m.draft.end)}${m.datesAssumed ? " (assumed)" : ""}`, value: m };
        }, signal);
        yield { type: "step", index: 1 };
        const missed = yield* tool("timetable.classes_on", rangeLabel(made.draft.start, made.draft.end), () => {
          const m = classesMissed(made.draft.start, made.draft.end).filter((x) => !x.cancelled);
          return { output: `${m.length} class${m.length === 1 ? "" : "es"} on those days`, value: m };
        }, signal);
        yield { type: "step", index: 2 };
        const info = LEAVE_REASON_INFO[made.draft.reason];
        yield* say([
          `Leave is filed on the university's leave page, so there is **no email to write**. I've prepared a leave slip for **${rangeLabel(made.draft.start, made.draft.end)}**${made.datesAssumed ? " (I assumed today, change it if you need another day)" : ""}.`,
          `Reason: **${info.label}**. You must attach your proof: **${info.proof.toLowerCase()}**. ${info.hint}`,
          missed.length > 0 ? `You will miss **${missed.length} class${missed.length === 1 ? "" : "es"}** in that time. Check the list on the card, then press **Confirm leave slip**.` : "I found no timetable classes on those days. You can still confirm the slip.",
          "**Nothing is booked until you confirm.** This demo saves the slip in this browser only and sends nothing to a real office.",
        ].join("\n\n"), signal);
        yield { type: "card", card: { kind: "leave", draft: made.draft, datesAssumed: made.datesAssumed, reasonAssumed: made.reasonAssumed } };
        break;
      }
      case "study": {
        yield { type: "plan", steps: ["Read fictional deadlines and timetable", "Find free study windows and check conflicts", "Ask you to review and confirm the proposed sessions"] };
        yield { type: "step", index: 0 };
        const result = yield* tool("demo.study_plan", "fictional classes, deadlines and saved sessions", () => {
          const proposal = demoStudyProposal(prompt, ctx.submitted, ctx.studySessions, { assignments: ASSIGNMENTS, classes: CLASSES });
          return { value: proposal, output: `${proposal.sessions.length} possible study blocks; ${proposal.skipped.length} unscheduled` };
        }, signal);
        yield { type: "step", index: 1 };
        // The same validator the Approve button uses, run on the proposal for real.
        const problems = yield* tool("schedule.check_conflicts", "09:00 to 21:00 MYT; deadlines; existing commitments", () => {
          const found = validateStudySessions(result.sessions, tasksFrom(ASSIGNMENTS, ctx.submitted), [...classBlocksFrom(CLASSES), ...result.blocked], ctx.studySessions, asMalaysiaIso(DEMO_NOW.getTime()));
          return { value: found, output: !result.sessions.length ? "No sessions to check" : found.length ? `${found.length} problem${found.length === 1 ? "" : "s"}: ${found[0]}` : `${result.sessions.length} session${result.sessions.length === 1 ? "" : "s"} checked, no clashes or missed deadlines` };
        }, signal);
        yield { type: "step", index: 2 };
        if (problems.length) yield* say(`**Heads up:** my own check found a problem, so adjust the times below before saving. ${problems[0]}`, signal);
        yield* say(result.sessions.length
          ? `I found **${result.sessions.length} possible study sessions** around your classes and deadlines.`
          : result.assumptions.length && !result.skipped.length
            ? "I need a clearer meeting time before I can safely propose a study plan. Please specify the weekday and whether it's in the evening. Nothing was saved."
            : "I couldn't find a feasible study slot before the deadlines in the timetable. Nothing was saved.", signal);
        yield { type: "card", card: { kind: "study-plan", proposal: result } };
        break;
      }
      case "goal": {
        yield { type: "plan", steps: ["Read the goal, deadline and time needed", "Read your timetable, plans and routine", "Place sessions and check each one"] };
        yield { type: "step", index: 0 };
        const reading = yield* tool("goal.read_request", `"${prompt.slice(0, 48)}"`, () => {
          const r = parseGoalRequest(prompt, DEMO_NOW, ASSIGNMENTS);
          return { value: r, output: r.missing.length ? `${r.title || "goal"}, still need ${r.missing.join(" and ")}` : `${r.title}, ${r.effortMinutes / 60} hours, due ${r.deadline.slice(0, 16).replace("T", " ")}` };
        }, signal);
        yield { type: "step", index: 1 };
        yield* tool("schedule.read_week", "classes, exams, saved plans, bookings, routine", () => ({ value: null, output: `${CLASSES.length} class slots, ${ctx.studySessions.length} study sessions, ${fitSources.personalEvents?.length ?? 0} plans, ${prefs.protectedBlocks.length} routine block${prefs.protectedBlocks.length === 1 ? "" : "s"}` }), signal);
        const goal = goalFromReading(reading, DEMO_NOW);
        yield { type: "step", index: 2 };
        if (!goal) {
          const what = reading.missing.map((m) => (m === "effort" ? "how long it will take" : "the deadline"));
          yield* say(`Choose ${what.join(" and ")} below to review your study plan.`, signal);
          yield { type: "card", card: { kind: "goal-plan", reading } };
          break;
        }
        const plan = yield* tool("goal.plan_and_check", `${goal.effortMinutes / 60} hours before ${goal.deadline.slice(0, 16).replace("T", " ")}`, () => {
          const p = planGoal({ goal, prefs, sources: { ...fitSources, studySessions: ctx.studySessions.filter((s) => s.taskId !== goal.id) } });
          return { value: p, output: p.feasible ? `${p.sessions.length} session${p.sessions.length === 1 ? "" : "s"} placed and checked` : `${p.shortfallMinutes} minutes do not fit, ${p.options.length} change${p.options.length === 1 ? "" : "s"} would` };
        }, signal);
        yield* say(`${reading.notes.length ? `${reading.notes.join(" ")} ` : ""}${describeGoalPlan(goal, plan)}${plan.assumptions.length ? ` ${plan.assumptions[0]}` : ""}`, signal);
        yield { type: "card", card: { kind: "goal-plan", reading } };
        break;
      }
      case "advice": {
        yield { type: "plan", steps: ["Read what you are thinking of taking on", "Work out your weekly load from your timetable and deadlines", "Check the dates and give a verdict"] };
        yield { type: "step", index: 0 };
        const request = yield* tool("advice.read_request", `"${prompt.slice(0, 48)}"`, () => {
          const r = parseCommitmentQuestion(prompt, DEMO_NOW);
          return { value: r, output: `${r.title}, ${r.hoursPerWeek} hours a week${r.hoursAssumed ? " (assumed)" : ""}${r.date ? `, ${r.date}` : ""}` };
        }, signal);
        yield { type: "step", index: 1 };
        const result = yield* tool("advice.assess_load", `${request.weeks} weeks from this Monday`, () => {
          const a = assessCommitment({ request, sources: fitSources, prefs, goals: ctx.goals ?? [], assignments: ctx.campus?.data.assignments ?? ctx.assignments ?? ASSIGNMENTS, submitted: ctx.submitted, now: DEMO_NOW });
          return { value: a, output: `${a.verdict === "trade-offs" ? "fits with trade-offs" : a.verdict}; tightest week leaves ${Math.min(...a.weeks.map((w) => w.slackAfter))} hours` };
        }, signal);
        yield { type: "step", index: 2 };
        const headline = result.verdict === "fits" ? `**It fits.**` : result.verdict === "trade-offs" ? `**It fits with trade-offs.**` : `**It would overload you.**`;
        yield* say(`${headline} Compare the choices below, including keeping your current commitments. These are estimates, not saved plans.`, signal);
        yield { type: "card", card: { kind: "advice", request } };
        break;
      }
      case "preference": {
        yield { type: "plan", steps: ["Read the routine you described", "Show it for you to check before anything is saved"] };
        yield { type: "step", index: 0 };
        const reading = yield* tool("routine.read_request", `"${prompt.slice(0, 48)}"`, () => {
          const r = parsePreferenceRequest(prompt);
          return { value: r, output: r.missing.length ? `still need ${r.missing.join(" and ")}` : `${r.block?.label}, ${r.block?.start} to ${r.block?.end}` };
        }, signal);
        yield { type: "step", index: 1 };
        yield* say(`I read this as a routine to keep free: **${reading.block?.label ?? "Routine"}**. ${reading.notes[0] ?? "Check the days and times below, then press Save. Planning will leave that time alone."} **Nothing is saved until you press Save.**`, signal);
        yield { type: "card", card: { kind: "preference", reading } };
        break;
      }
      case "eventfit": {
        yield { type: "plan", steps: ["Read the event's date and time", "Check your timetable, plans and bookings", "Look for deadlines and exams around it"] };
        yield { type: "step", index: 0 };
        const url = findUrl(prompt);
        const reading = yield* tool<EventReading>("event.read", ctx.attachment ? `picture: ${ctx.attachment.name}` : url ? "link" : "pasted text", () => {
          if (ctx.attachment) {
            const r = readEventText(prompt.replace(/https?:\/\/\S+/g, " "));
            return { output: "Demo mode cannot read pictures", value: { ...r, source: "typed", notes: ["Compass cannot read pictures in Demo mode. Type the date and time from the poster below, or switch to Gemini mode to read it."] } };
          }
          if (url) {
            const link = readEventLink(url);
            if (!("unknownLink" in link)) return { output: `${link.fields.title}, from the demo events list`, value: link };
            const r = readEventText(prompt.replace(url, " "));
            return { output: `${link.unknownLink} not opened`, value: { ...r, notes: [`Compass does not open links from other sites (${link.unknownLink}), so it cannot see the event page. Paste the event's text or a screenshot, or type the date and time below.`] } };
          }
          const r = readEventText(prompt);
          return { output: r.missing.length ? `missing ${r.missing.join(" and ")}` : `${r.fields.date}, ${r.fields.start} to ${r.fields.end}`, value: r };
        }, signal);
        yield { type: "step", index: 1 };
        const result = yield* tool("timetable.check_event", reading.missing.length ? "waiting for the date and time" : `${reading.fields.date} ${reading.fields.start} to ${reading.fields.end}`, () => {
          const r = checkEventFit(reading.fields, { thisWeek: CLASSES, studySessions: ctx.studySessions, personalEvents: ctx.personalEvents, bookings: ctx.library?.bookings, assignments: ASSIGNMENTS });
          return { output: r.verdict === "incomplete" ? "Not checked yet" : `${r.clashes.length} clash${r.clashes.length === 1 ? "" : "es"}, ${r.warnings.length} to note`, value: r };
        }, signal);
        yield { type: "step", index: 2 };
        const name = reading.fields.title ? `**${reading.fields.title}**` : "this event";
        const lead = reading.notes[0] ? `${reading.notes[0]} ` : "";
        const extra = result.warnings.length && result.verdict !== "incomplete" ? ` ${result.warnings[0].text}` : "";
        yield* say(result.verdict === "incomplete"
          ? `${lead}I need the date and start time of ${name} before I can check it. Fill them in below and I will check at once.`
          : `${lead}For ${name}: ${result.headline}${extra}${reading.assumedEnd ? " No end time was given, so I assumed 2 hours. Change it below if you know it." : ""} You decide whether to go; nothing is booked.`, signal);
        yield { type: "card", card: { kind: "event-fit", reading, ...(ctx.attachment ? { picture: { name: ctx.attachment.name, read: false } } : {}) } };
        break;
      }

      case "plan": {
        yield { type: "plan", steps: ["Read what you want to add", "Check it against your timetable"] };
        yield { type: "step", index: 0 };
        const reading = yield* tool<PlanReading>("calendar.read_entry", "your words", () => {
          const r = parsePlanRequest(prompt);
          return { output: `${r.kind === "todo" ? "to-do" : "event"}${r.missing.length ? `, missing ${r.missing.join(" and ")}` : ""}`, value: r };
        }, signal);
        yield { type: "step", index: 1 };
        const d = reading.draft;
        const checked = reading.kind === "event" && !reading.missing.length
          ? yield* tool("calendar.check_overlaps", `${d.date} ${d.start} to ${d.end}`, () => {
            const a = assessEntry(d, fitSources, prefs, DEMO_NOW);
            return { value: a, output: a.verdict === "clash" ? `${a.clashes.length + a.displaces.length} clash${a.clashes.length + a.displaces.length === 1 ? "" : "es"}, ${a.alternatives.length} free alternative${a.alternatives.length === 1 ? "" : "s"}` : a.verdict === "tight" ? "no clash, but tight" : "no clash" };
          }, signal)
          : null;
        const when = d.date ? `${dateLabel(d.date)}${d.start ? `, ${d.start}${reading.kind === "event" && d.end ? ` to ${d.end}` : ""}` : ""}` : "";
        const need = reading.missing.filter((m) => m !== "title").map((m) => (m === "date" ? "the date" : "the start time"));
        yield* say(reading.kind === "todo"
          ? `I read this as a **to-do**: ${d.title ? `**${d.title}**` : "a task"}${when ? `, due ${when}` : ", with no due date"}. Check it below and press **Add to-do**. **Nothing is saved until you do.**`
          : `${checked && checked.verdict !== "incomplete" && checked.verdict !== "past" ? `**${checked.headline}** ` : ""}I read this as a **calendar event**: ${d.title ? `**${d.title}**` : "an event"}${when ? `, ${when}` : ""}${d.place ? ` at ${d.place}` : ""}.${checked?.alternatives.length ? ` Nearest free times: ${checked.alternatives.map((s) => `${dateLabel(s.date)} ${s.start} to ${s.end}`).join(", ")}.` : ""}${checked?.displaces.length ? ` It sits on ${checked.displaces.length} of your study session${checked.displaces.length === 1 ? "" : "s"}, and the card can move ${checked.displaces.length === 1 ? "it" : "them"} for you.` : ""}${need.length ? ` I still need ${need.join(" and ")}, so fill ${need.length === 1 ? "it" : "them"} in below.` : " It will show a warning if it overlaps a class or something you saved."} **Nothing is saved until you press Add to calendar.**`, signal);
        yield { type: "card", card: { kind: "plan-entry", reading } };
        break;
      }

      case "exams": {
        yield { type: "plan", steps: ["Read the semester calendar", "Read your exam timetable (demo)"] };
        yield { type: "step", index: 0 };
        const status = yield* tool("calendar.semester_status", "Semester 1 (demo dates)", () => { const st = semesterStatus(DEMO_NOW); return { output: st.label, value: st }; }, signal);
        yield { type: "step", index: 1 };
        const upcoming = yield* tool("calendar.get_exams", "Semester 1", () => {
          const list = EXAMS.filter((e) => new Date(e.end) > DEMO_NOW).sort((a, b) => a.start.localeCompare(b.start));
          return { output: `${list.length} upcoming`, value: list };
        }, signal);
        const alerts = timeAlerts({ now: DEMO_NOW, assignments: ASSIGNMENTS, markedDone: ctx.submitted }).filter((a) => a.kind === "exam" || a.kind === "phase");
        const next = upcoming[0];
        const asksRevision = /\b(revision|study week|exam weeks?)\b/.test(t);
        yield* say(`It is **${status.label.toLowerCase()}** of Semester 1. ${status.detail}${next ? ` Your next exam is the **${examName(next)}** on ${dayLong(new Date(next.start))} ${dateShort(new Date(next.start))} at ${timeOf(new Date(next.start))}, ${relative(new Date(next.start))}.` : ""}${asksRevision && status.phase === "teaching" ? " So it is not revision week yet." : ""} These dates are a demo timetable, not the exam office's.`, signal);
        yield { type: "card", card: { kind: "exams", status, exams: upcoming, alerts } };
        break;
      }

      case "due-today": {
        const items = todayDeadlines(ctx.assignments ?? campusData.assignments, ctx.submitted);
        const lead = items[0];
        const zh = /[\p{Script=Han}]/u.test(t);
        const iso = ymd(DEMO_NOW.getTime());
        const date = zh ? `${iso.slice(0, 4)} 年 ${Number(iso.slice(5, 7))} 月 ${Number(iso.slice(8, 10))} 日` : `${dateShort(DEMO_NOW)} ${iso.slice(0, 4)}`;
        yield* say(!lead
          ? zh ? `今天没有未完成的作业到期（Moodle 演示数据，${date}）。` : `No open assignments are due today in the Moodle demo (${date}).`
          : zh
            ? `**${lead.title}** ${lead.passed ? "已过截止时间：" : "今天"} **${lead.time}**${lead.passed ? "（马来西亚时间）。" : " 前要交（马来西亚时间）。"}${lead.markedHere ? " 你在 Compass 标记了完成，但 Moodle 演示数据未显示已提交。" : ""}`
            : `**${lead.title}** ${lead.passed ? "was due" : "is due"} today at **${lead.time} MYT**.${lead.markedHere ? " Marked done in Compass, but not shown as submitted in the Moodle demo." : ""}`, signal);
        if (lead) yield { type: "card", card: { kind: "due-today", date, items, zh } };
        break;
      }

      case "deadlines": {
        let classSummary = "";
        if (/\b(classes|lectures|timetable)\b/i.test(prompt) && /\b(today|tomorrow)\b/i.test(prompt)) {
          const schedule = yield* tool("timetable.get", "Requested classes", () => {
            const card = timetableCard(prompt, CLASSES);
            return { output: card?.kind === "schedule" ? card.label : "Check the day", value: card };
          }, signal);
          if (schedule?.kind === "schedule") {
            const sessions = schedule.items.filter(c => c.status !== "cancelled");
            const details = sessions.map(c => c.courseId.toUpperCase() + " at " + c.start + " in " + c.room);
            classSummary = schedule.label + ": " + (details.join(", ") || "No active classes") + ". ";
            yield { type: "card", card: schedule };
          }
        }
        yield { type: "plan", steps: ["Check Moodle sync status", "Read assignments due in the next seven days and overdue", "Rank by urgency and weight"] };
        yield { type: "step", index: 0 };
        await sleep(250, signal);
        const moodleConnected = ctx.campus?.data.live.includes("moodle") === true;
        yield* tool("moodle.status", "account: demo", () => ({ output: moodleConnected ? "Connected (demo sync, read-only)" : "Not connected, showing built-in example data", value: moodleConnected }), signal);
        yield { type: "step", index: 1 };
        const week = yield* tool("moodle.get_assignments", "in the next seven days and overdue", () => {
          const items = openWeek(ASSIGNMENTS, ctx.submitted);
          return { output: `${items.length} open, ${ASSIGNMENTS.length - items.length} done or later`, value: items };
        }, signal);
        yield { type: "step", index: 2 };
        const ranked = yield* tool("rank.by_urgency", `${week.length} item${week.length === 1 ? "" : "s"}`, () => {
          const r = rankDeadlines(week);
          return { output: "Sorted by due date", value: r };
        }, signal);
        const hereOnly = ASSIGNMENTS.filter((a) => markedHereOnly(a, ctx.submitted, campusData));
        const examSoon = timeAlerts({ now: DEMO_NOW, assignments: [] }).find((a) => a.kind === "exam");
        const examLine = examSoon ? ` **Exam heads-up:** ${examSoon.title}.` : "";
        const overdue = ranked.filter((a) => a.status === "overdue");
        const next = ranked.find((a) => a.status !== "overdue");
        if (!next) {
          yield* say(classSummary + "No upcoming deadline is listed in the next seven days.", signal);
          yield { type: "card", card: { kind: "deadlines", items: ranked } };
          break;
        }
        yield* say(classSummary + `You have **${ranked.length} open item${ranked.length === 1 ? "" : "s"}** including overdue work. Next due: **${next.title}** (${COURSE_BY_ID[next.courseId].code}). Due ${dueLabel(new Date(next.due)).toLowerCase()}, ${relative(new Date(next.due))}.${overdue.length ? ` ${overdue[0].title} is overdue: ${overdue[0].note ?? "check whether late attempts are open"}.` : ""} The Reflective Essay carries the most marks (10%), so start it early.${hereOnly.length ? ` **Heads up:** you marked ${hereOnly.map((a) => a.title).join(", ")} as done here, but the simulated Moodle record still shows ${hereOnly.length === 1 ? "it" : "them"} as not submitted. Compass cannot submit for you, so check Moodle.` : ""}${examLine}`, signal);
        yield { type: "card", card: { kind: "deadlines", items: ranked } };
        break;
      }

      case "class": {
        // A replacement a lecturer arranged answers "is there a replacement class" directly.
        const lostToLecturer = CLASSES.filter((c) => c.status === "cancelled" && c.noticeId?.startsWith("rpl-"));
        if (lostToLecturer.length > 0 && has(t, /\b(replacement|make-?up|lost|rescheduled?|re-?schedul|new time)\b/)) {
          yield { type: "plan", steps: ["Find classes a lecturer cancelled", "Read the lecturer's replacement notice"] };
          yield { type: "step", index: 0 };
          const named = lostToLecturer.find((c) => t.includes(COURSE_BY_ID[c.courseId].code.toLowerCase())) ?? lostToLecturer[0];
          yield* tool("timetable.get_replacements", COURSE_BY_ID[named.courseId].code, () => ({ output: `${lostToLecturer.length} class${lostToLecturer.length === 1 ? "" : "es"} cancelled by a lecturer`, value: named }), signal);
          yield { type: "step", index: 1 };
          const notice = NOTICES.find((n) => n.id === named.noticeId);
          const replacement = CLASSES.find((c) => c.noticeId === named.noticeId && c.replacementId);
          const code = COURSE_BY_ID[named.courseId].code;
          if (replacement) {
            yield* say(`**Yes.** Your ${code} ${named.kind.toLowerCase()} on ${dayShort(atDay(named.day, named.start))} ${dateShort(atDay(named.day, named.start))} is cancelled, and the replacement class is **${dayLong(atDay(replacement.day, replacement.start))} ${dateShort(atDay(replacement.day, replacement.start))}, ${replacement.start} to ${replacement.end}** in **${replacement.room}**. It is already in your timetable.`, signal);
            yield { type: "card", card: { kind: "class", session: named, notice, makeup: replacement } };
          } else {
            yield* say(`**Not yet.** Your ${code} ${named.kind.toLowerCase()} on ${dayShort(atDay(named.day, named.start))} ${dateShort(atDay(named.day, named.start))} is cancelled and the lecturer is asking students which times work. Open **Timetable** in the Student hub to answer. They see only which times work for you.`, signal);
            yield { type: "card", card: { kind: "class", session: named, notice } };
          }
          break;
        }
        yield { type: "plan", steps: ["Find the class you mean", "Check today's class notices", "Look for a make-up or room change"] };
        yield { type: "step", index: 0 };
        const hour = parseHour(t);
        const tomorrow = has(t, /\btomorrow\b/);
        const day = tomorrow ? todayIdx + 1 : todayIdx;
        const found = yield* tool("timetable.get", `${dateShort(atDay(day, "00:00"))}${hour !== null ? `, around ${String(hour).padStart(2, "0")}:00` : ""}`, () => {
          const list = classesOn(day, CLASSES);
          // if a time was given, only that time counts : never substitute a different class
          const pick = hour !== null ? list.find((c) => parseInt(c.start, 10) === hour) : (list.find((c) => c.status !== "normal") ?? list[0]);
          return { output: pick ? `${COURSE_BY_ID[pick.courseId].code} ${pick.kind}, ${pick.start} to ${pick.end}, ${pick.room}` : "No class found", value: pick };
        }, signal);
        yield { type: "step", index: 1 };
        const notice = yield* tool("notices.search", found ? COURSE_BY_ID[found.courseId].code : "Unknown", () => {
          const n = found?.noticeId ? NOTICES.find((x) => x.id === found.noticeId) : undefined;
          return { output: n ? `Found: "${n.title}", ${n.source}` : "No notices", value: n };
        }, signal);
        yield { type: "step", index: 2 };
        const makeup = yield* tool("timetable.find_makeup", found?.courseId ?? "Unknown", () => {
          const m = CLASSES.find((c) => c.courseId === found?.courseId && c.status === "makeup");
          return { output: m ? `${dayShort(atDay(m.day, m.start))} ${m.start}, ${m.room}` : "None scheduled", value: m };
        }, signal);
        const next = upcomingClasses(DEMO_NOW, CLASSES)[0];
        if (!found) {
          yield* say(`You don't have a class ${hour !== null ? `at ${String(hour).padStart(2, "0")}:00` : "then"} ${tomorrow ? "tomorrow" : "today"}. Here is your schedule for the day.`, signal);
          yield { type: "card", card: { kind: "schedule", label: "Today", items: CLASSES.filter((c) => c.day === day) } };
        } else if (found.status === "cancelled") {
          const mk = makeup ? `${dayLong(atDay(makeup.day, makeup.start))} ${dateShort(atDay(makeup.day, makeup.start))}, ${makeup.start} in ${makeup.room}` : "a make-up time hasn't been announced yet";
          yield* say(`**No, it's cancelled.** ${COURSE_BY_ID[found.courseId].code} ${found.kind} at ${found.start} (${found.room}) was called off at ${timeOf(new Date(notice?.posted ?? DEMO_NOW))}. The make-up is ${mk}. Your next class today is **${COURSE_BY_ID[next.courseId].code} at ${next.start}** in ${next.room}. You have a free slot until then.`, signal);
          yield { type: "card", card: { kind: "class", session: found, notice, makeup, next } };
        } else if (found.status === "room-changed") {
          yield* say(`The class is still on, but **the room changed**: ${found.originalRoom} → **${found.room}**. Time is the same.`, signal);
          yield { type: "card", card: { kind: "class", session: found, notice, next } };
        } else {
          yield* say(`Yes. ${COURSE_BY_ID[found.courseId].code} ${found.kind} at ${found.start} in ${found.room} is going ahead. I found no cancellation or room-change notices for it.`, signal);
          yield { type: "card", card: { kind: "class", session: found, next } };
        }
        break;
      }

      case "next": {
        yield { type: "plan", steps: ["Read your timetable", "Skip cancelled classes", "Find the next one"] };
        yield { type: "step", index: 0 };
        await sleep(200, signal);
        yield { type: "step", index: 1 };
        const cancelled = yield* tool("timetable.get", dateShort(atDay(todayIdx, "00:00")), () => {
          const dayCount = CLASSES.filter((x) => x.day === todayIdx).length;
          const c = CLASSES.filter((x) => x.day === todayIdx && x.status === "cancelled");
          return { output: `${dayCount} session${dayCount === 1 ? "" : "s"}, ${c.length} cancelled`, value: c };
        }, signal);
        yield { type: "step", index: 2 };
        const nxt = yield* tool("timetable.next_class", `after ${timeOf(DEMO_NOW)}`, () => {
          const n = upcomingClasses(DEMO_NOW, CLASSES)[0];
          return { output: `${COURSE_BY_ID[n.courseId].code} ${n.start}, ${n.room}`, value: n };
        }, signal);
        const when = atDay(nxt.day, nxt.start);
        yield* say(`Your next class is **${COURSE_BY_ID[nxt.courseId].title}** (${COURSE_BY_ID[nxt.courseId].code}) ${nxt.kind.toLowerCase()} at **${nxt.start}** in **${nxt.room}**, ${relative(when)}.${cancelled.length ? ` Note: ${COURSE_BY_ID[cancelled[0].courseId].code} at ${cancelled[0].start} today is cancelled, so you're free until then.` : ""}`, signal);
        yield { type: "card", card: { kind: "class", session: nxt } };
        yield { type: "card", card: { kind: "room", room: ROOM_BY_CODE[nxt.room], place: PLACE_BY_ID[ROOM_BY_CODE[nxt.room].place] } };
        break;
      }

      case "ge": {
        const req = parseGeRequest(prompt);
        const target = req.credits ?? DEFAULT_TARGET;
        yield { type: "plan", steps: ["Read your stream and the credits you need", "Read each elective's time from the AC text", "Check clashes with your Semester 2 timetable", "Suggest sets that add up"] };
        yield { type: "step", index: 0 };
        yield* tool("electives.get_rules", STUDENT.programme, () => ({ output: `${STUDENT_STREAM} stream: ${ALLOWED_STREAMS[STUDENT_STREAM].join(" and ")} electives, ${target} credits`, value: null }), signal);
        yield { type: "step", index: 1 };
        const statuses = yield* tool("electives.read_times", `${GE_CATALOGUE.length} electives`, () => {
          const st = GE_CATALOGUE.map((c) => ({ c, st: courseStatus(c, STUDENT_STREAM) }));
          return { output: `${st.filter((x) => x.st.kind !== "unreadable").length} read, ${st.filter((x) => x.st.kind === "unreadable").length} not readable`, value: st };
        }, signal);
        yield { type: "step", index: 2 };
        const allowed = statuses.filter((x) => x.st.kind !== "stream");
        const fits = allowed.filter((x) => x.st.kind === "fits");
        const clash = allowed.filter((x) => x.st.kind === "core-clash");
        yield* tool("electives.check_clashes", "Semester 2 core timetable", () => ({ output: `${fits.length} fit, ${clash.length} clash, ${allowed.filter((x) => x.st.kind === "full").length} full`, value: null }), signal);
        yield { type: "step", index: 3 };
        const sets = yield* tool("electives.suggest_sets", `${target} credits${req.interests.length ? `, likes ${req.interests.join(", ")}` : ""}`, () => {
          const out = suggestSets({ stream: STUDENT_STREAM, target, interests: req.interests, prefs: DEFAULT_PREFS });
          return { output: `${out.length} set${out.length === 1 ? "" : "s"}`, value: out };
        }, signal);
        const example = clash[0] ? coreClashes(clash[0].c.code)[0] : undefined;
        const unread = allowed.find((x) => x.st.kind === "unreadable");
        const best = sets[0];
        const bestText = best ? best.codes.map((c) => `**${GE_BY_CODE[c].title}**`).join(" and ") : "";
        yield* say(
          `You are in the **${STUDENT_STREAM} stream**, so you can take **${ALLOWED_STREAMS[STUDENT_STREAM].join(" and ")}** electives, and you need **${target} GE credit${target === 1 ? "" : "s"}** in Semester 2 (${CORE_CREDITS} core credits are already set). ` +
          `I read the time text of all ${allowed.length} electives you may take: **${fits.length} fit** around your core classes${example ? `, ${clash.length} clash (for example ${clash[0].c.title} clashes with ${example.label} on ${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][example.day]} at ${example.start})` : ""}${unread ? `, and ${unread.c.title} has no time yet ("${unread.c.schedule}")` : ""}. ` +
          (best ? `My best set: ${bestText}, ${best.credits} credits${req.interests.length ? `, matching what you like` : ""}. ` : `No set adds up to ${target} credits without a clash. `) +
          `**Nothing is saved or registered.** Open the GE planner to compare the options, then register in the AC system yourself.`, signal);
        yield { type: "card", card: { kind: "ge-plan", stream: STUDENT_STREAM, target, interests: req.interests, sets, href: plannerHref(req.credits, req.interests) } };
        break;
      }

      case "room": {
        const wantsDirections = isDirectionsRequest(prompt);
        yield { type: "plan", steps: ["Work out which place you mean", "Look it up in the campus directory", wantsDirections ? "Open walking directions on the map" : "Prepare a map link"] };
        yield { type: "step", index: 0 };
        let query = prompt;
        const endpoints = walkingEndpoints(prompt);
        let fromCode = endpoints?.from;
        const fromTo = prompt.match(/\bfrom\s+([a-z0-9\s&-]{2,30}?)\s+to\s+([a-z0-9\s&-]{2,30})/i);
        const targetText = endpoints?.to ?? fromTo?.[2] ?? prompt;
        if (fromTo && !endpoints) {
          const origin = resolveWalkStop(fromTo[1].replace(/\b(the|block)\b/gi, "").trim()) ?? resolveWalkStop(fromTo[1].trim());
          if (origin) fromCode = origin.code;
        }
        const nextMention = has(t, /\bnext class\b|\bmy class\b/);
        if (nextMention) query = upcomingClasses(DEMO_NOW, CLASSES)[0].room;
        else {
          const code = targetText.match(/\b([a-dA-D]\d-?(?:[gG]\d{2}|[lL]\d|\d{3}|[lL][iI][bB]|[sS]\d{2}|[hH][aA][lL][lL]))\b/);
          const place = targetText.match(/\b(library|canteen|cafeteria|lakefront|cafe|café|gym|sports complex|courts?|track|statue|tan kah kee|guard house|gate|hall|block\s*[a-d]\d?|a\s*block|ly\d|[a-d]\d)\b/i);
          query = code?.[1] ?? place?.[1] ?? targetText.replace(/\b(where|is|the|find|locate|how|do|can|i|get|to|directions?|navigate|guide|me|take|walk|way|route|path|please|building)\b/gi, "").trim();
        }
        const norm = query.replace(/^([a-dA-D]\d)(?=(?:[gGlLsS]\d|\d{3}|lib\b|hall\b))/i, "$1-").replace(/\s+/g, " ").trim().toUpperCase();
        yield { type: "step", index: 1 };
        const hit = yield* tool("campus.search", `"${norm}"`, () => {
          const hits = searchCampus(norm, 3);
          const first = hits[0];
          const label = first ? (first.type === "room" ? `${first.room.code}, ${first.place.name}, ${first.room.floor}` : first.place.name) : "No match";
          return { output: label, value: first };
        }, signal);
        yield { type: "step", index: 2 };
        yield* tool("map.build_link", hit ? (hit.type === "room" ? hit.room.code : hit.place.id) : "Unknown", () => ({ output: "Ready", value: true }), signal);
        if (!hit) {
          yield* say("I couldn't find that place. Try a block like **A1** or **B1**, a room code like **A3-G01**, or a place like *Library* or *Canteen*.", signal);
          yield { type: "card", card: { kind: "suggest", prompts: ["How do I get to A1?", "How do I get to B1?"] } };
        } else if (hit.type === "room") {
          const canWalk = wantsDirections && Boolean(resolveWalkStop(hit.room.code));
          yield* say(
            canWalk
              ? `Opening walking directions to **${hit.room.code}** (${hit.place.name}, ${hit.room.floor.toLowerCase()}) on the campus map.`
              : `**${hit.room.code}** is the ${hit.room.name} in **${hit.place.name}**, ${hit.room.floor.toLowerCase()}${hit.room.seats ? ` (${hit.room.seats} seats)` : ""}. Tap the button to see it on the map.`,
            signal,
          );
          yield { type: "card", card: { kind: "room", room: hit.room, place: hit.place, ...(canWalk ? { navigate: true } : {}), ...(fromCode ? { from: fromCode } : {}) } };
        } else {
          const canWalk = wantsDirections && Boolean(resolveWalkStop(hit.place.id));
          yield* say(
            canWalk
              ? `Opening walking directions to **${hit.place.name}** on the campus map.`
              : `**${hit.place.name}**: ${hit.place.blurb.toLowerCase()}. Open the map to see where it is.`,
            signal,
          );
          const placeRoom: Room = { code: hit.place.id, place: hit.place.id, floor: "Campus building", name: hit.place.name, type: "Hall" };
          yield { type: "card", card: { kind: "room", room: placeRoom, place: hit.place, ...(canWalk ? { navigate: true } : {}), ...(fromCode ? { from: fromCode } : {}) } };
        }
        break;
      }

      case "email": {
        yield { type: "plan", steps: ["Understand what you need", "Pick the right office", "Draft the email for your review"] };
        yield { type: "step", index: 0 };
        const need = extractNeed(prompt);
        await sleep(300, signal);
        yield { type: "step", index: 1 };
        const routed = yield* tool("directory.route", `"${need.slice(0, 44)}"`, () => {
          const r = routeDepartment(prompt);
          const best = r[0];
          return { output: best ? `${best.dept.name}, ${Math.round(Math.min(0.97, 0.55 + best.confidence * 0.45) * 100)}% match` : "No clear match", value: best };
        }, signal);
        yield { type: "step", index: 2 };
        if (!routed) {
          yield* say("Which campus office should receive your email? Open Mail assistant to choose the recipient and describe what you need.", signal);
          break;
        }
        const dept = routed.dept;
        const draft = yield* tool("email.compose", `${dept.email}, formal`, () => ({ output: "Draft ready, not sent", value: composeEmail(dept, need, "formal") }), signal);
        const questions = emailQuestions(need);
        if (questions.some(q => !q.optional)) {
          yield* say("I have prepared a draft preview. Before sending, answer the questions below so the office knows exactly what you need.", signal);
        } else yield* say(`The draft is addressed to the **${dept.name}** (${dept.email}). They handle ${dept.handles.toLowerCase()}. I've drafted it below. **Nothing is sent automatically**: edit it, copy it, or open it in your mail app when you're happy.`, signal);
        yield { type: "card", card: { kind: "email", draft, need } };
        break;
      }

      case "layout": {
        // Today has a fixed layout now (Daily briefing and Master calendar), so there are no cards to show or hide.
        // Say so plainly and point to where each thing lives, instead of claiming a change that cannot happen.
        yield { type: "plan", steps: ["Read your Today layout", "Point you to what you asked for"] };
        yield { type: "step", index: 0 };
        yield* tool("dashboard.get_layout", "home", () => ({ output: "Daily briefing and Master calendar", value: true }), signal);
        yield { type: "step", index: 1 };
        yield* say("Today has a fixed layout: the **Daily briefing** and the **Master calendar**, so there is nothing to show or hide. Nothing was changed. Deadlines are in **Assignments**, fees in **Finance**, and clubs, the map and your progress are in the campus tools above this chat. Ask me about any of them, for example “what is due this week?”", signal);
        break;
      }

      case "fees": {
        yield { type: "plan", steps: ["Read your fee schedule", "Find the next payment due"] };
        yield { type: "step", index: 0 };
        const dues = yield* tool("finance.get_schedule", "sem 1", () => ({ output: `${FINANCE.dues.length} item${FINANCE.dues.length === 1 ? "" : "s"}, ${money(FINANCE.paid)} paid`, value: FINANCE.dues }), signal);
        yield { type: "step", index: 1 };
        const next = dues.find((d) => d.status === "upcoming");
        if (!next) {
          yield* say(`You've paid **${money(FINANCE.paid)}** of ${money(FINANCE.tuitionTotal)} tuition. The Finance Office has not posted another instalment yet, so nothing is due. I'll tell you when something is posted.`, signal);
          break;
        }
        yield* tool("finance.next_due", "Unknown", () => ({ output: `${money(next.amount)}, ${relative(new Date(next.due))}`, value: next }), signal);
        yield* say(`You've paid **${money(FINANCE.paid)}** of ${money(FINANCE.tuitionTotal)} tuition. The next instalment of **${money(next.amount)}** is due **${dateShort(new Date(next.due))}** (${relative(new Date(next.due))}). ${FINANCE.dues.some((d) => d.id === "f3") ? `A hostel payment of ${money(1200)} follows on 5 Jan 2027. ` : ""}If you need more time, I can draft an email to the Finance Office.`, signal);
        const card = feeCard(FINANCE);
        if (card) yield { type: "card", card };
        yield { type: "card", card: { kind: "suggest", prompts: ["Draft an email to Finance about my fee instalment"] } };
        break;
      }

      case "upcoming-events": {
        const events = upcomingCampusEvents();
        yield { type: "plan", steps: ["Read demo campus events", "Keep events after the demo time"] };
        yield { type: "step", index: 0 };
        yield { type: "step", index: 1 };
        if (events.length) yield { type: "card", card: { kind: "upcoming-events", eventIds: events.map(event => event.id) } };
        yield* say(events.length
          ? "Pick an event below to see if it fits your timetable."
          : "No upcoming fictional campus events are listed.", signal);
        break;
      }

      case "clubs": {
        yield { type: "plan", steps: ["Read your interests", "Match them to recruiting clubs", "Check meeting times against your timetable"] };
        yield { type: "step", index: 0 };
        yield { type: "step", index: 1 };
        const matches = yield* tool("clubs.match", t.slice(0, 60), () => {
          const res = findClubs(t, CLASSES);
          return { output: `${res.clubs.length} match${res.clubs.length === 1 ? "" : "es"}`, value: res };
        }, signal);
        yield { type: "step", index: 2 };
        const clashes = yield* tool("timetable.check_clash", `${matches.clubs.map((c) => c.meets).join(", ")}, each assumed to last an hour`, () => {
          const found = matches.clashes;
          return { value: found, output: found.length ? `${found.length} clash${found.length === 1 ? "" : "es"} with classes` : "No clashes with classes" };
        }, signal);
        const clashNote = clashes.length
          ? ` ${clashes.map((x) => `**${x.club.name}** meets ${x.club.meets}, which overlaps your ${COURSE_BY_ID[x.session.courseId]?.code ?? x.session.courseId} ${x.session.kind.toLowerCase()} (${x.session.start} to ${x.session.end})`).join("; ")}. The club list gives only a start time, so I assumed each meeting lasts an hour.`
          : " I checked their meeting times against your classes and none overlap, assuming each meeting lasts an hour.";
        yield* say(matches.matched ? `Based on what you told me, these fit your interests: ${matches.clubs.map((c) => `**${c.name}**`).join(", ")}.${clashNote}` : `You didn't mention specific interests, so here are the most popular clubs that are recruiting. Tell me what you enjoy and I'll narrow it down.`, signal);
        yield { type: "card", card: { kind: "clubs", items: matches.clubs } };
        break;
      }

      case "schedule": {
        yield { type: "plan", steps: ["Read your timetable", "Mark cancelled or changed classes"] };
        yield { type: "step", index: 0 };
        const card = yield* tool("timetable.get", "Current academic timetable", () => {
          const result = timetableCard(prompt, CLASSES);
          return { output: result?.kind === "schedule" ? `${result.items.length} sessions` : result?.session.room ?? "Check the day", value: result };
        }, signal);
        yield { type: "step", index: 1 };
        if (!card) {
          yield* say("Which day should I check? Try a weekday and the course code.", signal);
        } else {
          if (card.kind === "class") {
            const c = card.session;
            yield* say(c.status === "cancelled" ? "This class was cancelled." : `${c.courseId.toUpperCase()} starts at ${c.start} in **${c.room}**.`, signal);
          } else {
            const active = card.items.filter(c => c.status !== "cancelled").length;
            const cancelled = card.items.length - active;
            const label = /\btomorrow\b/i.test(prompt) ? "Tomorrow" : /\btoday\b/i.test(prompt) ? "Today" : card.label;
            yield* say(`${label} you have **${active} active class${active === 1 ? "" : "es"}**${cancelled ? ` (${cancelled} cancelled)` : ""}.`, signal);
          }
          yield { type: "card", card };
        }
        break;
      }

      case "campus-info":
      default: {
        // Public-page search first; anything it cannot answer falls through to the usual help reply.
        if (intent === "campus-info" || prompt.trim().length > 8) {
          yield { type: "plan", steps: ["Search public XMUM pages", "Quote the best match"] };
          yield { type: "step", index: 0 };
          const found = yield* toolAsync("search_campus_info", "Public XMUM pages", async () => {
            const res = await fetch("/api/knowledge/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: prompt }), signal }).catch(() => null);
            const value = res?.ok ? ((await res.json()) as SearchResponse) : null;
            return { value, output: !value ? "Search unavailable" : value.coverage === "none" ? "Nothing matched" : `${value.results.length} passages, best: ${value.results[0]?.title}` };
          });
          // Only the early route answers an uncertain match; the catch-all needs a clear one.
          const answer = found && (intent === "campus-info" || found.coverage === "found") ? offlineAnswer(prompt, found) : null;
          if (found && answer) {
            yield { type: "step", index: 1 };
            yield* say(answer, signal);
            yield { type: "card", card: { kind: "sources", search: found, query: prompt } };
            break;
          }
          if (found && intent === "campus-info") {
            const restricted = privateLookup(prompt);
            yield* say(restricted === "wifi"
              ? "I can’t verify the campus Wi-Fi password. I can help you ask the IT Office how to connect."
              : restricted === "contact"
                ? "I can’t provide private contact details. Try your lecturer’s university email."
                : "I could not find that in the public XMUM pages I have.", signal);
            yield { type: "card", card: { kind: "sources", search: found, query: prompt } };
            break;
          }
        }
        yield { type: "plan", steps: ["Understand the request", "Check what I can do"] };
        yield { type: "step", index: 0 };
        await sleep(300, signal);
        yield { type: "step", index: 1 };
        yield* say(`I'm not sure how to help with that yet, ${STUDENT.first}. I can read your **timetable**, **deadlines**, **fees** and **clubs**, find **rooms** on the map, and **draft emails** to the right office. Try one of these:`, signal);
        yield { type: "card", card: { kind: "suggest", prompts: SUGGESTIONS.slice(0, 4) } };
      }
    }
    yield { type: "done" };
  } catch (e) {
    if ((e as DOMException)?.name === "AbortError") { yield { type: "done" }; return; }
    throw e;
  }
}


