import type { AgentContext } from "./agent.ts";
import { tasksFrom } from "./planning-demo.ts";
import { DEMO_NOW } from "./time.ts";

export function readVoiceCampusTool(name: string, ctx: Pick<AgentContext, "campus" | "timetable" | "assignments" | "submitted">): object {
  const meta = { source: "fictional_demo", demoNow: DEMO_NOW.toISOString(), timeZone: "Asia/Kuala_Lumpur" };
  if (name === "get_demo_timetable") {
    const classes = ctx.campus?.data.classes ?? ctx.timetable?.classes;
    if (!classes) return { ...meta, error: "Timetable unavailable." };
    return { ...meta, weekStart: "2026-11-23", classes: classes.map(c => ({ day: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][c.day], course: c.courseId.toUpperCase(), start: c.start, end: c.end, room: c.room, status: c.status })) };
  }
  if (name === "get_demo_assignments") {
    const assignments = ctx.campus?.data.assignments ?? ctx.assignments;
    if (!assignments) return { ...meta, error: "Assignments unavailable." };
    return { ...meta, tasks: tasksFrom(assignments, ctx.submitted) };
  }
  return { error: "This action is not available in voice. Continue in text chat for review and approval." };
}
