import { DEMO_NOW, dateShort, dayShort } from "../time.ts";
import { parseRelativeDate } from "../relative-date.ts";
import { buildWorld } from "../world/world.ts";
import { libraryRooms } from "../world/payloads.ts";
import { checkCancel, isDate, sanitizeBookings, sanitizeCancelledBookings, SLOTS, slotWindow, ymd, type CancelledLibraryBooking, type LibraryBooking } from "./policy.ts";
import { LIBRARY_ROOM_BY_ID, whereIs } from "./rooms.ts";

export type BookingFilter = "all" | "upcoming" | "recent" | "completed" | "cancelled";
export type BookingViewStatus = "in-progress" | "upcoming" | "completed" | "cancelled";
export type BookingQueryContext = { hasBookingContext?: boolean };

export type LibraryBookingView = {
  id: string;
  roomId: string;
  roomName: string;
  location: string;
  date: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  slot: number;
  status: BookingViewStatus;
  canCancel: boolean;
  closedRemark?: string;
  bookedAt?: string;
  cancelledAt?: string;
};

export type MyLibraryBookingsResult = {
  filter: BookingFilter;
  dateFilter?: string;
  dateFilterLabel?: string;
  activeCount: number;
  upcomingCount: number;
  completedCount: number;
  recentCount: number;
  cancelledCount: number;
  mostRecentBooking: LibraryBookingView | null;
  nextScheduledBooking: LibraryBookingView | null;
  ambiguous: boolean;
  items: LibraryBookingView[];
  message: string;
};

const CLUB_EVENT_RE = /\b(clubs?|societ(?:y|ies)|event applications?|eca|chairs?|tables?|speakers?|megaphones?|walkie)\b/i;
const TRAVEL_RE = /\b(flights?|hotels?|restaurants?|tickets?|concerts?|movies?|dinner|lunch)\b/i;
const OTHER_DOMAIN_RE = /\b(assignments?|deadlines?|due|homework|quiz(?:zes)?|class(?:es)?|lectures?|tutorials?|labs?|exams?|finals?|mid-?terms?|fees?|tuition|instalments?|clubs?|e-?mails?|mail|calendars?|appointments?|dentists?|to-?dos?|reminders?|electives?|canteen|cafeteria|cafe|hostel|[a-d]\d?-(?:g\d{2}|l\d|\d{3}|lib|hall|s\d{2}))\b/i;
const DAY_MS = 86_400_000;

/**
 * Parse historical, current, and future date references for booking lookups without restricting
 * to the 3-day new-reservation creation window. Uses Malaysian wall-clock calendar arithmetic (UTC+8).
 */
export function detectBookingDate(text: string, now: Date = DEMO_NOW): string | undefined {
  return parseRelativeDate(text, now, {
    includeLaterAsToday: true,
    bareSameWeekdayNextWeek: false,
    nextWeekdayAlwaysNextWeek: false,
  })?.date;
}

