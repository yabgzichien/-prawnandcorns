import type { ClassSession } from "./data/academics.ts";
import type { Club } from "./data/life.ts";

/** The demo club list gives a start time only, so a meeting is assumed to last this long. */
export const ASSUMED_CLUB_MEETING_MINUTES = 60;

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

export type ClubClash = { club: Club; session: ClassSession };

/**
 * Which clubs hold their weekly meeting while the student has a class. Plain code, so the agent can say
 * whether a club clashes only because this ran. A cancelled class does not count. A meeting time the
 * code cannot read (not "Wed 19:00") is skipped, never reported as free or as a clash.
 */
export function clubClashes(clubs: readonly Club[], classes: readonly ClassSession[]): ClubClash[] {
  const found: ClubClash[] = [];
  for (const club of clubs) {
    const m = club.meets.match(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+(\d{1,2}):(\d{2})/i);
    if (!m) continue;
    const day = DAYS.indexOf(m[1].toLowerCase());
    const start = Number(m[2]) * 60 + Number(m[3]);
    const end = start + ASSUMED_CLUB_MEETING_MINUTES;
    const session = classes.find((c) => c.day === day && c.status !== "cancelled" && minutes(c.start) < end && start < minutes(c.end));
    if (session) found.push({ club, session });
  }
  return found;
}
