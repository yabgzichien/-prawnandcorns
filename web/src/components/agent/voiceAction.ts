import type { AgentCard } from "@/lib/agent";
import type { useApp } from "@/lib/state";
import type { useAgentSources } from "./useAgentSources";
import { goalFromReading } from "@/lib/goals/request";
import { planGoal } from "@/lib/goals/plan";
import { describeFix } from "@/lib/updates/validate";
import { validDestination } from "@/lib/workspace-task";
import { resolveWalkStop, routeWalk, type WalkDestination } from "@/lib/navigation/route";
import { DEMO_NOW, dateShort, dayShort } from "@/lib/time";
import type { RoomOption } from "@/lib/library/search";
import { SLOTS, type LibraryBooking } from "@/lib/library/policy";
import { bookAvailableRoom } from "@/lib/library/book-available";

import { emailQuestions, reviewMessage } from "@/lib/communication";
import type { useSentMail } from "@/components/mail/SendEmail";
import { checkEventFit } from "@/lib/eventfit/check";
import { eventDetails } from "./EventFitCard";

import { roomConflicts, scheduleChanged } from "@/lib/library/overlap";
import type { TimelineItem } from "@/lib/calendar/timeline";

type App = ReturnType<typeof useApp>;
type Result = { ok: boolean; booking?: LibraryBooking; error?: string; summary?: string; id?: string };
type Execution = { mail: () => ReturnType<typeof useSentMail>; app: () => App; signal?: AbortSignal };
export type VoiceAction = {
  card: AgentCard;
  booking?: RoomOption;
  summary: string;
  execute: (context: Execution) => Result | Promise<Result>;
};

const times = (sessions: { start: string; end: string }[]) =>
  sessions.map(s => s.start.slice(0, 16).replace("T", " ") + " to " + s.end.slice(11, 16)).join(", ");

/** Viewing a map is separate from actions that can save or send data. */
export function voiceMapPreview(card: Extract<AgentCard, { kind: "room" }>) {
  const to = validDestination(card.room.code) ? card.room.code : card.place.id;
  const destination = resolveWalkStop(to);
  if (!card.navigate && !card.from) return { to, feedback: "Showing " + card.place.name + " on the map." };
  const origin = card.from && resolveWalkStop(card.from);
  if (!origin || !destination) return null;
  return walkingPreview(origin, destination);
}

export function walkingPreview(origin: WalkDestination, destination: WalkDestination) {
  const to = destination.code;
  const source = { kind: "waypoint" as const, stop: origin.stop };
  const primary = routeWalk(source, destination);
  const preview = primary.ok ? primary : routeWalk(source, destination, 0, true);
  if (!preview.ok) return null;
  const start = origin.room === "A3-LIB" ? "the library (A3)" : origin.label;
  const mode = preview.route.roadPreview ? "Road preview only" : "Walking route overview";
  return { to, walk: { to, from: origin.code }, feedback: mode + " from " + start + " to " + destination.label + ", " + Math.round(preview.route.metres) + " m." };
}