/** Distinguish reading existing personal library room bookings from unrelated prompts or new room requests. */
export function isMyBookingsQuery(text: string, context?: BookingQueryContext): boolean {
  const t = text.toLowerCase().trim();
  if (!t) return false;
  if (/\b(hide|move|pin|put|reorder|widget|widgets|home ?screen|dashboard|layout|home)\b/.test(t)) return false;
  if (CLUB_EVENT_RE.test(t) && !/\blibrary\b/.test(t)) return false;
  if (TRAVEL_RE.test(t) && !/\b(library|study\s+rooms?)\b/.test(t)) return false;

  if (OTHER_DOMAIN_RE.test(t) && !/\b(library|study\s+rooms?)\b/.test(t)) return false;
  if (/\bcancel\b/.test(t) && /\b(my|the|that|this)\b[^.?!]*\b(bookings?|reservations?|rooms?|slots?)\b/.test(t)) return true;
  if (/\b(where did i book|what is the time that i book the room|do i have any room booked)\b/.test(t)) return true;

  // (a) Explicit past or existing booking verb + booking/room target
  const pastLookup =
    /\b(did i book|have i booked|i booked|i already booked|i just booked|where did i book|when did i book|what time did i book|which (?:study |library )?room did i book|what (?:study |library )?rooms? (?:did i book|have i booked))\b/.test(t) &&
    /\b(rooms?|library|bookings?|reservations?|slots?)\b/.test(t);
  if (pastLookup) return true;

  // (b) Forgotten booking phrasing with explicit booking context
  const forgotBooking =
    /\b(forgot|can'?t remember|don'?t remember)\b/.test(t) &&
    (/\b(booked|booking|bookings|reservation|reservations|reserved)\b/.test(t) ||
      (/\b(study|library)\s+rooms?\b/.test(t) && /\b(where|when|what time|which)\b/.test(t)));
  if (forgotBooking) return true;

  // (c) Direct existing or filtered booking lookup
  const asksExisting =
    (/\b(my|any|existing|current|upcoming|recent|past|previous|completed|cancelled|canceled|show|check|view|list|what(?:'s| is| are)?|when(?:'s| is| are)?|where(?:'s| is| are)?|do i have|have i got)\b/.test(t) &&
      /\b(?:library\s+|study\s+|room\s+)?(?:bookings?|reservations?)\b/.test(t) &&
      !/\b(book|reserve|make|create)\s+(?:me\s+)?(?:a|another|new)\s+/.test(t)) ||
    /\b(?:where|when)(?:'s| is)\s+my\s+booked\s+(?:study\s+|library\s+)?room\b/.test(t);
  if (asksExisting) return true;

  // (d) Valid contextual follow-up only when prior turn had booking context and no other domain or location is named
  if (
    context?.hasBookingContext === true &&
    !OTHER_DOMAIN_RE.test(t) &&
    /\b(?:forgot (?:where|when)(?: and when)?\s+(?:it|that)(?:\s+(?:is|was))?|forgot where and when|where is it|when is it|what time is it|which room is it|which one|is it today|is it tomorrow|what room was that|what time was that)\b/.test(t)
  ) {
    return true;
  }

  return false;
}

export function detectBookingFilter(text: string): BookingFilter {
  const t = text.toLowerCase();
  if (/\b(cancelled|canceled)\b/.test(t)) return "cancelled";
  if (/\b(completed|finished|ended|past)\b/.test(t)) return "completed";
  if (/\b(upcoming|scheduled|active|next)\b/.test(t)) return "upcoming";
  if (/\b(recent|just now|latest|last|earlier)\b/.test(t)) return "recent";
  return "all";
}

function formatDateLabel(date: string, now: Date): string {
  const yesterday = ymd(now.getTime() - DAY_MS);
  const today = ymd(now.getTime());
  const tomorrow = ymd(now.getTime() + DAY_MS);
  const d = new Date(`${date}T12:00:00+08:00`);
  const base = `${dayShort(d)} ${dateShort(d)}`;
  if (date === yesterday) return `Yesterday, ${base}`;
  if (date === today) return `Today, ${base}`;
  if (date === tomorrow) return `Tomorrow, ${base}`;
  return base;
}

/** Read-only builder for active, completed, recent, upcoming, date-filtered, and cancelled library bookings. */
export function getMyLibraryBookings(input: {
  bookings: readonly LibraryBooking[];
  cancelledBookings?: readonly CancelledLibraryBooking[];
  events?: readonly string[];
  filter?: BookingFilter;
  date?: string;
  query?: string;
  now?: Date;
}): MyLibraryBookingsResult {
  const now = input.now ?? DEMO_NOW;
  const nowMs = now.getTime();
  const filter = input.filter ?? "all";
  const dateFilter = input.date && isDate(input.date) ? input.date : undefined;
  const dateFilterLabel = dateFilter ? formatDateLabel(dateFilter, now) : undefined;
  const activeRaw = sanitizeBookings(input.bookings);
  const activeIds = new Set(activeRaw.map((b) => b.id));
  const cancelledRaw = sanitizeCancelledBookings(input.cancelledBookings ?? []).filter((b) => !activeIds.has(b.id));
  const world = input.events?.length ? buildWorld(input.events) : null;

  const nonCancelledWithIdx = activeRaw.map((b, idx) => {
    const room = LIBRARY_ROOM_BY_ID[b.roomId];
    const slotInfo = SLOTS[b.slot];
    const window = slotWindow(b.date, b.slot);
    const startMs = Date.parse(window.start);
    const endMs = Date.parse(window.end);
    const status: BookingViewStatus =
      endMs <= nowMs ? "completed" : startMs <= nowMs ? "in-progress" : "upcoming";
    const day = world ? libraryRooms(world, b.date) : null;
    const slotState = day?.rooms.find((r) => r.id === b.roomId)?.slots[b.slot];
    const view: LibraryBookingView = {
      id: b.id,
      roomId: b.roomId,
      roomName: room.name,
      location: `A3 Library, ${whereIs(room)}`,
      date: b.date,
      dateLabel: formatDateLabel(b.date, now),
      startTime: slotInfo.start,
      endTime: slotInfo.end,
      startIso: window.start,
      endIso: window.end,
      slot: b.slot,
      status,
      canCancel: checkCancel(b, now).ok,
      ...(slotState?.status === "closed" ? { closedRemark: slotState.remark || "Closed by library" } : {}),
      ...(b.bookedAt ? { bookedAt: b.bookedAt } : {}),
    };
    return { view, idx };
  });

  const cancelledViews: LibraryBookingView[] = cancelledRaw
    .map((b) => {
      const room = LIBRARY_ROOM_BY_ID[b.roomId];
      const slotInfo = SLOTS[b.slot];
      const window = slotWindow(b.date, b.slot);
      return {
        id: b.id,
        roomId: b.roomId,
        roomName: room.name,
        location: `A3 Library, ${whereIs(room)}`,
        date: b.date,
        dateLabel: formatDateLabel(b.date, now),
        startTime: slotInfo.start,
        endTime: slotInfo.end,
        startIso: window.start,
        endIso: window.end,
        slot: b.slot,
        status: "cancelled" as const,
        canCancel: false,
        ...(b.bookedAt ? { bookedAt: b.bookedAt } : {}),
        cancelledAt: b.cancelledAt,
      };
    })
    .sort((a, b) => Date.parse(b.cancelledAt ?? b.startIso) - Date.parse(a.cancelledAt ?? a.startIso));

  const activeViews = nonCancelledWithIdx
    .filter(({ view }) => view.status === "in-progress" || view.status === "upcoming")
    .map(({ view }) => view)
    .sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));

  const completedViews = nonCancelledWithIdx
    .filter(({ view }) => view.status === "completed")
    .map(({ view }) => view)
    .sort((a, b) => Date.parse(b.startIso) - Date.parse(a.startIso));

  const recentOrder = [...nonCancelledWithIdx]
    .sort((a, b) => {
      if (a.view.bookedAt && b.view.bookedAt) {
        const diff = Date.parse(b.view.bookedAt) - Date.parse(a.view.bookedAt);
        if (diff !== 0) return diff;
      } else if (a.view.bookedAt) return -1;
      else if (b.view.bookedAt) return 1;
      return b.idx - a.idx;
    })
    .map(({ view }) => view);

  const nextScheduledBooking = activeViews[0] ?? null;
  const mostRecentBooking = recentOrder[0] ?? null;

  let items: LibraryBookingView[];
  switch (filter) {
    case "upcoming":
      items = activeViews;
      break;
    case "recent":
      items = recentOrder;
      break;
    case "completed":
      items = completedViews;
      break;
    case "cancelled":
      items = cancelledViews;
      break;
    default:
      items = [...activeViews, ...completedViews, ...cancelledViews];
      break;
  }

  if (dateFilter) {
    items = items.filter((item) => item.date === dateFilter);
  }

  const activeCount = activeViews.length;
  const completedCount = completedViews.length;
  const cancelledCount = cancelledViews.length;
  const upcomingCount = activeCount;
  const recentCount = nonCancelledWithIdx.length;

  const queryText = input.query ?? "";
  const singularRef = !queryText
    ? false
    : /\b(the room|a room|my booked room|my room|which room|what time did i book|it|that booking)\b/i.test(queryText) &&
      !/\b(rooms|bookings)\b/i.test(queryText);
  const ambiguous = !dateFilter && activeCount > 1 && filter !== "cancelled" && filter !== "completed" && singularRef;

  let message: string;
  if (items.length === 0) {
    if (dateFilter && dateFilterLabel) {
      if (activeCount > 0) {
        message = `You have no library room bookings for ${dateFilterLabel} (${activeCount} active booking${activeCount === 1 ? "" : "s"} on another day).`;
      } else {
        message = `You have no library room bookings for ${dateFilterLabel}.`;
      }
    } else if (filter === "cancelled") {
      message = activeCount
        ? `You have no cancelled library bookings. You currently have ${activeCount} active booking${activeCount === 1 ? "" : "s"}.`
        : "You have no cancelled library room bookings saved in this browser.";
    } else if (filter === "completed") {
      message = activeCount
        ? `You have no completed library bookings yet. You have ${activeCount} upcoming booking${activeCount === 1 ? "" : "s"}.`
        : "You have no completed library room bookings saved in this browser.";
    } else if (filter === "upcoming") {
      const notes: string[] = [];
      if (completedCount) notes.push(`${completedCount} completed`);
      if (cancelledCount) notes.push(`${cancelledCount} cancelled`);
      message = notes.length
        ? `You have no upcoming library bookings (${notes.join(", ")}).`
        : "You have no upcoming library room bookings saved in this browser.";
    } else {
      message = "You do not have any library room bookings saved in this browser.";
    }
  } else {
    const primary = items[0];
    if (items.length === 1) {
      const label =
        primary.status === "cancelled"
          ? "Your cancelled booking was"
          : primary.status === "completed"
            ? "Your completed library booking was"
            : "Your library room booking is";
      message = `${label} ${primary.roomId} (${primary.roomName}, ${primary.location}) on ${primary.dateLabel} from ${primary.startTime} to ${primary.endTime}.`;
    } else {
      const summaryParts = [`${activeCount} active`];
      if (completedCount > 0) summaryParts.push(`${completedCount} completed`);
      if (cancelledCount > 0) summaryParts.push(`${cancelledCount} cancelled`);
      const scope = dateFilterLabel ? ` for ${dateFilterLabel}` : "";
      const lead =
        filter === "recent" && mostRecentBooking
          ? `Most recently booked: ${mostRecentBooking.roomId} on ${mostRecentBooking.dateLabel}, ${mostRecentBooking.startTime} to ${mostRecentBooking.endTime}`
          : nextScheduledBooking
            ? `Next scheduled: ${nextScheduledBooking.roomId} on ${nextScheduledBooking.dateLabel}, ${nextScheduledBooking.startTime} to ${nextScheduledBooking.endTime}`
            : `Latest: ${primary.roomId} on ${primary.dateLabel}, ${primary.startTime} to ${primary.endTime}`;
      const bothDistinct =
        nextScheduledBooking && mostRecentBooking && nextScheduledBooking.id !== mostRecentBooking.id
          ? filter === "recent"
            ? `. Next scheduled: ${nextScheduledBooking.roomId} on ${nextScheduledBooking.dateLabel}, ${nextScheduledBooking.startTime} to ${nextScheduledBooking.endTime}`
            : `. Most recently booked: ${mostRecentBooking.roomId} on ${mostRecentBooking.dateLabel}, ${mostRecentBooking.startTime} to ${mostRecentBooking.endTime}`
          : "";
      const ambiguityNote = ambiguous ? " Specify a day or choose one in the card below." : "";
      message = `Found ${items.length} library bookings${scope} (${summaryParts.join(", ")}). ${lead}${bothDistinct}.${ambiguityNote}`;
    }
  }

  return {
    filter,
    ...(dateFilter ? { dateFilter, dateFilterLabel } : {}),
    activeCount,
    upcomingCount,
    completedCount,
    recentCount,
    cancelledCount,
    mostRecentBooking,
    nextScheduledBooking,
    ambiguous,
    items,
    message,
  };
}

/** Pure persistence-checked undo helper so browser storage failures never leave state and storage out of sync. */
export function tryUndoLibraryBooking(input: {
  booking: LibraryBooking;
  currentBookings: readonly LibraryBooking[];
  currentCancelled: readonly CancelledLibraryBooking[];
  cancelledAt: string;
  persist: (nextBookings: LibraryBooking[], nextCancelled: CancelledLibraryBooking[]) => boolean;
}): { ok: true; bookings: LibraryBooking[]; cancelledBookings: CancelledLibraryBooking[] } | { ok: false; error: string } {
  if (!input.currentBookings.some((b) => b.id === input.booking.id)) {
    return { ok: false, error: "That booking is no longer saved." };
  }
  const nextBookings = input.currentBookings.filter((b) => b.id !== input.booking.id);
  const nextCancelled = [
    { ...input.booking, cancelledAt: input.cancelledAt },
    ...input.currentCancelled.filter((b) => b.id !== input.booking.id),
  ].slice(0, 6);
  if (!input.persist(nextBookings, nextCancelled)) {
    return { ok: false, error: "Unable to update saved bookings in this browser. Your booking is still saved." };
  }
  return { ok: true, bookings: nextBookings, cancelledBookings: nextCancelled };
}
