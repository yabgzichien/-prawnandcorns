import { isTime } from "../events/checks.ts";
import { parseTimes } from "../events/request.ts";
import { GOAL_LIMITS, type ProtectedBlock } from "./types.ts";

/**
 * "Remember that I play badminton on Tuesday and Thursday from 5 to 7pm" becomes a routine block the student
 * can see and edit before it is saved. Plain code. Nothing here saves anything.
 */

export type PreferenceReading = {
  isRequest: boolean;
  block: ProtectedBlock | null;
  missing: ("days" | "time")[];
  notes: string[];
};

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const TRIGGER = /\b(remember (?:that )?|keep .{3,60}? free|protect (?:my )?|always keep|my routine|save (?:this )?routine|block out)\b/;
const NOUN = /\b(?:play|playing|do|doing|go to|going to|go for|attend|attending|have|having|for|join|joining)\s+(?:my\s+|the\s+|a\s+)?([a-z][a-z ]{2,28}?)(?=\s+(?:on|every|each|from|at|between|free|and then)\b|[,.;]|$)/;
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export function parsePreferenceRequest(text: string): PreferenceReading {
  const t = text.slice(0, 400).toLowerCase().replace(/\s+/g, " ").trim();
  const none: PreferenceReading = { isRequest: false, block: null, missing: [], notes: [] };
  if (!t || !TRIGGER.test(t) || /\?\s*$/.test(t)) return none;

  let days = DAYS.flatMap((d, i) => (new RegExp(`\\b${d}s?\\b|\\b${d.slice(0, 3)}\\b(?=\\s|,|$)`).test(t) ? [i] : []));
  if (/\bweekdays?\b/.test(t)) days = [0, 1, 2, 3, 4];
  else if (/\bweekends?\b/.test(t)) days = [5, 6];
  else if (/\b(every ?day|daily|each day)\b/.test(t)) days = [0, 1, 2, 3, 4, 5, 6];
  const range = parseTimes(t);
  const missing: PreferenceReading["missing"] = [];
  if (!days.length) missing.push("days");
  if (!isTime(range.start) || !isTime(range.end)) missing.push("time");

  const noun = t.match(NOUN)?.[1]?.trim().replace(/\b(mon|tues?|wed|thu(?:rs)?|fri|sat|sun)\w*$/i, "").trim() ?? "";
  const label = cap(noun && !DAYS.includes(noun) ? noun : "Routine").slice(0, GOAL_LIMITS.label);
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "routine";
  const block: ProtectedBlock = { id: `p-${slug}-${days.join("")}-${range.start.replace(":", "")}`, label, days, start: range.start || "17:00", end: range.end || "18:00" };
  const notes: string[] = [];
  if (missing.length) notes.push(`I still need ${missing.map((m) => (m === "days" ? "the days" : "the time")).join(" and ")}. Fill ${missing.length === 1 ? "it" : "them"} in below.`);
  return { isRequest: true, block, missing, notes };
}
