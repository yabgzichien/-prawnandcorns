import { nextWeek } from "./schedule.ts";
import type { AgentContext } from "./agent.ts";
import { tasksFrom } from "./planning-demo.ts";
import { timeOf, dayLong, WEEK_START, atDay } from "./time.ts";
import { ymd, bookableDates } from "./library/policy.ts";

export function readVoiceCampusTool(name: string, ctx: Pick<AgentContext, "campus" | "timetable" | "assignments" | "submitted">): object {
  const now = new Date();
  const [today, tomorrow] = bookableDates(now);
  const meta = { source: "fictional_demo", today, tomorrow, weekday: dayLong(now), time: timeOf(now), timeZone: "Asia/Kuala_Lumpur" };
  if (name === "get_malaysia_clock") {
    return { ...meta, source: "Asia/Kuala_Lumpur", tomorrowWeekday: dayLong(new Date(now.getTime() + 86400000)),
      localTime: timeOf(now) + " Malaysia time" };
  }
  if (name === "get_demo_timetable") {
    const classes = ctx.campus?.data.classes ?? ctx.timetable?.classes;
    if (!classes) return { ...meta, error: "Timetable unavailable." };
    return { ...meta, weekStart: ymd(WEEK_START.getTime()), regularNextWeek: nextWeek(classes).map(c => ({ date: ymd(atDay(c.day, "00:00").getTime()), course: c.courseId.toUpperCase(), start: c.start, end: c.end, room: c.room })), classes: classes.map(c => ({ date: ymd(atDay(c.day, "00:00").getTime()), day: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][c.day], course: c.courseId.toUpperCase(), start: c.start, end: c.end, room: c.room, status: c.status })) };
  }
  if (name === "get_demo_assignments") {
    const assignments = ctx.campus?.data.assignments ?? ctx.assignments;
    if (!assignments) return { ...meta, error: "Assignments unavailable." };
    return { ...meta, tasks: tasksFrom(assignments, ctx.submitted) };
  }
  return { error: "This action is not available in voice. Continue in text chat for review and approval." };
}
