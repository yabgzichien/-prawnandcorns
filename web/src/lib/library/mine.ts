import { DEMO_NOW, dateShort, dayShort } from "../time.ts";
import { checkCancel, hasStarted, slotWindow, SLOTS, type LibraryBooking } from "./policy.ts";
import { LIBRARY_ROOM_BY_ID, whereIs } from "./rooms.ts";

/**
 * Answering "what did I book, and when?" from the bookings Compass has saved, in plain code. The assistant
 * reads this and never has to guess. Cancelling stays the student's own tap on a card.
 */

export type BookingStatus = "upcoming" | "in_progress" | "past";

export type BookingView = {
  id: string;
  roomId: string;
  roomName: string;
  /** For example "Level 2, North wing". */
  where: string;
  date: string;
  /** For example "Mon 23 Nov". */
  dateLabel: string;
  slot: number;
  start: string;
  end: string;
  status: BookingStatus;
  canCancel: boolean;
  /** Last clock time the booking can be cancelled, 15 minutes after it starts. */
  cancelUntil: string;
  /** Why it cannot be cancelled, when it cannot. */
  cancelNote: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");

function cancelUntilOf(slot: number): string {
  const [h, m] = SLOTS[slot].start.split(":").map(Number);
  const total = h * 60 + m + 15;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** Every saved booking, earliest first, with what the rules say about each one right now. */
export function describeBookings(bookings: readonly LibraryBooking[], now: Date = DEMO_NOW): BookingView[] {
  return [...bookings]
    .filter((b) => LIBRARY_ROOM_BY_ID[b.roomId] && SLOTS[b.slot])
    .sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot)
    .map((b) => {
      const room = LIBRARY_ROOM_BY_ID[b.roomId];
      const ended = Date.parse(slotWindow(b.date, b.slot).end) <= now.getTime();
      const status: BookingStatus = ended ? "past" : hasStarted(b.date, b.slot, now) ? "in_progress" : "upcoming";
      const cancel = checkCancel(b, now);
      return {
        id: b.id, roomId: b.roomId, roomName: room.name, where: whereIs(room),
        date: b.date, dateLabel: `${dayShort(new Date(`${b.date}T12:00:00+08:00`))} ${dateShort(new Date(`${b.date}T12:00:00+08:00`))}`,
        slot: b.slot, start: SLOTS[b.slot].start, end: SLOTS[b.slot].end,
        status, canCancel: cancel.ok, cancelUntil: cancelUntilOf(b.slot), cancelNote: cancel.ok ? null : cancel.error,
      };
    });
}

const when = (v: BookingView) => `${v.dateLabel}, ${v.start} to ${v.end}`;

/** A short plain answer for the offline assistant. Bold markers match the rest of the assistant's text. */
export function bookingsAnswer(views: readonly BookingView[], wantsCancel: boolean): string {
  if (views.length === 0) {
    return "You have no library room bookings saved in Compass. If you booked on the library's own site, I can't see it from here, because Compass keeps only the bookings made in this app, in this browser. Tell me the day, time and group size and I'll find a free room for you to book.";
  }
  const lines = views.map((v) => {
    const state = v.status === "past" ? "finished" : v.status === "in_progress" ? "happening now" : "coming up";
    return `- **${v.roomId}**, ${when(v)} (${state}). ${v.where} of the A3 Library.`;
  });
  const open = views.filter((v) => v.canCancel);
  const tail = wantsCancel
    ? open.length ? "\n\nTo cancel one, tap **Cancel booking** on it below. I never cancel anything for you." : "\n\nNone of these can be cancelled any more, because bookings can only be cancelled until 15 minutes after they start."
    : open.length ? "\n\nYou can cancel an upcoming booking from the card below." : "";
  return `Here ${views.length === 1 ? "is your booking" : "are your bookings"}, saved in this browser:\n\n${lines.join("\n")}${tail}`;
}

/** Whether a message asks about the rooms the student already booked, or asks to cancel one. Never a new booking request. */
export function parseBookingsQuestion(text: string): { isQuestion: boolean; cancel: boolean } {
  const t = text.toLowerCase().replace(/[‘’]/g, "'");
  // "hide my bookings" or "add my bookings to home" rearrange the dashboard, they do not ask what was booked
  if (/\b(add|hide|remove|move|pin|put|reorder|first|top|widget|widgets|home ?screen|dashboard|layout)\b/.test(t)) return { isQuestion: false, cancel: false };
  const cancel = /\bcancel\b/.test(t) && /\b(my|the|that|this)\b[^.?!]*\b(bookings?|reservations?|rooms?|slots?)\b/.test(t) && !/\b(class|classes|lecture|tutorial|replacement|event|exam)\b/.test(t);
  if (cancel) return { isQuestion: true, cancel: true };
  const asksHistory = /\b(booking|reservation) (history|records?|list)\b|\bmy (library |room |study room )?(bookings?|reservations?)\b|\bmy (room|study room) (booking|reservation)\b/.test(t);
  const saysIBooked = /\b(i|i've|ive|i'd)\b[^.?!]*\b(booked|book|reserved)\b/.test(t);
  // "can I book", "I want to book" and "how do I book" are new requests, not questions about old ones
  const newRequest = /\b(can|could|may|should|shall|how do|how can|how to)\b[^.?!]{0,24}\bbook\b|\b(want|wanna|need|like|going|gonna|plan|trying|try|have)\s+to\s+book\b/.test(t);
  const asking = /\b(what|when|where|which|show|list|check|see|view|remind|forgot|forget|forgotten|remember|tell|history|have i|do i have|did i|any)\b/.test(t);
  if (asksHistory && !newRequest) return { isQuestion: true, cancel: false };
  if (saysIBooked && asking && !newRequest) return { isQuestion: true, cancel: false };
  return { isQuestion: false, cancel: false };
}
