import type { EntryDraft } from "./plans/entries.ts";

/** A "Remind me" choice in the message menu. Times are campus time (UTC+08:00). */
export type RemindOption = { id: "hour" | "tonight" | "tomorrow"; label: string; date: string; start: string };

const OFFSET_MS = 8 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, "0");

/** Campus date and time parts of an instant, so the menu reads the same on any device clock. */
function campusParts(at: Date): { date: string; minutes: number } {
  const local = new Date(at.getTime() + OFFSET_MS);
  return {
    date: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`,
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Up to three times to be reminded about a message: in about an hour (rounded up to the next
 * five minutes), tonight at 8 PM while that is still ahead, and tomorrow at 9 AM.
 */
export function remindOptions(now: Date): RemindOption[] {
  const { date, minutes } = campusParts(now);
  const out: RemindOption[] = [];
  const inHour = Math.ceil((minutes + 60) / 5) * 5;
  if (inHour < 24 * 60) out.push({ id: "hour", label: `In 1 hour (${clock(inHour)})`, date, start: clock(inHour) });
  if (minutes < 19 * 60) out.push({ id: "tonight", label: "Tonight at 8 PM", date, start: "20:00" });
  out.push({ id: "tomorrow", label: "Tomorrow at 9 AM", date: nextDay(date), start: "09:00" });
  return out;
}

/** A short plain title from a chat message: first line, markdown removed, kept under the reminder limit. */
export function reminderTitle(text: string, max = 80): string {
  const line = text
    .replace(/```[\s\S]*?```/g, " ")
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*(?:#+|[-*+]|\d+[.)])\s+/, "").replace(/[*_`>~]/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").trim())
    .find(Boolean) ?? "";
  const base = line.replace(/\s+/g, " ");
  const prefix = "Chat: ";
  const room = max - prefix.length;
  const body = base.length > room ? `${base.slice(0, room - 3).trimEnd()}...` : base;
  return body ? prefix + body : "";
}

/** The reminder the student saves when they pick a "Remind me" time. Nothing is saved by building it. */
export function reminderDraftFor(text: string, option: RemindOption): EntryDraft | null {
  const title = reminderTitle(text);
  if (!title) return null;
  return { kind: "reminder", title, date: option.date, start: option.start, end: "", place: "" };
}

/** What the Share action hands to the device share sheet, or copies when there is none. */
export function sharePayload(text: string, from: "agent" | "user"): { title: string; text: string } | null {
  const clean = text.trim();
  if (!clean) return null;
  return { title: from === "agent" ? "From XMUM Compass" : "My note in XMUM Compass", text: clean };
}
