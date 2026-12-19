import type { HubSection } from "../components/hub/sections";
import { closestWord, typoDistance } from "./spelling.ts";

const NAMES: Readonly<Record<string, HubSection>> = {
  timetable: "timetable", "time table": "timetable", "class schedule": "timetable",
  assignment: "assignments", assignments: "assignments", coursework: "assignments",
  map: "map", "campus map": "map",
  course: "courses", courses: "courses",
  club: "clubs", clubs: "clubs", events: "clubs", "clubs and events": "clubs", "clubs & events": "clubs",
  finance: "finance", fees: "finance",
  booking: "bookings", bookings: "bookings", "library booking": "bookings", "library bookings": "bookings", "study room": "bookings", "study rooms": "bookings",
  helpdesk: "helpdesk", "help desk": "helpdesk",
  "ge planner": "electives", elective: "electives", electives: "electives", "general electives": "electives", "electives planner": "electives",
};

/**
 * The campus tool a message asks to open, or null. A tool name on its own or a plain command counts, such as
 * "assignments" or "open asignment tab", so a question that merely mentions a tool still gets an answer.
 */
export function matchOpenTool(text: string): HubSection | null {
  let said = text.toLowerCase().replace(/[.!?]+$/, "").replace(/\s+/g, " ").trim();
  said = said.replace(/^(?:(?:please|pls|plz|can you|could you) )+/, "").replace(/ (?:please|pls|plz)$/, "");
  // "show" also means a dashboard layout change, so it needs "tab" or "page" to count
  const shown = said.match(/^show(?: me)? (.+) (?:tab|page)$/);
  if (shown) said = shown[1];
  else {
    const command = said.match(/^(go to|bring up|take me to) (.+)$/) ?? said.match(/^(\S+)(?: up)? (.+)$/);
    if (command && (command[1].includes(" ") || typoDistance(command[1], "open") <= 1)) said = command[2];
    said = said.replace(/ (?:tab|page|tool)$/, "");
  }
  said = said.replace(/^(?:the|my) /, "");
  const name = closestWord(said, Object.keys(NAMES));
  return name ? NAMES[name] : null;
}
