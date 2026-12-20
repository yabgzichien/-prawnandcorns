"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import { asMalaysiaIso, tryConfirmStudyPlan, tryRemoveStudySession, type BusyBlock, type StudySession } from "./planning";
import { classBlocksFrom, sanitizeDemoStudySessions, tasksWithGoals } from "./planning-demo";
import { extraHardBlocks } from "./intelligence";
import { applyFixes } from "./updates/apply";
import { isMyIso, type Fix, type PersonalEvent, type Reminder } from "./updates/types";
import { checkBooking, checkCancel, bookingId, sanitizeBookings, sanitizeCancelledBookings, SLOTS, slotWindow, type CancelledLibraryBooking, type LibraryBooking } from "./library/policy";
import { tryUndoLibraryBooking } from "./library/bookings";
import { LIBRARY_ROOM_BY_ID } from "./library/rooms";
import { checkLeave, nextSlipId, sanitizeSlips, slipFrom, MAX_SAVED_SLIPS, type LeaveDraft, type LeaveSlip } from "./leave";
import { reviewMessage, reviewTicketMessage, resolveTicketLocation } from "./communication";
import { addSent, parseSent, SENT_MAIL_KEY } from "./sent-mail";
import { nextTicketId, sanitizeTickets, type AskaDraft, type AskaTicket } from "./aska";
import { applicationFrom, nextApplicationId, sanitizeApplications, MAX_SAVED_APPLICATIONS } from "./events/application";
import { checkApplication, problemsOf } from "./events/checks";
import { hasAnyDecision, parseDecisions } from "./events/decisions";
import { SEEDED_APPLICATIONS, SEEDED_DECISIONS } from "./events/seed";
import { DECISIONS_KEY, type EventApplication, type EventDraft } from "./events/types";
import { useCampus } from "./sync/CampusProvider";
import { DEMO_NOW } from "./time";
import { persistDemoSnapshot } from "./demo-persistence";
import { commitCalendarEntry, readCalendarReceipts, type CalendarReceipt } from "./agent-harness/calendar-receipts";
import { chatHistoryStore, LS_CHATS_KEY, LS_META_KEY } from "./chat-history/storage";
import { checkShortlist, sanitizeShortlist } from "./electives/plan";
import { STUDENT_STREAM } from "./electives/catalogue";
import type { ElectiveShortlist } from "./electives/types";
import { sanitizeGoals, sanitizePreferences } from "./goals/sanitize";
import { DEFAULT_PREFERENCES, type Goal, type Preferences } from "./goals/types";

/** What the student approved on a day-off card. Only the parts they kept ticked are here. */
export type DayOffApproval = { leave: LeaveDraft | null; mails: { to: { name: string; email: string }; subject: string; body: string }[]; fixes: Fix[]; cancelBookingIds: string[] };

import { eventFromDraft, LIMITS, newEntryId, reminderFromDraft, sanitizeTodos, todoFromDraft, upsert, validateDraft, type EntryDraft, type EntryKind, type Todo } from "./plans/entries";
import { DEFAULT_WIDGETS, mergeWidgets, type WidgetId, type WidgetPref } from "./widget-layout";
export { DEFAULT_WIDGETS, mergeWidgets, type WidgetId, type WidgetPref };

export const WIDGET_META: Record<WidgetId, { title: string; aliases: string[] }> = {
  calendar: { title: "Master calendar", aliases: ["master calendar", "calendar", "timeline", "schedule", "timetable", "next class", "up next", "classes", "today", "everything coming up"] },
  alerts: { title: "Class changes", aliases: ["alerts", "changes", "cancellation", "cancellations", "replacement", "notices", "class changes"] },
  attention: { title: "Upcoming", aliases: ["upcoming card", "needs attention", "heads-up", "heads up", "semester", "exams", "exam", "assignments", "assignment", "deadlines", "deadline", "due", "moodle", "homework"] },
  fees: { title: "Fees", aliases: ["finance", "fees", "fee", "payment", "payments", "money", "tuition"] },
  progress: { title: "Degree progress", aliases: ["progress", "degree", "credits", "courses", "core"] },
  clubs: { title: "Clubs & events", aliases: ["clubs", "club", "eca", "events", "activities", "societies"] },
  find: { title: "Find a room", aliases: ["map", "find", "rooms", "room", "campus"] },
  plans: { title: "My plans", aliases: ["plans", "my plans", "study plan", "reminders", "reminder", "bookings", "booking"] },
};

type State = {
  hydrated: boolean;
  widgets: WidgetPref[];
  joined: string[];
  submitted: string[];
  studySessions: StudySession[];
  reminders: Reminder[];
  personalEvents: PersonalEvent[];
  calendarReceipts: CalendarReceipt[] | null;
  /** The student's own to-do list. Saved in this browser only. */
  todos: Todo[];
  /** Library rooms the student has booked. Saved in this browser only. */
  bookings: LibraryBooking[];
  /** Library room bookings recently cancelled in this browser. Saved locally for history queries. */
  cancelledBookings: CancelledLibraryBooking[];
  /** Help desk tickets the student has submitted. Saved in this browser only. */
  tickets: AskaTicket[];
  /** Leave slips the student has confirmed. Saved in this browser only; nothing is sent to a real office. */
  leaveSlips: LeaveSlip[];
  /** Club event applications the student has submitted. Saved in this browser only. */
  eventApplications: EventApplication[];
  /** The general electives the student shortlisted for next semester. Saved in this browser only; not a registration. */
  electives: ElectiveShortlist | null;
  /** What the student wants kept free and how they like to work. Saved in this browser only. */
  preferences: Preferences;
  /** Things the student wants finished by a time, with their planned sessions in studySessions. Saved in this browser only. */
  goals: Goal[];
  /** Set after an approval, until it is undone or replaced. Not saved, so a reload ends it. */
  /** The last approved batch, so one Undo can put it all back. A day off also restores bookings, leave slips and sent mail. */
  lastApply: { id: number; before: Pick<State, "studySessions" | "reminders" | "personalEvents"> & Partial<Pick<State, "bookings" | "cancelledBookings" | "leaveSlips">>; ackIds: string[]; summary: string; sentMail?: string | null } | null;
  /** A prepared help desk ticket waiting for the student to review and submit. Opened from the agent, the help desk or the mail assistant. */
  askaDraft: AskaDraft | null;
  /** A prepared club event application waiting for the student to go through it and submit. Not saved. */
  eventDraft: EventDraft | null;
  agentOpen: boolean;
  agentSeed: { prompt: string; nonce: number } | null;
  toast: { id: number; text: string; undo?: () => void } | null;
};

