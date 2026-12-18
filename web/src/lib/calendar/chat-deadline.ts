import type { Assignment } from "../data/academics.ts";
import { ymd } from "../library/policy.ts";
import { DEMO_NOW, timeOf } from "../time.ts";

const NEXT_TWELVE_HOURS = 12 * 60 * 60 * 1000;

export function chatDeadlineNudge(
  assignments: readonly Assignment[],
  doneIds: readonly string[],
  dismissed: readonly string[],
  moodleAvailable: boolean,
  now = DEMO_NOW,
) {
  if (!moodleAvailable) return null;
  const time = now.getTime();
  const today = ymd(time);
  const done = new Set(doneIds);
  const hidden = new Set(dismissed);
  // A dismissal applies to this exact deadline, not a future change to it.
  const next = assignments
    .map(item => ({ item, due: Date.parse(item.due), key: `assignment:chat-due:${item.id}:${item.due}` }))
    .filter(({ item, due }) =>
      item.status !== "submitted" && item.status !== "overdue" && !done.has(item.id) &&
      due > time && due - time <= NEXT_TWELVE_HOURS && ymd(due) === today,
    )
    .sort((a, b) => a.due - b.due || b.item.weight - a.item.weight || a.item.id.localeCompare(b.item.id))[0];
  return next && !hidden.has(next.key) ? { id: next.item.id, title: next.item.title, time: timeOf(new Date(next.due)), key: next.key } : null;
}
