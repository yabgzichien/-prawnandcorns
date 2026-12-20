import type { AgentCard, AgentContext } from "./agent.ts";
import { reviewMessage } from "./communication.ts";
import { DEPARTMENTS } from "./data/life.ts";
import { ITEMS, VENUES } from "./events/catalogue.ts";
import { checkApplication, isTime, MAX_PARTICIPANTS, toMinutes } from "./events/checks.ts";
import { draftFromRequest, type EventRequest } from "./events/request.ts";
import { SEEDED_APPLICATIONS } from "./events/seed.ts";
import { getMyLibraryBookings } from "./library/bookings.ts";
import { validParty, PARTY_ERROR } from "./library/party-size.ts";
import { fetchLibraryDay } from "./library/client.ts";
import { bookableDates, isDate, SLOTS, ymd } from "./library/policy.ts";
import { CATEGORY_INFO, LIBRARY_ROOM_BY_ID, type RoomCategory } from "./library/rooms.ts";
import { findRooms, parseRoomRequest, type RoomOption } from "./library/search.ts";

type Args = Record<string, unknown>;
type EventState = { request: EventRequest; adviser: { name: string; email: string } };
type Context = Pick<AgentContext, "events" | "library">;
type RoomCard = Extract<AgentCard, { kind: "rooms" }>;
export type LiveResult = { card?: AgentCard; superseded?: AgentCard; response: Record<string, unknown>; bookingId?: string; selected?: RoomOption };
const problem = (error: string): LiveResult => ({ response: { ok: false, error } });
const text = (value: unknown, max = 150) => typeof value === "string" && value.trim().length <= max ? value.trim() : "";
const count = (value: unknown, max: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
const address = (v: string) => /^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(v);

function draftMail(a: Args, supplied: (email: string) => boolean): LiveResult {
  const subject = text(a.subject, 200), body = text(a.body, 4000);
  const recipient = DEPARTMENTS.find(d => d.id === a.recipient);
  const name = text(a.name), email = text(a.address, 254);
  if (a.recipient === "person") {
    if (!name || !address(email) || !supplied(email)) return problem("Ask for the person's name and email. Never substitute a department.");
  } else if (!recipient || name || email) return problem("Clarify the intended person or office.");
  const issue = reviewMessage(subject, body)[0];
  if (issue || /[\r\n]/.test(subject + name)) return problem(issue || "Check the name and subject.");
  const to = recipient ?? { id: "person", name, email, handles: "Individual", keywords: [] };
  return {
    card: { kind: "email", draft: { to, subject, body, tone: "formal" }, need: body, structured: true },
    response: { recipient: to.name, subject, saved: false, delivered: false },
  };
}

function eventState(a: Args, previous?: EventState): EventState | string {
  const old = previous?.request;
  const name = text(a.name ?? old?.name), organisers = text(a.organisers ?? old?.organisers);
  const date = a.date ?? old?.date, start = a.start ?? old?.start, end = a.end ?? old?.end;
  const participants = a.participants ?? old?.participants;
  if (!name || !organisers || !count(participants, MAX_PARTICIPANTS) || !participants)
    return "Check the event name, organising club and headcount.";
  if (!isDate(date) || ymd(Date.parse(date + "T00:00:00+08:00")) !== date || !isTime(start) || !isTime(end) || start >= end)
    return "Ask for a valid date and start and end times.";
  const setupMinutes = a.setupMinutes ?? old?.setupMinutes ?? 0;
  if (!count(setupMinutes, toMinutes(start))) return "Check the requested setup time.";
  const venueIds = a.venueIds ?? (a.roomCount === undefined ? old?.venueIds ?? [] : []);
  if (!Array.isArray(venueIds) || new Set(venueIds).size !== venueIds.length || venueIds.some(id => !VENUES.some(v => v.id === id)))
    return "Check the requested classroom codes.";
  const roomCount = a.roomCount ?? (a.venueIds !== undefined ? venueIds.length : old?.roomCount ?? 0);
  if (!count(roomCount, VENUES.length) || (venueIds.length && venueIds.length !== roomCount)) return "Check the number of rooms and their codes.";
  const items = new Map(old?.items.map(i => [i.itemId, i.qty]));
  if (a.items !== undefined) {
    if (!Array.isArray(a.items) || a.items.length > ITEMS.length) return "Check the equipment list.";
    if (!a.items.length) items.clear();
    const seen = new Set<string>();
    for (const entry of a.items) {
      const item = ITEMS.find(i => i.id === entry?.itemId);
      if (!item || !count(entry.qty, item.maxPerRequest) || seen.has(item.id)) return "Check equipment IDs, quantities and catalogue limits.";
      seen.add(item.id);
      if (entry.qty) items.set(item.id, entry.qty);
      else items.delete(item.id);
    }
  }
  if (!roomCount && !items.size) return "Ask which rooms or equipment are needed.";
  const adviser = { name: text(a.adviserName ?? previous?.adviser.name), email: text(a.adviserEmail ?? previous?.adviser.email, 254) };
  return { adviser, request: { name, organisers, date, start, end, participants, setupMinutes, roomCount, venueIds,
    wantsRooms: roomCount > 0, items: Array.from(items, ([itemId, qty]) => ({ itemId, qty })),
    isEventRequest: true, looksLikeEvent: true, summary: name, missing: [] } };
}

/** Session-local references. The model can select candidates, never execute them here. */
export class LiveTasks {
  // Short, distinct references for speech tools. Never recycle one in this call.
  private sequence = 0;
  nextReference(kind: "option" | "action") {
    return kind + "-" + ++this.sequence;
  }

  private drafts = new Map<string, EventState & { card: AgentCard }>();
  private options = new Map<string, { option: RoomOption; card: RoomCard }>();
  private cancellable = new Set<string>();

  get events() {
    return Array.from(this.drafts, ([draftId, state]) => ({ draftId, ...state.request, adviserName: state.adviser.name }));
  }

  async prepare(name: string, a: Args, ctx: Context, supplied: (email: string) => boolean, signal?: AbortSignal): Promise<LiveResult | null> {
    if (name === "draft_email") return draftMail(a, supplied);
    if (name === "draft_event") {
      const draftId = a.draftId === undefined ? crypto.randomUUID() : text(a.draftId);
      const previous = this.drafts.get(draftId);
      if (a.draftId !== undefined && !previous) return problem("Unknown event. Review the current conversation first.");
      const state = eventState(a, previous);
      if (typeof state === "string") return problem(state);
      if (state.adviser.email && (!address(state.adviser.email) || !supplied(state.adviser.email))) return problem("Ask for the adviser's email.");
      const others = [...SEEDED_APPLICATIONS, ...(ctx.events?.applications ?? [])], decisions = ctx.events?.decisions ?? {};
      const { draft, notes } = draftFromRequest(state.request, others, decisions, state.adviser);
      const issues = checkApplication(draft, others, decisions);
      const card: AgentCard = { kind: "event", draft, notes, issues, missing: [] };
      this.drafts.set(draftId, { ...state, card });
      return { card, superseded: previous?.card,
        response: { draftId, submitted: false, ...state.request, lines: draft.lines, notes, issues } };
    }
    const library = ctx.library;
    if (name === "get_live_bookings" || name === "propose_cancellation") {
      const result = getMyLibraryBookings({ ...library, bookings: library?.bookings ?? [], filter: "upcoming" });
      if (name === "get_live_bookings") {
        this.cancellable = new Set(result.items.filter(item => item.canCancel).map(item => item.id));
        return { response: { bookings: result.items } };
      }
      const bookingId = text(a.bookingId);
      if (!this.cancellable.has(bookingId) || !result.items.some(item => item.id === bookingId && item.canCancel))
        return problem("Read current bookings and clarify which eligible reservation to cancel.");
      return { card: { kind: "bookings", result }, bookingId, response: { cancelled: false } };
    }
    if (name === "choose_live_room") {
      const found = this.options.get(text(a.optionId));
      if (!found) return problem("That choice is no longer available. Search again.");
      return { card: found.card, selected: found.option, response: { booked: false } };
    }
    if (name !== "find_live_rooms") return null;
    this.options.clear();
    // A spoken room number may be unique even if the tool invents a prefix.
    // Only resolve an explicit, dated reservation. Comparisons keep their choice IDs.
    const spoken = text(a.transcript, 1200);
    const parsed = parseRoomRequest(spoken);
    // A category search can have a spoken date even without a room number.
    const relative = spoken.match(/\b(?:today|tomorrow)\b/gi);
    const dated = parsed.isRoomRequest && relative?.length === 1 && !/\b(?:not|instead|except|or)\b/i.test(spoken);
    const named = parsed.isRoomRequest && parsed.roomId && /\b(book|reserve)\b/i.test(spoken)
      && /\b(today|tomorrow)\b/i.test(spoken) && !/\b(or|compare|list|options|show|instead|another|change|switch)\b/i.test(spoken);
    if (named && parsed.invalidParty) return problem(PARTY_ERROR);
    const { date, people, roomId, category, starts = [] } = named ? {
      ...a, roomId: parsed.roomId, date: parsed.date, people: parsed.people ?? a.people ?? 1,
      starts: parsed.slots.map(index => SLOTS[index].start), category: parsed.category ?? undefined,
    } : dated ? { ...a, date: parsed.date } : a;
    if (typeof people !== "number" || !validParty(people)) return problem(PARTY_ERROR);
    if (!isDate(date) || !bookableDates().includes(date))
      return problem("Check the group size and choose a date from " + bookableDates().join(", "));
    if (Array.isArray(a.starts) && a.starts.length === 1 && typeof a.starts[0] === "string" && isTime(a.starts[0])) {
      const requested = a.starts[0];
      if (!SLOTS.some(s => s.start === requested)) {
        const next = SLOTS.find(s => s.start > requested);
        return problem(requested + " is not a valid start. Rooms use fixed two-hour slots. " +
          (next ? "Check availability from " + next.start + " to " + next.end + " with find_live_rooms." : "No later slot today. Ask for another date."));
      }
    }
    if ((roomId !== undefined && (typeof roomId !== "string" || !Object.hasOwn(LIBRARY_ROOM_BY_ID, roomId)))
      || (category !== undefined && (typeof category !== "string" || !Object.hasOwn(CATEGORY_INFO, category)))
      || !Array.isArray(starts) || starts.some(t => !SLOTS.some(s => s.start === t))) return problem("Check room, category and start times.");
    const slots = SLOTS.filter(s => starts.includes(s.start)).map(s => s.index);
    const found = await findRooms(d => fetchLibraryDay(d, library?.events ?? [], signal),
      { date, people, roomId, category: (category as RoomCategory | undefined) ?? null, slots }, library?.bookings ?? []);
    if (signal?.aborted) return problem("Search cancelled.");
    const card: RoomCard = { kind: "rooms", options: found.options, alternatives: found.alternatives, summary: found.reason ?? date };
    const choices = this.rememberRooms(card, slots);
    const first = choices.availableRooms[0];
    if (named && first && first.date === date) {
      const proposed = this.options.get(first.optionId);
      if (proposed) return { card: proposed.card, selected: proposed.option,
        response: { booked: false, reason: found.reason, instruction: "Read the exact proposal and ask for confirmation. Nothing saved." } };
    }
    // An explicit request for a room at one exact slot can be offered immediately.
    // Browsing, alternatives and corrections still require a selection.
    if (dated && first && !first.alternative && first.date === date && slots.length === 1 &&
        parsed.slots.length === 1 && parsed.slots[0] === first.slot && !parsed.invalidParty &&
        (!parsed.people || parsed.people === people) && (!parsed.category || parsed.category === first.category) &&
        !parsed.roomId && /\b(book|reserve)\b/i.test(spoken) &&
        !/\b(don't|never|compare|list|options|show|another|change|switch|cancel|if|whether)\b/i.test(spoken)) {
      return { card, selected: found.options[0], response: { ...choices, booked: false,
        instruction: "Read the pendingAction with the conflict and ask once. Only confirm using its actionId. No room has been booked." } };
    }
    return { card, response: { ...choices, reason: found.reason, alternatives: found.alternatives } };
  }

  rememberRooms(card: RoomCard, slots: number[] = []) {
    this.options.clear();
    const availableRooms = card.options.map(option => {
      const optionId = this.nextReference("option");
      const room = LIBRARY_ROOM_BY_ID[option.roomId];
      const alternative = card.alternatives || (slots.length > 0 && !slots.includes(option.slot));
      this.options.set(optionId, { option, card: { ...card, alternatives: alternative } });
      return { optionId, ...option, roomName: room.name, capacity: room.capacity, level: room.level, wing: room.wing,
        category: room.category, ...SLOTS[option.slot], alternative };
    });
    return { availableRooms };
  }
}