const initial: State = {
  hydrated: false,
  widgets: DEFAULT_WIDGETS,
  joined: [],
  submitted: [],
  studySessions: [],
  reminders: [],
  personalEvents: [],
  calendarReceipts: [],
  todos: [],
  bookings: [],
  cancelledBookings: [],
  tickets: [],
  leaveSlips: [],
  eventApplications: [],
  electives: null,
  preferences: DEFAULT_PREFERENCES,
  goals: [],
  askaDraft: null,
  eventDraft: null,
  lastApply: null,
  agentOpen: false,
  agentSeed: null,
  toast: null,
};

type Action =
  | { type: "hydrate"; saved: Partial<State> }
  | { type: "widgets"; widgets: WidgetPref[] }
  | { type: "toggleClub"; id: string }
  | { type: "toggleSubmitted"; id: string }
  | { type: "studySessions"; sessions: StudySession[] }
  | { type: "todos"; todos: Todo[] }
  | { type: "verifiedCalendar"; personalEvents: PersonalEvent[]; calendarReceipts: CalendarReceipt[]; lastApply: State["lastApply"] }
  | { type: "plan"; plan: Pick<State, "studySessions" | "reminders" | "personalEvents"> & Partial<Pick<State, "bookings" | "cancelledBookings" | "leaveSlips">>; lastApply: State["lastApply"] }
  | { type: "bookings"; bookings: LibraryBooking[]; cancelledBookings?: CancelledLibraryBooking[] }
  | { type: "tickets"; tickets: AskaTicket[] }
  | { type: "leaveSlips"; slips: LeaveSlip[] }
  | { type: "askaDraft"; draft: AskaDraft | null }
  | { type: "eventApplications"; applications: EventApplication[] }
  | { type: "electives"; shortlist: ElectiveShortlist | null }
  | { type: "preferences"; preferences: Preferences }
  | { type: "goals"; goals: Goal[]; sessions?: StudySession[] }
  | { type: "eventDraft"; draft: EventDraft | null }
  | { type: "removeReminder"; id: string }
  | { type: "removeEvent"; id: string }
  | { type: "agent"; open: boolean; seed?: string }
  | { type: "reset" }
  | { type: "toast"; toast: State["toast"] };

const tooLong = (v: unknown, max: number) => typeof v !== "string" || v.length === 0 || v.length > max;
function sanitizeReminders(raw: unknown): Reminder[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is Reminder => !!r && typeof r === "object" && !tooLong((r as Reminder).id, 150) && !tooLong((r as Reminder).title, 120) && isMyIso((r as Reminder).at)).slice(0, LIMITS.reminders);
}
function sanitizeEvents(raw: unknown): PersonalEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((e): e is PersonalEvent => !!e && typeof e === "object" && !tooLong((e as PersonalEvent).id, 150) && !tooLong((e as PersonalEvent).title, 120) && isMyIso((e as PersonalEvent).start) && isMyIso((e as PersonalEvent).end)).slice(0, LIMITS.events);
}

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "hydrate": return { ...s, ...a.saved, widgets: mergeWidgets(a.saved.widgets), studySessions: sanitizeDemoStudySessions(a.saved.studySessions), reminders: sanitizeReminders(a.saved.reminders), personalEvents: sanitizeEvents(a.saved.personalEvents), calendarReceipts: readCalendarReceipts(a.saved.calendarReceipts), todos: sanitizeTodos(a.saved.todos), bookings: sanitizeBookings(a.saved.bookings), cancelledBookings: sanitizeCancelledBookings(a.saved.cancelledBookings), tickets: sanitizeTickets(a.saved.tickets), leaveSlips: sanitizeSlips(a.saved.leaveSlips), eventApplications: sanitizeApplications(a.saved.eventApplications), electives: sanitizeShortlist(a.saved.electives), preferences: sanitizePreferences(a.saved.preferences), goals: sanitizeGoals(a.saved.goals), lastApply: null, hydrated: true };
    case "widgets": return { ...s, widgets: mergeWidgets(a.widgets) };
    case "toggleClub": return { ...s, joined: s.joined.includes(a.id) ? s.joined.filter((x) => x !== a.id) : [...s.joined, a.id] };
    case "toggleSubmitted": return { ...s, submitted: s.submitted.includes(a.id) ? s.submitted.filter((x) => x !== a.id) : [...s.submitted, a.id] };
    case "studySessions": return { ...s, studySessions: a.sessions };
    case "todos": return { ...s, todos: a.todos };
    case "verifiedCalendar": return { ...s, personalEvents: a.personalEvents, calendarReceipts: a.calendarReceipts, lastApply: a.lastApply };
    case "plan": return { ...s, ...a.plan, lastApply: a.lastApply };
    case "bookings": return { ...s, bookings: a.bookings, ...(a.cancelledBookings !== undefined ? { cancelledBookings: a.cancelledBookings } : {}) };
    case "tickets": return { ...s, tickets: a.tickets };
    case "leaveSlips": return { ...s, leaveSlips: a.slips };
    // one sheet at a time: opening the ticket form puts the assistant away, and its messages are still there afterwards
    case "eventApplications": return { ...s, eventApplications: a.applications };
    case "electives": return { ...s, electives: a.shortlist };
    case "preferences": return { ...s, preferences: a.preferences };
    case "goals": return { ...s, goals: a.goals, ...(a.sessions ? { studySessions: a.sessions } : {}) };
    case "eventDraft": return { ...s, eventDraft: a.draft, agentOpen: a.draft ? false : s.agentOpen };
    case "askaDraft": return { ...s, askaDraft: a.draft, agentOpen: a.draft ? false : s.agentOpen };
    case "removeReminder": return { ...s, reminders: s.reminders.filter((r) => r.id !== a.id) };
    case "removeEvent": return { ...s, personalEvents: s.personalEvents.filter((e) => e.id !== a.id) };
    case "agent": return { ...s, agentOpen: a.open, agentSeed: a.seed ? { prompt: a.seed, nonce: Date.now() } : a.open ? s.agentSeed : null };
    case "reset": return { ...initial, hydrated: true, agentOpen: s.agentOpen };
    case "toast": return { ...s, toast: a.toast };
  }
}

