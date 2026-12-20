import type { BusyBlock } from "../planning.ts";
import { slotWindow } from "./policy.ts";

/** The first of the student's own commitments that a slot would overlap, or null. A warning, not a rule. */
export function overlapWith(date: string, slot: number, busy: readonly BusyBlock[]): BusyBlock | null {
  const w = slotWindow(date, slot);
  const start = Date.parse(w.start);
  const end = Date.parse(w.end);
  return busy.find((b) => Date.parse(b.start) < end && start < Date.parse(b.end)) ?? null;
}

/** Use the same dated, time-bounded items the student sees on the dashboard. */
export function roomConflicts(date: string, slot: number, items: readonly import("../calendar/timeline.ts").TimelineItem[], studySessionId?: string): string {
  const window = slotWindow(date, slot);
  const matches = items.filter(i => i.state !== "cancelled" && !i.allDay && i.end &&
    !(studySessionId && i.sessionId === studySessionId && i.start === window.start && i.end === window.end) &&
    !i.id.startsWith("saved:booking:") && Date.parse(i.start) < Date.parse(window.end) && Date.parse(window.start) < Date.parse(i.end));
  return matches.map(i => i.title + " (" + i.start.slice(11, 16) + " to " + i.end!.slice(11, 16) + ")").join(", ");
}

export const scheduleChanged = "Your calendar changed. Please check the new times and confirm again. Nothing was booked.";
