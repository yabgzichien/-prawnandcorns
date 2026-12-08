import { COURSE_BY_ID, sessionDate } from "../data/academics.ts";
import { DEMO_NOW, dueLabel } from "../time.ts";
import type { SystemId } from "../world/types.ts";
import type { CampusData } from "./view.ts";

type Input = {
  first: string;
  assistantName: string;
  data: CampusData;
  failed: readonly SystemId[];
  now?: Date;
};

/** Read-only first message. Unconnected example data must not be presented as a successful campus read. */
export function buildWelcomeBriefing({ first, assistantName, data, failed, now = DEMO_NOW }: Input) {
  const safeName = (name: string) => name.replace(/[*_`#]/g, "").trim();
  const fresh = (system: SystemId) => data.live.includes(system) && !failed.includes(system);
  const lines = [`Hi ${safeName(first) || "there"}, I'm ${safeName(assistantName) || "Compass"}.`];
  const suggestions: string[] = [];
  if (fresh("ac") || fresh("moodle")) lines.push("From your connected demo campus data:");
  if (fresh("moodle")) {
    const open = data.assignments.filter(a => a.status !== "submitted" && Number.isFinite(Date.parse(a.due))).sort((a, b) => Date.parse(a.due) - Date.parse(b.due));
    const overdue = open.filter(a => Date.parse(a.due) <= now.getTime());
    const upcoming = open.filter(a => Date.parse(a.due) > now.getTime());
    if (overdue.length) lines.push(`**Needs attention:** ${overdue.length === 1 ? overdue[0].title + " is overdue" : overdue.length + " assignments are overdue"}.`);
    if (upcoming.length) lines.push(`**Upcoming deadlines:** ${upcoming[0].title}, ${dueLabel(new Date(upcoming[0].due), now)}${upcoming.length > 1 ? ` (${upcoming.length - 1} more)` : ""}.`);
    if (!open.length) lines.push("**Deadlines:** No unfinished assignments in demo Moodle.");
    suggestions.push("What are my upcoming deadlines?", "Help me plan my week");
  }
  if (fresh("ac")) {
    const next = data.classes.filter(c => c.status !== "cancelled" && sessionDate(c).start > now).sort((a, b) => sessionDate(a).start.getTime() - sessionDate(b).start.getTime())[0];
    if (next) lines.push(`**Next class:** ${COURSE_BY_ID[next.courseId]?.title ?? next.courseId}, ${dueLabel(sessionDate(next).start, now)}, ${next.room}.`);
    else lines.push("**Timetable:** No more upcoming classes in the current demo timetable.");
    suggestions.push("Show my classes today");
  }
  if (!fresh("ac") && !fresh("moodle")) {
    lines.push("I don't have a successful read of your campus data. Connect it in Connections.");
    suggestions.push("What can you help me with?");
  } else if (!fresh("ac") || !fresh("moodle")) {
    lines.push(`${fresh("ac") ? "Moodle" : "Academic Centre"} is not connected, so this briefing is partial.`);
  }
  if (failed.length) lines.push("Some systems couldn't be read. Retry from Connections.");
  return { text: lines.join("\n\n"), suggestions: suggestions.slice(0, 3) };
}