const KEY = "xmum-compass:v1";

export function readSavedBookings() {
  try {
    return sanitizeBookings(JSON.parse(localStorage.getItem(KEY) ?? "{}").bookings);
  } catch {
    return undefined;
  }
}
type Persisted = Pick<State, "widgets" | "joined" | "submitted" | "studySessions" | "reminders" | "personalEvents" | "calendarReceipts" | "todos" | "bookings" | "cancelledBookings" | "tickets" | "leaveSlips" | "eventApplications" | "electives" | "preferences" | "goals">;

/** One place decides what is saved, so a new kind of saved data cannot be forgotten by one of the save paths. */
const persistedOf = (s: State, over: Partial<Persisted> = {}): Persisted => ({
  widgets: s.widgets, joined: s.joined, submitted: s.submitted,
  studySessions: s.studySessions, reminders: s.reminders, personalEvents: s.personalEvents, calendarReceipts: s.calendarReceipts, todos: s.todos, bookings: s.bookings, cancelledBookings: s.cancelledBookings, tickets: s.tickets, leaveSlips: s.leaveSlips, eventApplications: s.eventApplications, electives: s.electives, preferences: s.preferences, goals: s.goals, ...over,
});

type Ctx = State & {
  setWidgets: (w: WidgetPref[]) => void;
  toggleClub: (id: string) => void;
  toggleSubmitted: (id: string) => void;
  confirmStudyPlan: (sessions: StudySession[], blocked: BusyBlock[]) => { ok: boolean; error?: string };
  /** Removes one saved study session, saves in this browser first, and offers an Undo. Like deleteEntry, it says so in a toast if the save fails. */
  removeStudySession: (id: string) => void;
  /** Books a library room for the student, if the rules allow. Saved in this browser only, with an Undo. */
  bookLibraryRoom: (roomId: string, date: string, slot: number, people?: number, replace?: LibraryBooking, studySessionId?: string) => { ok: true; booking: LibraryBooking } | { ok: false; error: string };
  /** Cancels a booking, if it is not more than 15 minutes into its slot. */
  cancelLibraryBooking: (id: string) => { ok: true } | { ok: false; error: string };
  /** Saves a help desk ticket the student has reviewed and submitted. Nothing is sent to a real help desk. */
  openAskaTicket: (draft: AskaDraft) => void;
  closeAskaTicket: () => void;
  submitAskaTicket: (draft: AskaDraft) => { ok: true; ticket: AskaTicket } | { ok: false; error: string };
  submitLeaveSlip: (draft: LeaveDraft) => { ok: true; slip: LeaveSlip } | { ok: false; error: string };
  /** Opens the club event application with a prepared draft, or an empty one. Saves nothing. */
  openEventApplication: (draft: EventDraft) => void;
  closeEventApplication: () => void;
  /** Saves a reviewed club event application. Blocked while a check finds a problem. Nothing is sent to a real office. */
  submitEventApplication: (draft: EventDraft) => { ok: true; application: EventApplication } | { ok: false; error: string };
  /** Takes back an application no office has answered yet. */
  withdrawEventApplication: (id: string) => { ok: true } | { ok: false; error: string };
  /** Saves the elective shortlist after checking it again. Blocked by a clash, a full course or an unreadable time. Not a registration. */
  saveElectives: (codes: string[], target: number) => { ok: true } | { ok: false; error: string };
  clearElectives: () => void;
  /** Saves what the student wants kept free and how they like to work. Saved in this browser only, with an Undo. */
  savePreferences: (prefs: Preferences, summary?: string) => { ok: true } | { ok: false; error: string };
  /** Saves a goal and its planned sessions together after the same checks the weekly plan uses. One Undo takes both back. */
  confirmGoalPlan: (goal: Goal, sessions: StudySession[]) => { ok: true } | { ok: false; error: string };
  /** Removes a goal and every study session planned for it, with an Undo. */
  removeGoal: (id: string) => void;
  removeReminder: (id: string) => void;
  removeEvent: (id: string) => void;
  /** Adds or edits a calendar event, reminder or to-do the student wrote. Checks it first, saves in this browser only, and offers an Undo. */
  saveEntry: (draft: EntryDraft) => { ok: true; id: string; summary: string } | { ok: false; error: string };
  saveAgentCalendarEntry: (draft: EntryDraft, actionId: string) => { ok: true; id: string; summary: string } | { ok: false; error: string };
  /** Removes an event, reminder or to-do the student wrote, with an Undo. */
  deleteEntry: (kind: EntryKind, id: string) => void;
  setTodoDone: (id: string, done: boolean) => void;
  /** Saves approved fixes to the student's own plan, with one undo step for the whole batch. */
  applyUpdates: (fixes: Fix[]) => { ok: true; summary: string; applyId: number } | { ok: false; error: string };
  undoLastApply: () => boolean;
  /** Files a sick day in one step: the leave slip, the lecturer emails (saved as sent in this browser), study-session moves and library cancellations. All or nothing, with one Undo. */
  applyDayOff: (input: DayOffApproval) => { ok: true; summary: string; applyId: number } | { ok: false; error: string };
  /** Saves an event the student chose to go to. Only called from a button press, with Undo in the toast. */
  addPersonalEvent: (ev: PersonalEvent) => { ok: true } | { ok: false; error: string };
  openAgent: (seed?: string) => void;
  closeAgent: () => void;
  showToast: (text: string, undo?: () => void) => void;
  resetDemo: () => void;
};

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const toastId = useRef(0);
  const applySeq = useRef(0);
  const campus = useCampus();
  const router = useRouter();
  const latest = useRef({ state, campus });
  useEffect(() => { latest.current = { state, campus }; });

  // A reload keeps the assistant open. Kept per browser tab, so a new visit still starts closed.
  const openRestored = useRef(false);
  useEffect(() => {
    try {
      if (openRestored.current) window.sessionStorage.setItem("compass:agent-open", state.agentOpen ? "1" : "0");
      else if (window.sessionStorage.getItem("compass:agent-open") === "1") dispatch({ type: "agent", open: true });
    } catch {}
    openRestored.current = true;
  }, [state.agentOpen]);

  // hydrate from localStorage once (always wrapped: storage can be blocked or throw)
  useEffect(() => {
    let saved: Partial<Persisted> = {};
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw) as Partial<Persisted>;
    } catch {}
    dispatch({ type: "hydrate", saved });
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    persistDemoSnapshot(() => localStorage, KEY, persistedOf(state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.hydrated, state.widgets, state.joined, state.submitted, state.studySessions, state.reminders, state.personalEvents, state.calendarReceipts, state.todos, state.bookings, state.cancelledBookings, state.tickets, state.leaveSlips, state.eventApplications, state.electives, state.preferences, state.goals]);

  useEffect(() => {
    if (!state.toast) return;
    const t = setTimeout(() => dispatch({ type: "toast", toast: null }), 5200);
    return () => clearTimeout(t);
  }, [state.toast]);

  const showToast = useCallback((text: string, undo?: () => void) => {
    dispatch({ type: "toast", toast: { id: ++toastId.current, text, undo } });
  }, []);

  /** Puts the plan back as it was before an approval. Works from the latest state, so a toast button never goes stale. */
  const undoApply = useCallback((applyId?: number): boolean => {
    const { state: s, campus: c } = latest.current;
    const last = s.lastApply;
    if (!last || (applyId !== undefined && last.id !== applyId)) return false;
    const snapshot = persistedOf(s, last.before);
    if (!persistDemoSnapshot(() => localStorage, KEY, snapshot)) return false;
    if (last.sentMail !== undefined) {
      try {
        if (last.sentMail === null) localStorage.removeItem(SENT_MAIL_KEY); else localStorage.setItem(SENT_MAIL_KEY, last.sentMail);
        window.dispatchEvent(new Event("compass:scenario-changed"));
      } catch { /* the plan is already back; a sent-mail copy that stays only shows as sent in the demo */ }
    }
    dispatch({ type: "plan", plan: last.before, lastApply: null });
    c.unacknowledge(last.ackIds);
    showToast(`Undone: ${last.summary}`);
    return true;
  }, [showToast]);

  const value = useMemo<Ctx>(() => ({
    ...state,
    setWidgets: (widgets) => dispatch({ type: "widgets", widgets }),
    toggleClub: (id) => dispatch({ type: "toggleClub", id }),
    toggleSubmitted: (id) => dispatch({ type: "toggleSubmitted", id }),
    confirmStudyPlan: (sessions, blocked) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const result = tryConfirmStudyPlan(sessions, state.studySessions, tasksWithGoals(campus.data.assignments, state.goals, state.submitted), classBlocksFrom(campus.data.classes), blocked, asMalaysiaIso(DEMO_NOW.getTime()));
      if (result.ok) {
        const snapshot = persistedOf(state, { studySessions: result.sessions });
        if (!persistDemoSnapshot(() => localStorage, KEY, snapshot)) {
          return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
        }
        dispatch({ type: "studySessions", sessions: result.sessions });
      }
      return result;
    },
    savePreferences: (prefs, summary) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const next = sanitizePreferences(prefs);
      const before = state.preferences;
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { preferences: next }))) return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      dispatch({ type: "preferences", preferences: next });
      showToast(summary ?? "Routine saved in this browser", () => {
        if (persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { preferences: before }))) dispatch({ type: "preferences", preferences: before });
      });
      return { ok: true };
    },
    confirmGoalPlan: (goal, sessions) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const [cleanGoal] = sanitizeGoals([goal]);
      if (!cleanGoal) return { ok: false, error: "This goal is not valid. Check the title, deadline and time needed." };
      if (state.goals.length >= 20 && !state.goals.some((g) => g.id === cleanGoal.id)) return { ok: false, error: "You have 20 goals saved. Remove one first." };
      if (sessions.some((s) => s.taskId !== cleanGoal.id)) return { ok: false, error: "Every session must belong to this goal." };
      const others = state.studySessions.filter((s) => s.taskId !== cleanGoal.id);
      const goals = [...state.goals.filter((g) => g.id !== cleanGoal.id), cleanGoal];
      const result = tryConfirmStudyPlan(sessions, others, tasksWithGoals(campus.data.assignments, goals, state.submitted), classBlocksFrom(campus.data.classes), [], asMalaysiaIso(DEMO_NOW.getTime()), { maxProposed: 12 });
      if (!result.ok) return result;
      const before = { goals: state.goals, studySessions: state.studySessions };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { goals, studySessions: result.sessions }))) return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      dispatch({ type: "goals", goals, sessions: result.sessions });
      showToast(`Saved ${sessions.length} study session${sessions.length === 1 ? "" : "s"} for "${cleanGoal.title}" in this browser`, () => {
        if (persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, before))) dispatch({ type: "goals", goals: before.goals, sessions: before.studySessions });
      });
      return { ok: true };
    },
    removeGoal: (id) => {
      const before = { goals: state.goals, studySessions: state.studySessions };
      const after = { goals: state.goals.filter((g) => g.id !== id), studySessions: state.studySessions.filter((s) => s.taskId !== id) };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, after))) { showToast("Could not remove it: this browser would not save the change."); return; }
      dispatch({ type: "goals", goals: after.goals, sessions: after.studySessions });
      showToast("Goal and its study sessions removed", () => {
        if (persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, before))) dispatch({ type: "goals", goals: before.goals, sessions: before.studySessions });
      });
    },
    removeStudySession: (id) => {
      // Same steps as deleteEntry for a calendar entry: save first, then one Undo step that puts the plan back.
      const removal = tryRemoveStudySession(state.studySessions, id);
      if (!removal.ok) { showToast(removal.error); return; }
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      const plan = { ...before, studySessions: removal.sessions };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, plan))) { showToast("Unable to save in this browser, so nothing was removed."); return; }
      const applyId = ++applySeq.current;
      const summary = `Removed study session: ${removal.removed.title}`;
      dispatch({ type: "plan", plan, lastApply: { id: applyId, before, ackIds: [], summary } });
      showToast(summary, () => { undoApply(applyId); });
    },
    bookLibraryRoom: (roomId, date, slot, people, replace, studySessionId) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const now = new Date();
      const previous = state.bookings.find(b => b.id === replace?.id);
      if (replace) {
        if (!previous || previous.bookedAt !== replace.bookedAt || previous.date !== date ||
            previous.slot !== slot || previous.roomId === roomId || !checkCancel(previous, now).ok) {
          return { ok: false, error: "The original booking cannot be changed. No changes saved." };
        }
        // A second tab may have changed the saved bookings during spoken approval.
        const saved = readSavedBookings();
        if (!saved || JSON.stringify(saved) !== JSON.stringify(sanitizeBookings(state.bookings))) {
          return { ok: false, error: "Could not verify the current bookings. Refresh before switching rooms." };
        }
      }
      const others = state.bookings.filter(b => b.id !== replace?.id);
      const check = checkBooking({ roomId, date, slot, people }, others, now);
      if (!check.ok) return check;
      const booking: LibraryBooking = { id: bookingId(roomId, date, slot), roomId, date, slot, ...(people !== undefined ? { people } : {}), bookedAt: now.toISOString() };
      const linked = studySessionId ?? previous?.studySessionId;
      const times = slotWindow(date, slot);
      if (linked && state.studySessions.some(s => s.id === linked && s.start === times.start && s.end === times.end)) {
        booking.studySessionId = linked;
      }
      const next = [...others, booking];
      const nextCancelled = state.cancelledBookings.filter((b) => b.id !== booking.id);
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { bookings: next, cancelledBookings: nextCancelled }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "bookings", bookings: next, cancelledBookings: nextCancelled });
      const room = LIBRARY_ROOM_BY_ID[roomId];
      if (previous) {
        showToast("Changed " + previous.roomId + " to " + roomId + ". Saved in this browser.");
        return { ok: true, booking };
      }
      showToast(`Booked ${room.name}, ${SLOTS[slot].start} to ${SLOTS[slot].end}. Saved in this browser.`, () => {
        const undone = tryUndoLibraryBooking({
          booking,
          currentBookings: latest.current.state.bookings,
          currentCancelled: latest.current.state.cancelledBookings,
          cancelledAt: new Date().toISOString(),
          persist: (nextBookings, nextCancelled) =>
            persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { bookings: nextBookings, cancelledBookings: nextCancelled })),
        });
        if (!undone.ok) {
          showToast(undone.error);
          return;
        }
        dispatch({ type: "bookings", bookings: undone.bookings, cancelledBookings: undone.cancelledBookings });
        showToast("Booking removed.");
      });
      return { ok: true, booking };
    },
    cancelLibraryBooking: (id) => {
      const booking = state.bookings.find((b) => b.id === id);
      if (!booking) return { ok: false, error: "That booking is no longer saved." };
      const check = checkCancel(booking);
      if (!check.ok) return check;
      const next = state.bookings.filter((b) => b.id !== id);
      const nextCancelled = [{ ...booking, cancelledAt: new Date().toISOString() }, ...state.cancelledBookings.filter((b) => b.id !== id)].slice(0, 6);
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { bookings: next, cancelledBookings: nextCancelled }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "bookings", bookings: next, cancelledBookings: nextCancelled });
      showToast(`Cancelled ${LIBRARY_ROOM_BY_ID[booking.roomId].name}. The slot is free for others.`);
      return { ok: true };
    },
    openAskaTicket: (draft) => dispatch({ type: "askaDraft", draft }),
    closeAskaTicket: () => dispatch({ type: "askaDraft", draft: null }),
    submitAskaTicket: (draft) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      if (state.tickets.length >= 10) return { ok: false, error: "You already have 10 tickets saved. Reset the demo to start again." };
      if (!draft.title.trim() || !draft.description.trim()) return { ok: false, error: "A ticket needs a title and a description." };
      if (!draft.block || !draft.room.trim()) return { ok: false, error: "Add your block and room number so a technician knows where to go." };
      const description = resolveTicketLocation(draft.description, draft.block, draft.room);
      const issue = reviewTicketMessage(draft.title, description, draft.block, draft.room)[0];
      if (issue || description.length > 900) return { ok: false, error: issue ?? "Keep the ticket under 900 characters." };
      const ticket: AskaTicket = { ...draft, title: draft.title.trim().slice(0, 100), description: description.trim(), room: draft.room.trim().toUpperCase().slice(0, 6), id: nextTicketId(state.tickets), submittedAt: asMalaysiaIso(DEMO_NOW.getTime()) };
      const next = [...state.tickets, ticket];
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { tickets: next }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "tickets", tickets: next });
      showToast(`Ticket ${ticket.id} saved in this browser. This demo sends nothing to a real help desk.`);
      return { ok: true, ticket };
    },
    submitLeaveSlip: (draft) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      if (state.leaveSlips.length >= MAX_SAVED_SLIPS) return { ok: false, error: `You already have ${MAX_SAVED_SLIPS} leave slips saved. Reset the demo to start again.` };
      // checked again here, whatever the form showed
      const problems = checkLeave(draft, DEMO_NOW);
      if (problems.length > 0) return { ok: false, error: problems[0].message };
      const slip = slipFrom(draft, nextSlipId(state.leaveSlips), asMalaysiaIso(DEMO_NOW.getTime()));
      const next = [...state.leaveSlips, slip];
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { leaveSlips: next }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "leaveSlips", slips: next });
      showToast(`Leave slip ${slip.id} saved in this browser. This demo sends nothing to a real office.`);
      return { ok: true, slip };
    },
    openEventApplication: (draft) => dispatch({ type: "eventDraft", draft }),
    closeEventApplication: () => dispatch({ type: "eventDraft", draft: null }),
    submitEventApplication: (draft) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      if (state.eventApplications.length >= MAX_SAVED_APPLICATIONS) return { ok: false, error: `You already have ${MAX_SAVED_APPLICATIONS} applications saved. Withdraw one or reset the demo to start again.` };
      let decisions = SEEDED_DECISIONS;
      try { decisions = { ...SEEDED_DECISIONS, ...parseDecisions(localStorage.getItem(DECISIONS_KEY) ?? "{}") }; } catch {}
      // checked again here, whatever the form showed, so a draft that skipped a step cannot be saved with a problem in it
      const problems = problemsOf(checkApplication(draft, [...SEEDED_APPLICATIONS, ...state.eventApplications], decisions, DEMO_NOW));
      if (problems.length > 0) return { ok: false, error: problems[0].message };
      const application = applicationFrom(draft, nextApplicationId([...state.eventApplications], decisions), asMalaysiaIso(DEMO_NOW.getTime()));
      const next = [...state.eventApplications, application];
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { eventApplications: next }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "eventApplications", applications: next });
      showToast(`Application ${application.id} saved in this browser. This demo sends nothing to a real office.`);
      return { ok: true, application };
    },
    withdrawEventApplication: (id) => {
      const app = state.eventApplications.find((a) => a.id === id);
      if (!app) return { ok: false, error: "That application is no longer saved." };
      let decisions = {};
      try { decisions = parseDecisions(localStorage.getItem(DECISIONS_KEY) ?? "{}"); } catch {}
      if (hasAnyDecision(app, decisions)) return { ok: false, error: "An office has already answered part of this application, so it can no longer be withdrawn here." };
      const next = state.eventApplications.filter((a) => a.id !== id);
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { eventApplications: next }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "eventApplications", applications: next });
      showToast(`Application ${id} withdrawn.`, () => {
        const back = [...latest.current.state.eventApplications, app].sort((x, y) => x.id.localeCompare(y.id));
        persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { eventApplications: back }));
        dispatch({ type: "eventApplications", applications: back });
        showToast(`Application ${id} is back.`);
      });
      return { ok: true };
    },
    saveElectives: (codes, target) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const check = checkShortlist(codes, STUDENT_STREAM, target);
      if (!check.ok) return { ok: false, error: check.problems[0] };
      const before = state.electives;
      const shortlist: ElectiveShortlist = { codes: [...codes], target, savedAt: asMalaysiaIso(DEMO_NOW.getTime()) };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { electives: shortlist }))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      dispatch({ type: "electives", shortlist });
      showToast(`Shortlist saved in this browser: ${codes.join(", ")}. You still need to register in the AC system.`, () => {
        persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { electives: before }));
        dispatch({ type: "electives", shortlist: before });
        showToast(before ? "Previous shortlist restored." : "Shortlist removed.");
      });
      return { ok: true };
    },
    clearElectives: () => {
      persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { electives: null }));
      dispatch({ type: "electives", shortlist: null });
    },
    removeReminder: (id) => dispatch({ type: "removeReminder", id }),
    removeEvent: (id) => dispatch({ type: "removeEvent", id }),
    saveAgentCalendarEntry: (draft, actionId) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const r = commitCalendarEntry(() => localStorage, KEY, state, persistedOf(state), actionId, draft);
      if (!r.ok) return r;
      const summary = `Added calendar entry: ${r.receipt.entry.title}`;
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      const applyId = ++applySeq.current;
      dispatch({ type: "verifiedCalendar", personalEvents: r.personalEvents, calendarReceipts: r.calendarReceipts,
        lastApply: r.reused ? state.lastApply : { id: applyId, before, ackIds: [], summary } });
      if (!r.reused) showToast(summary, () => { undoApply(applyId); });
      return { ok: true, id: r.receipt.entry.id, summary };
    },
    saveEntry: (draft) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const problem = validateDraft(draft);
      if (problem) return { ok: false, error: problem };
      const editing = !!draft.id;
      const id = draft.id ?? newEntryId(draft.kind, `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`);
      const title = draft.title.trim();
      const failed = { ok: false as const, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      if (draft.kind === "todo") {
        if (!editing && state.todos.length >= LIMITS.todos) return { ok: false, error: `Your to-do list is full (${LIMITS.todos}). Remove one first.` };
        const prev = state.todos;
        const next = upsert(prev, todoFromDraft(draft, id, prev.find((t) => t.id === id)?.done ?? false));
        if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { todos: next }))) return failed;
        dispatch({ type: "todos", todos: next });
        const summary = `${editing ? "Updated" : "Added"} to-do: ${title}`;
        showToast(summary, () => {
          if (persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { todos: prev }))) { dispatch({ type: "todos", todos: prev }); showToast(`Undone: ${summary}`); }
        });
        return { ok: true, id, summary };
      }
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      let plan = before;
      if (draft.kind === "event") {
        if (!editing && state.personalEvents.length >= LIMITS.events) return { ok: false, error: `Your calendar is full (${LIMITS.events} entries). Remove one first.` };
        plan = { ...before, personalEvents: upsert(state.personalEvents, eventFromDraft(draft, id)) };
      } else {
        if (!editing && state.reminders.length >= LIMITS.reminders) return { ok: false, error: `You already have ${LIMITS.reminders} reminders. Remove one first.` };
        plan = { ...before, reminders: upsert(state.reminders, reminderFromDraft(draft, id, state.reminders.find((r) => r.id === id))) };
      }
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, plan))) return failed;
      const applyId = ++applySeq.current;
      const summary = `${editing ? "Updated" : "Added"} ${draft.kind === "event" ? "calendar entry" : "reminder"}: ${title}`;
      dispatch({ type: "plan", plan, lastApply: { id: applyId, before, ackIds: [], summary } });
      showToast(summary, () => { undoApply(applyId); });
      return { ok: true, id, summary };
    },
    deleteEntry: (kind, id) => {
      if (kind === "todo") {
        const prev = state.todos;
        const gone = prev.find((t) => t.id === id);
        if (!gone) return;
        const next = prev.filter((t) => t.id !== id);
        if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { todos: next }))) { showToast("Unable to save in this browser, so nothing was removed."); return; }
        dispatch({ type: "todos", todos: next });
        const summary = `Removed to-do: ${gone.title}`;
        showToast(summary, () => {
          if (persistDemoSnapshot(() => localStorage, KEY, persistedOf(latest.current.state, { todos: prev }))) { dispatch({ type: "todos", todos: prev }); showToast(`Undone: ${summary}`); }
        });
        return;
      }
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      const title = (kind === "event" ? state.personalEvents.find((e) => e.id === id)?.title : state.reminders.find((r) => r.id === id)?.title);
      if (title === undefined) return;
      const plan = kind === "event" ? { ...before, personalEvents: before.personalEvents.filter((e) => e.id !== id) } : { ...before, reminders: before.reminders.filter((r) => r.id !== id) };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, plan))) { showToast("Unable to save in this browser, so nothing was removed."); return; }
      const applyId = ++applySeq.current;
      const summary = `Removed ${kind === "event" ? "calendar entry" : "reminder"}: ${title}`;
      dispatch({ type: "plan", plan, lastApply: { id: applyId, before, ackIds: [], summary } });
      showToast(summary, () => { undoApply(applyId); });
    },
    setTodoDone: (id, done) => {
      const next = state.todos.map((t) => (t.id === id ? { ...t, done } : t));
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, { todos: next }))) { showToast("Unable to save in this browser, so the tick was not kept."); return; }
      dispatch({ type: "todos", todos: next });
    },
    applyUpdates: (fixes) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      const result = applyFixes(before, fixes, {
        now: asMalaysiaIso(DEMO_NOW.getTime()),
        tasks: tasksWithGoals(campus.data.assignments, state.goals, state.submitted),
        classBlocks: [...classBlocksFrom(campus.data.classes), ...extraHardBlocks(state.bookings)],
        changeIds: new Set(campus.changes.map((c) => c.id)),
      });
      if (!result.ok) return result;
      const snapshot = persistedOf(state, result.plan);
      if (!persistDemoSnapshot(() => localStorage, KEY, snapshot)) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      const applyId = ++applySeq.current;
      dispatch({ type: "plan", plan: result.plan, lastApply: { id: applyId, before, ackIds: result.ackIds, summary: result.summary } });
      campus.acknowledge(result.ackIds);
      showToast(result.summary, () => { undoApply(applyId); });
      return { ok: true, summary: result.summary, applyId };
    },
    undoLastApply: () => undoApply(),
    applyDayOff: (input) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents, bookings: state.bookings, cancelledBookings: state.cancelledBookings, leaveSlips: state.leaveSlips };
      const done: string[] = [];
      // leave slip: the same checks as the leave form
      let leaveSlips = state.leaveSlips;
      if (input.leave) {
        if (state.leaveSlips.length >= MAX_SAVED_SLIPS) return { ok: false, error: `You already have ${MAX_SAVED_SLIPS} leave slips saved. Reset the demo to start again.` };
        const problems = checkLeave(input.leave, DEMO_NOW);
        if (problems.length > 0) return { ok: false, error: problems[0].message };
        const slip = slipFrom(input.leave, nextSlipId(state.leaveSlips), asMalaysiaIso(DEMO_NOW.getTime()));
        leaveSlips = [...state.leaveSlips, slip];
        done.push(`leave slip ${slip.id}`);
      }
      // library bookings: each must still be saved and still cancellable
      let bookings = state.bookings;
      let cancelledBookings = state.cancelledBookings;
      for (const id of input.cancelBookingIds) {
        const booking = bookings.find((b) => b.id === id);
        if (!booking) return { ok: false, error: "A library booking on the card is no longer saved. Ask again for a fresh plan." };
        const check = checkCancel(booking);
        if (!check.ok) return check;
        bookings = bookings.filter((b) => b.id !== id);
        cancelledBookings = [{ ...booking, cancelledAt: new Date().toISOString() }, ...cancelledBookings.filter((b) => b.id !== id)].slice(0, 6);
      }
      if (input.cancelBookingIds.length) done.push(`${input.cancelBookingIds.length} library ${input.cancelBookingIds.length === 1 ? "booking" : "bookings"} cancelled`);
      // study sessions: checked by the same code as every other approval, with the cancelled bookings no longer blocking
      let plan: Pick<State, "studySessions" | "reminders" | "personalEvents"> = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      if (input.fixes.length) {
        const result = applyFixes(plan, input.fixes, {
          now: asMalaysiaIso(DEMO_NOW.getTime()),
          tasks: tasksWithGoals(campus.data.assignments, state.goals, state.submitted),
          classBlocks: [...classBlocksFrom(campus.data.classes), ...extraHardBlocks(bookings)],
          changeIds: new Set(campus.changes.map((c) => c.id)),
        });
        if (!result.ok) return result;
        plan = result.plan;
        done.push(`${input.fixes.length} study ${input.fixes.length === 1 ? "session" : "sessions"} updated`);
      }
      // emails: saved as sent in this browser only, like the Send button
      let sentMail: string | null | undefined;
      let nextSent: string | null = null;
      if (input.mails.length) {
        for (const m of input.mails) { const issue = reviewMessage(m.subject, m.body)[0]; if (issue) return { ok: false, error: issue }; }
        try { sentMail = localStorage.getItem(SENT_MAIL_KEY); } catch { return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." }; }
        const now = new Date().toISOString();
        nextSent = JSON.stringify(input.mails.reduce((list, m) => addSent(list, { to: m.to, subject: m.subject, body: m.body }, now), parseSent(sentMail ?? "[]")));
        done.push(`${input.mails.length} ${input.mails.length === 1 ? "email" : "emails"} sent in the demo`);
      }
      if (!done.length) return { ok: false, error: "Tick at least one thing to approve." };
      const after = { ...plan, bookings, cancelledBookings, leaveSlips };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, after))) {
        return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
      }
      if (nextSent !== null) {
        try { localStorage.setItem(SENT_MAIL_KEY, nextSent); window.dispatchEvent(new Event("compass:scenario-changed")); }
        catch {
          persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, before));
          return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled and space is available, then try again." };
        }
      }
      const summary = `Day off saved: ${done.join(", ")}.`;
      const applyId = ++applySeq.current;
      dispatch({ type: "plan", plan: after, lastApply: { id: applyId, before, ackIds: [], summary, ...(sentMail !== undefined ? { sentMail } : {}) } });
      showToast(summary, () => { undoApply(applyId); });
      return { ok: true, summary, applyId };
    },
    addPersonalEvent: (ev) => {
      if (!state.hydrated) return { ok: false, error: "Demo is still loading. Please try again." };
      if (!isMyIso(ev.start) || !isMyIso(ev.end) || ev.end <= ev.start || !ev.title.trim()) return { ok: false, error: "Add a title, a date and a time first." };
      if (state.personalEvents.some((p) => p.id === ev.id)) return { ok: false, error: "This event is already in your plans." };
      if (state.personalEvents.length >= 30) return { ok: false, error: "Your plans are full. Remove one from Home first." };
      const before = { studySessions: state.studySessions, reminders: state.reminders, personalEvents: state.personalEvents };
      const plan = { ...before, personalEvents: [...state.personalEvents, { ...ev, title: ev.title.trim().slice(0, 120), place: ev.place?.slice(0, 60) }] };
      if (!persistDemoSnapshot(() => localStorage, KEY, persistedOf(state, plan))) return { ok: false, error: "Unable to save in this browser. Check that site storage is enabled, then try again." };
      const applyId = ++applySeq.current;
      const summary = `Added ${ev.title.trim()} to your plans`;
      dispatch({ type: "plan", plan, lastApply: { id: applyId, before, ackIds: [], summary } });
      showToast(summary, () => { undoApply(applyId); });
      return { ok: true };
    },
    openAgent: (seed) => dispatch({ type: "agent", open: true, seed }),
    closeAgent: () => dispatch({ type: "agent", open: false }),
    showToast,
    resetDemo: () => {
      try {
        localStorage.removeItem(KEY);
        localStorage.removeItem("compass:time-alerts-seen:v1");
        localStorage.removeItem("compass:assignment-watch:v1");
        localStorage.removeItem("compass:habits:v1");
        localStorage.removeItem(LS_CHATS_KEY);
        localStorage.removeItem(LS_META_KEY);
        void chatHistoryStore.clearProfile();
        window.dispatchEvent(new Event("compass:time-alerts-seen"));
        window.dispatchEvent(new Event("compass:reset"));
      } catch {}
      campus.resetAll();
      dispatch({ type: "reset" });
      showToast("Demo reset to its starting state");
      // the welcome flow only shows on Today, so a reset anywhere else goes back there to start again
      if (window.location.pathname !== "/") router.push("/");
    },
  }), [state, showToast, campus, undoApply, router]);

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}
