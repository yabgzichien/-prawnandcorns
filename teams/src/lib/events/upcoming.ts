import { EVENTS, type EventItem } from "../data/life.ts";
import { DEMO_NOW } from "../time.ts";

/** The dashboard and assistant use the same fictional event list and demo clock. */
export function upcomingCampusEvents(now: Date = DEMO_NOW): EventItem[] {
  return EVENTS.filter(event => Date.parse(`${event.date}T${event.end}:00+08:00`) > now.getTime())
    .sort((a, b) => `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`));
}

export function isUpcomingCampusEventsQuery(prompt: string): boolean {
  const words = prompt.toLowerCase();
  return /\b(upcoming|next|coming up)\b.*\b(club|campus)\b.*\bevents?\b|\b(club|campus)\b.*\bevents?\b.*\b(upcoming|next|coming up)\b/.test(words);
}
