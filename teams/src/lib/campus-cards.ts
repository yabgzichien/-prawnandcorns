import type { AgentCard } from "./agent.ts";
import type { Assignment, ClassSession } from "./data/academics.ts";
import type { CampusData } from "./sync/view.ts";
import { atDay, dateShort, dayLong, DEMO_NOW } from "./time.ts";
import { classesOn, TODAY_IDX, upcomingClasses } from "./schedule.ts";

type Card<K extends AgentCard["kind"]> = Extract<AgentCard, { kind: K }>;
const days = Array.from({ length: 7 }, (_, i) => dayLong(atDay(i, "00:00")));

export function requestedDay(prompt: string) {
  if (/\btomorrow\b|明天/i.test(prompt)) return TODAY_IDX + 1;
  if (/\btoday\b|今天/i.test(prompt)) return TODAY_IDX;
  return days.findIndex(day => new RegExp(`\\b${day}\\b`, "i").test(prompt));
}

export function courseLocation(prompt: string) {
  if (!/\b(where|room|location|venue|classroom)\b|哪里|哪间/i.test(prompt)) return;
  return prompt.match(/\b[a-z]{2,5}\d{4}\b/i)?.[0].toLowerCase();
}

export function timetableCard(prompt: string, classes: readonly ClassSession[]): Card<"class" | "schedule"> | undefined {
  const day = requestedDay(prompt);
  const course = courseLocation(prompt);
  if (course) {
    const matches = classes.filter(c => c.courseId === course && (day < 0 || c.day === day));
    if (matches.length === 1) return { kind: "class", session: matches[0] };
    if (!matches.length || day < 0) return;
  }
  if (day < 0 && /\b(next|upcoming)\s+(class|lecture|lesson|tutorial)\b/i.test(prompt)) {
    const session = upcomingClasses(DEMO_NOW, classes)[0];
    if (session) return { kind: "class", session };
  }
  if (day < 0 && /\b(week|weekend)\b/i.test(prompt)) return;
  const index = day < 0 ? TODAY_IDX : day;
  const date = atDay(index, "00:00");
  return { kind: "schedule", label: dayLong(date) + " " + dateShort(date) + (index >= 7 ? " (regular weekly schedule)" : ""), items: classesOn(index, classes) };
}

export function openWeek(assignments: readonly Assignment[], submitted: readonly string[]) {
  const until = atDay(TODAY_IDX + 7, "00:00");
  return assignments.filter(a => !submitted.includes(a.id) && a.status !== "submitted" && new Date(a.due) < until).map(a => Date.parse(a.due) < DEMO_NOW.getTime() ? { ...a, status: "overdue" as const } : a);
}

export function rankDeadlines(items: readonly Assignment[]) {
  return [...items].sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
}

export function feeCard(fees: CampusData["fees"]): Card<"fees"> | undefined {
  const next = fees.dues.find(d => d.status === "upcoming");
  if (next) return { kind: "fees", due: next.amount, label: next.label, dueIso: next.due, paid: fees.paid, total: fees.tuitionTotal };
}
