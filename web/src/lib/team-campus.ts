import { acConnector, moodleConnector } from "./connectors/connectors.ts";
import { isClass, isDeadline, type ConnectorEnv } from "./connectors/types.ts";
import { parseEventRequest } from "./events/request.ts";
import type { Decisions, EventApplication } from "./events/types.ts";
import { briefingRooms, count, kickoff } from "./run-committee.ts";
import { atDay, dateShort, timeOf, WEEK_START } from "./time.ts";
import { isGreeting, type CampusCheck } from "./team.ts";

type Source = CampusCheck["source"];
type Inputs = {
  previous?: string[]; text: string; role?: string; running: boolean; direct: boolean;
  env: ConnectorEnv; submitted: string[]; all: EventApplication[]; decisions: Decisions;
};

export async function campusChecks({ previous = [], text, role, running, direct, env, submitted, all, decisions }: Inputs): Promise<CampusCheck[]> {
  if (isGreeting(text)) return [];
  const sources = new Set<Source>();
  if (running) {
    if (role === "Run director") sources.add("AC");
    if (role === "Marshal lead") sources.add("Moodle");
    if (role === "Venue coordinator" || role === "Marshal lead") sources.add("Venues");
  }
  if (!running || direct || !sources.size) {
    if (/\bac\b|timetable|classes|课表|上课/i.test(text)) sources.add("AC");
    if (/moodle|deadlines?|assignments?|作业|截止/i.test(text)) sources.add("Moodle");
    if (/room|venue|场地|教室/i.test(text)) sources.add("Venues");
  }
  if (!sources.size) return [];
  const request = parseEventRequest(text);
  const recent = running ? [...previous, kickoff] : [];
  const preset = recent.map(t => parseEventRequest(t)).find(r => r.date && r.start && r.end);
  const date = request.date || preset?.date || "";
  const start = request.start || preset?.start || "";
  const end = request.end || preset?.end || "";
  const total = count(text) || recent.map(count).find(n => n > 0) || 0;
  const day = new Date(date + "T00:00:00+08:00");
  const index = (day.getTime() - WEEK_START.getTime()) / 86400000;

  async function lookup(source: Source): Promise<string> {
    if (source === "Venues") {
      if (!date || !start || !end || !total) return "Need date, times and total attendance.";
      const { setup, available, smaller } = briefingRooms({...request,date,start,end}, total, all, decisions);
      const fits = available.slice(0, 2).map(v => v.id + " seats " + v.capacity + " (" + (v.capacity-total) + " spare)");
      return date + " " + setup + "-" + end + " incl. setup, " + total + " people, " +
        (fits.join("; ") || "No matching room") + ". " +
        (smaller ? smaller.id + " holds only " + smaller.capacity + ". " : "") +
        "Excludes occupied and pending rooms. No reservation.";
    }
    const result = await (source === "AC" ? acConnector : moodleConnector).fetch(env);
    if (!result.ok) {
      if (result.error.outageEvent) env.outageSeen.push(result.error.outageEvent);
      return "Unavailable. Conflicts unknown. Try again.";
    }
    if (source === "AC") {
      const covered = index >= 0 && index < 7;
      const classes = result.items.filter(isClass).filter(c => c.status !== "cancelled" &&
        (!date || c.day === ((index % 7) + 7) % 7)).sort((a,b) => a.day-b.day || a.start.localeCompare(b.start));
      const slots = classes.slice(0, 8).map(c => dateShort(atDay(c.day,c.start)) + " " + c.courseCode + " " +
        c.start + "-" + c.end + " " + c.room + (covered && start < c.end && end > c.start ? " (clash)" : ""));
      return dateShort(WEEK_START) + "-" + dateShort(atDay(6,"00:00")) + " only. " +
        (date && !covered ? date + " unconfirmed. Reference only: " : "") + (slots.join("; ") || "No matching classes listed.");
    }
    const tasks = result.items.filter(isDeadline).filter(t => !t.submitted && !submitted.includes(t.id.split(":").at(-1)!))
      .sort((a,b) => Date.parse(a.due)-Date.parse(b.due));
    const sameDay = tasks.filter(t => t.due.startsWith(date) && date);
    const upcoming = tasks.filter(t => Date.parse(t.due) >= Date.parse(env.now()));
    const show = sameDay.length ? sameDay : upcoming.length ? upcoming : tasks.slice(-2);
    return (date && !sameDay.length ? date + " unconfirmed. " : "") + "Known deadlines: " +
      (show.slice(0,3).map(t => t.courseCode + " " + t.title.slice(0,80) + ", " + dateShort(new Date(t.due)) + " " + timeOf(new Date(t.due))).join("; ") || "none listed.");
  }

  return Promise.all([...sources].map(async source => ({source, detail: (await lookup(source)).slice(0,600)})));
}
