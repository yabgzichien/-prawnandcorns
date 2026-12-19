import type { Member, Msg } from "./team.ts";
import type { Workspace } from "./conversations.ts";

import { freeVenues } from "./events/checks.ts";
import { draftFromRequest, parseEventRequest } from "./events/request.ts";
import type { EventApplication, Decisions } from "./events/types.ts";

export const committeeId = "running-club";
export const committeeTitle = "Running Club";
export const eventName = "Sunrise Lake Run briefing";
const crew: Member[] = [
  { name: "Aisha", role: "Run director", job: "Report AC timetable coverage and any clashes. Propose a check-in and route briefing plan, then ask Ben to verify the smallest suitable room. When consulted again, give the final headcount and one room code. Keep each reply under 35 words." },
  { name: "Ben", role: "Venue coordinator", job: "Compare the full headcount with the Compass venue results. Prefer the smallest room that fits everyone together. Show the seat margin, then ask Mei to check for missing people or constraints. Under 35 words." },
  { name: "Mei", role: "Marshal lead", job: "Mention known Moodle deadlines. Count runners, marshals and staff. Check whether the room would overflow and recommend one room by code. Ask Aisha for a final decision when appropriate. On a direct question, give the new total, venue and spare seats. Under 35 words." },
];

export function withCommittee(w: Workspace): Workspace {
  if (w.chats.some(c => c.id === committeeId)) return w;
  const used = new Set(w.agents.map(a => a.name.toLowerCase()));
  const names = crew.map(({ name }) => {
    let next = name;
    for (let i = 2; used.has(next.toLowerCase()); i++) next = name + i;
    used.add(next.toLowerCase());
    return next;
  });
  const people = crew.map((a, i) => ({
    ...a, name: names[i],
    job: a.job.replace(/\b(Aisha|Ben|Mei)\b/g, name => names[crew.findIndex(c => c.name === name)]),
  }));
  return {
    agents: [...people, ...w.agents],
    active: committeeId,
    chats: [{ id: committeeId, title: committeeTitle, members: names, history: [], pinned: true, updatedAt: 0 }, ...w.chats],
  };
}

export const kickoff = `@everyone Running Club needs one room for the Sunrise Lake Run briefing on 8 January 2027, 4–5 pm. We have 110 runners, 8 marshals and 2 staff. Choose the smallest room that fits everyone. Check each other's numbers and agree on a plan.`;
export function extraRunners(name: string) {
  return `@${name} Ten more runners just joined. For the Sunrise Lake Run briefing on 8 January 2027, 4–5 pm, we now have 120 runners, 8 marshals and 2 staff. Does the old room still fit? Recommend a room and give the spare seat count.`;
}

export function count(text: string) {
  const parts = ["runners", "marshals", "staff"].map(label => text.match(new RegExp("\\b(\\d+)\\s+" + label + "\\b", "i"))?.[1]);
  if (parts.every(Boolean)) return parts.reduce((n, v) => n + Number(v), 0);
  return parseEventRequest(text).participants;
}

export function briefingRooms(request: ReturnType<typeof parseEventRequest>, total: number, others: EventApplication[], decisions: Decisions) {
  const hour = Number(request.start.slice(0, 2));
  const setup = hour >= 9 ? String(hour - 1).padStart(2, "0") + request.start.slice(2) : request.start;
  const pool = freeVenues(request.date, setup, request.end, 1, others, decisions).filter(v => !v.asked);
  return { setup, available: pool.filter(v => v.capacity >= total), smaller: pool.findLast(v => v.capacity < total) };
}

// Only the current chat's most recent completed round can supply a handoff.
// The student provides the count. A model can suggest a room, never reserve it.
export function proposal(id: string, history: Msg[], others: EventApplication[], decisions: Decisions) {
  const root = history.findLast(m => m.from === "You");
  const last = history.at(-1);
  if (!root || !last || last.from === "You" || last.issue) return null;
  const replies = history.slice(history.lastIndexOf(root) + 1).filter(m => !m.issue);
  const running = id === committeeId && /sunrise lake run/i.test(root.text);
  const request = parseEventRequest(root.text);
  if (running) {
    const total = count(root.text);
    if (total < 1 || total > 500) return null;
    if (!request.date || !request.start || !request.end) return null;
    request.name = eventName;
    request.organisers = "Running Club";
    request.participants = total;

    const { available } = briefingRooms(request, total, others, decisions);
    const suggested = parseEventRequest(last.text).venueIds;
    const suitable = available.filter(v => suggested.includes(v.id));
    const room = suitable.length === 1 ? suitable[0] : available[0];
    if (!room) return null;
    request.venueIds = [room.id];
  } else if (!request.isEventRequest || !request.participants || !request.date || !request.start || !request.end) {
    return null;
  }
  const { draft } = draftFromRequest(request, others, decisions);
  if (!draft.lines.length) return null;
  if (running) draft.adviser = { name: "Dr Tan (demo)", email: "adviser@demo.invalid" };
  const notes = replies.slice(-3).reverse().map(m => m.from + " — " + m.text).join("\n");
  draft.description = (draft.name + "\n" + notes).slice(0, 600);
  return draft;
}
