import { parseRelativeDate } from "../relative-date.ts";
import { dayLong, timeOf } from "../time.ts";
import { bookableDates, checkCancel, hasStarted, SLOTS, type LibraryBooking } from "./policy.ts";
import { LIBRARY_ROOM_BY_ID } from "./rooms.ts";
import { parseRoomRequest, searchRooms } from "./search.ts";
import type { LibraryDay } from "./client.ts";

export function clockAnswer(request: string, now = new Date()) {
  const [today, tomorrow] = bookableDates(now);
  const next = dayLong(new Date(now.getTime() + 86400000)) + ", " + tomorrow;
  if (/\bwhy\b.*\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|day|date)\b/i.test(request) && /\btomorrow\b/i.test(request))
    return "Tomorrow in Malaysia is " + next + ". Use the Malaysian date for library bookings. No booking changed.";
  if (/\b(?:book|reserve|schedule|class|room|deadline|assignment|meeting|event|exam|lecture|plan|remind)\w*\b/i.test(request)) return;
  if (/\btomorrow\b/i.test(request) && /\b(?:day|date)\b/i.test(request) && !/day after tomorrow/i.test(request)) return "Tomorrow in Malaysia is " + next + ".";
  if (/\bwhat (?:day|date) is (?:it|today)\b|today[’\x27]s date/i.test(request)) return "Today in Malaysia is " + dayLong(now) + ", " + today + ".";
  if (/\bwhat time is (?:it|now)|current time\b/i.test(request)) return "It is " + timeOf(now) + " in Malaysia.";
}

export function isRoomChange(text: string) {
  return /\b(change|switch|move|swap|replace|make it|another|different)\b/i.test(text)
    && /\b(classroom|room|booking|reservation|[NSEW]\s*\d{3})\b/i.test(text)
    && !/\b(club|event|workshop|cancel|equipment|chairs|tables)\b/i.test(text);
}

export async function roomChange(text: string, bookings: readonly LibraryBooking[], lastId: string | undefined,
  load: (date: string) => Promise<LibraryDay>, now = new Date()) {
  const upcoming = bookings.filter(b => checkCancel(b, now).ok && !hasStarted(b.date, b.slot, now));
  const source = text.match(/\b(?:from|change|switch|move|swap|replace)\s+(?:room\s+)?([NSEW]\s*\d{3})\b/i)?.[1].replace(/\s/g, "").toUpperCase();
  const candidates = source ? upcoming.filter(b => b.roomId === source) : upcoming;
  const original = !source && lastId ? candidates.find(b => b.id === lastId) : candidates.length === 1 ? candidates[0] : undefined;
  if (!original) return { answer: "Which upcoming library booking should I change? Please give the original room and date." };
  const { date, slot, roomId } = original;
  const time = SLOTS[slot];
  const current = roomId + " on " + date + " from " + time.start + " to " + time.end;
  const unchanged = " Your booking remains " + current + ".";
  const parsed = parseRoomRequest(text, now);
  if (parsed.invalidParty) return { answer: "Please check the group size." + unchanged };
  const destination = text.match(/\b(?:to|for|with)\s+(?:room\s+)?([NSEW]\s*\d{3})\b/i)?.[1].replace(/\s/g, "").toUpperCase();
  const target = destination ?? (parsed.roomId === roomId && /\b(another|different)\b/i.test(text) ? undefined : parsed.roomId);
  const requestedDate = parseRelativeDate(text, now)?.date;
  if (target === roomId) return { answer: "That is the current room." + unchanged };
  if ((parsed.slots.length && !parsed.slots.includes(slot)) || (requestedDate && requestedDate !== date))
    return { answer: "I can switch rooms at the original time only." + unchanged };
  const day = await load(date);
  const rooms = day.rooms.filter(r => r.id !== roomId && (!target || r.id === target) && r.slots[slot]?.status === "available");
  const options = searchRooms({ ...day, rooms }, { category: target ? null : LIBRARY_ROOM_BY_ID[roomId].category,
    people: parsed.people, slots: [slot] }, bookings.filter(b => b.id !== original.id), now, rooms.length);
  const option = options.find(o => o.slot === slot);
  if (!option) return { answer: (target ?? "Another matching room") + " is unavailable at that time." + unchanged };
  return { original, option, answer: "Switch the local demo booking from " + current + " to " + option.roomId + " at the same time?" };
}
