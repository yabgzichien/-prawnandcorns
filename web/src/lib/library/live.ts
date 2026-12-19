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

// Live captions can render a spoken zero as "oh" or O inside a room code.
function spokenRoomCodes(text: string) {
  return text.replace(/\b([NSEW])\s*(\d)\s*(?:oh?|0)\s*(\d)\b/gi, (_, wing, floor, door) => wing + floor + "0" + door);
}

export function isRoomChange(text: string) {
  text = spokenRoomCodes(text);
  return /\b(change|switch|move|swap|replace|make it|another|different)\b/i.test(text)
    && /\b(classroom|room|booking|reservation|[NSEW]\s*\d{3})\b/i.test(text)
    && !/\b(club|event|workshop|cancel|equipment|chairs|tables)\b/i.test(text);
}

export async function roomChange(text: string, bookings: readonly LibraryBooking[], lastId: string | undefined,
  load: (date: string) => Promise<LibraryDay>, now = new Date()) {
  text = spokenRoomCodes(text);
  const upcoming = bookings.filter(b => checkCancel(b, now).ok && !hasStarted(b.date, b.slot, now));
  const source = text.match(/\b(?:from|change|switch|move|swap|replace)\s+(?:room\s+)?([NSEW]\s*\d{3})\b/i)?.[1].replace(/\s/g, "").toUpperCase();
  const parsed = parseRoomRequest(text, now);
  const requestedDate = parseRelativeDate(text, now)?.date;
  const candidates = upcoming.filter(b => (!source || b.roomId === source) &&
    (!requestedDate || b.date === requestedDate) && (!parsed.slots.length || parsed.slots.includes(b.slot)));
  const original = !source && !requestedDate && !parsed.slots.length && lastId
    ? candidates.find(b => b.id === lastId)
    : candidates.length === 1 ? candidates[0] : undefined;
  if (!original) return { answer: candidates.length > 1
    ? "Which booking date do you mean? " + candidates.map(b => b.roomId + " on " + b.date).join(" or ") + "?"
    : "I couldn't match an upcoming booking. Nothing changed." };
  const { date, slot, roomId } = original;
  const time = SLOTS[slot];
  const current = roomId + " on " + date + " from " + time.start + " to " + time.end;
  const unchanged = " Your booking remains " + current + ".";
  if (parsed.invalidParty) return { answer: "Please check the group size." + unchanged };
  const destination = text.match(/\b(?:to|for|with)\s+(?:room\s+)?([NSEW]\s*\d{3})\b/i)?.[1].replace(/\s/g, "").toUpperCase();
  const target = destination ?? (parsed.roomId === roomId && (source || /\b(another|different)\b/i.test(text)) ? undefined : parsed.roomId);
  if (target === roomId) return { answer: "That is the current room." + unchanged };
  const day = await load(date);
  if (day.date !== date) return { answer: "Availability check failed." + unchanged };
  const rooms = day.rooms.filter(r => r.id !== roomId && (!target || r.id === target) && r.slots[slot]?.status === "available");
  const options = searchRooms({ ...day, rooms }, { category: target ? null : LIBRARY_ROOM_BY_ID[roomId].category,
    people: parsed.people ?? original.people ?? null, slots: [slot] }, bookings.filter(b => b.id !== original.id), now, rooms.length);
  const option = options.find(o => o.slot === slot);
  if (!option) return { answer: (target ?? "Another matching room") + " is unavailable at that time." + unchanged };
  return { original, option, answer: "Switch the local demo booking from " + current + " to " + option.roomId + " at the same time?" };
}

// A model may repeat a question without calling a tool. Only a generic
// room-change restatement and an explicit question about the same swap qualify.
export function repeatsRoomSwap(summary: string, user: string, assistant: string, now = new Date()) {
  const swap = summary.match(/^Switch the local demo booking from (\w+) on ([\d-]+) from (\d\d):00 to (\d\d):00 to (\w+) at the same time\?$/);
  if (!swap || !isRoomChange(user) || !/\b(another|different)\s+(classroom|room)\b/i.test(user)) return false;
  if (/\d|\b(no|not|don't|later|earlier|instead|except|if|unless|morning|afternoon|evening)\b/i.test(user) || parseRelativeDate(user, now, {includeLaterAsToday:false})) return false;
  const [, from, date, start, end, to] = swap;
  const question = assistant.toLowerCase().replace(/([nsew])\s+(?=\d{3})/g, "$1").replace(/\broom\s+/g, "").replace(/\./g, "").trim();
  const match = question.match(/^(?:right,? |okay,? |so,? )?(?:should i|shall i|would you like (?:me )?to|do you want (?:me )?to|want to) (?:switch|change|move|swap) (?:your booking )?(?:from )?(\w+) to (\w+)(.*?)\?$/);
  if (!match || match[1].toUpperCase() !== from || match[2].toUpperCase() !== to) return false;
  const [, tomorrow] = bookableDates(now);
  const day = date === tomorrow ? " tomorrow" : "";
  const hour = (h: string) => String(+h % 12 || 12) + (+h < 12 ? " am" : " pm");
  const tail = match[3].replace(/:00/g, "").replace(/(\d)(am|pm)/g, "$1 $2");
  return ["", day].some(d => ["", " at the same time", " at " + hour(start), " from " + hour(start) + " to " + hour(end)].some(t => tail === d + t));
}