export function prepareVoiceAction(card: AgentCard, context: ReturnType<typeof useAgentSources>, actionId: string, calendar: () => TimelineItem[], choice?: { bookingId?: string; selected?: RoomOption; studySessionId?: string }): VoiceAction | null {
  switch (card.kind) {
    case "bookings": {
      const item = card.result.items.find(item => item.canCancel && item.id === choice?.bookingId);
      if (!item) return null;
      const detail = [item.roomId, item.date, item.startTime, "to", item.endTime].join(" ");
      return { card, summary: "Cancel demo booking " + detail, execute: ({ app }) => {
        const result = app().cancelLibraryBooking(item.id);
        return result.ok ? { ok: true, summary: "Cancelled demo booking " + detail + "." } : result;
      } };
    }
    case "rooms": {
      const option = card.options.find(candidate => candidate === choice?.selected);
      if (!option) return null;
      const { roomId, date, slot } = option;
      const when = SLOTS[slot];
      const day = new Date(date + "T12:00:00+08:00");
      const detail = roomId + " on " + dayShort(day) + ", " + dateShort(day) + " from " + when.start + " to " + when.end;
      const warning = card.alternatives ? card.summary + ". Alternative: " : "";
      const conflict = roomConflicts(date, slot, calendar(), choice?.studySessionId);
      const caution = conflict ? ". Overlaps " + conflict + ". Book anyway?" : "";
      return { card, booking: option, summary: warning + "Book demo library room " + detail + caution, execute: async ({ app, signal }) => {
        const result = await bookAvailableRoom(option, (...args) => {
          if (roomConflicts(date, slot, calendar(), choice?.studySessionId) !== conflict) return { ok: false, error: scheduleChanged };
          return app().bookLibraryRoom(...args, undefined, choice?.studySessionId);
        }, signal);
        return result.ok ? { ...result, summary: "Booked demo room " + detail + "." } : result;
      } };
    }
    case "email": {
      const draft = card.draft;
      if (emailQuestions(card.need).some(q => !q.optional && (!card.structured || q.id !== "request")) || reviewMessage(draft.subject, draft.body).length) return null;
      return { card, summary: ["Save this draft in demo Sent only. No real email will be sent.", draft.to.name, draft.subject, draft.body].join(" "),
        execute: ({ mail }) => mail().wasSent(draft) ? { ok: false, error: "Already in demo Sent." } : mail().send(draft) };
    }
    case "event-fit": {
      const { ev } = eventDetails(card.reading.fields);
      const fit = checkEventFit(card.reading.fields, context.sources);
      if (!ev || !["free", "tight"].includes(fit.verdict)) return null;
      return { card, summary: "Add " + ev.title + " at " + times([ev]) + (ev.place ? " in " + ev.place : ""),
        execute: ({ app }) => app().addPersonalEvent(ev) };
    }
    case "study-plan": {
      const { sessions, blocked } = card.proposal;
      if (!sessions.length) return null;
      return { card, summary: "Save study sessions at " + times(sessions),
        execute: ({ app }) => app().confirmStudyPlan(sessions, blocked) };
    }
    case "goal-plan": {
      if (card.reading.missing.length) return null;
      const goal = goalFromReading(card.reading, DEMO_NOW);
      if (!goal) return null;
      const { sources, prefs } = context;
      const { sessions, feasible } = planGoal({ goal, prefs, sources: { ...sources, studySessions: context.studySessions.filter(s => s.taskId !== goal.id) } });
      if (!feasible || !sessions.length) return null;
      return { card, summary: "Save " + goal.title + " at " + times(sessions),
        execute: ({ app }) => app().confirmGoalPlan(goal, sessions) };
    }
    case "plan-entry": {
      const d = card.reading.draft;
      if (d.id || card.reading.missing.length) return null;
      return { card, summary: ["Save", d.kind, d.title, d.date, d.start, d.end, d.place].filter(Boolean).join(" "),
        execute: ({ app }) => d.kind === "event" ? app().saveAgentCalendarEntry(d, actionId) : app().saveEntry(d) };
    }
    case "what-if":
    case "updates": {
      if (card.kind === "what-if" && !card.result.canApply) return null;
      const fixes = card.kind === "updates" ? card.proposal.fixes : card.result.proposedChanges;
      if (!fixes.length || fixes.some(f => f.type === "ask_question")) return null;
      const details = fixes.map(f => describeFix(f) + ("start" in f ? " " + times([f]) : "at" in f ? " " + f.at : ""));
      return { card, summary: details.join(". "), execute: ({ app }) => app().applyUpdates(fixes) };
    }
    case "preference": {
      const block = card.reading.block;
      if (!block || card.reading.missing.length || !block.days.length || block.end <= block.start || !block.label.trim()) return null;
      const days = block.days.map(d => ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][d]);
      return { card, summary: "Keep " + block.label + " free on " + days.join(", ") + " " + block.start + " to " + block.end,
        execute: ({ app }) => {
          const { preferences, savePreferences } = app();
          const other = preferences.protectedBlocks.filter(b => b.id !== block.id);
          if (other.length >= 12) return { ok: false, error: "Remove a routine first. You already have 12." };
          return savePreferences({ ...preferences, protectedBlocks: [...other, block] });
        } };
    }
    default: return null;
  }
}
