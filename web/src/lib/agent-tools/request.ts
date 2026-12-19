import type { CustomNotice } from "../world/storage.ts";
import type { AgentContext } from "../agent.ts";
import { STUDENT } from "../data/academics.ts";

/** Ordinary chat receives availability only. Custom mail has its own single-message preview. */
export function campusRequest(context: Pick<AgentContext, "submitted" | "studySessions" | "campus" | "library" | "personalEvents" | "joined" | "memory" | "memoryScope" | "gapOverrides" | "goals" | "preferences">) {
  const c = context.campus;
  return {
    submitted: context.submitted,
    studySessions: context.studySessions,
    goals: context.goals ?? [],
    preferences: context.preferences,
    reminders: (c?.plan.reminders ?? []).map(({ id, at }) => ({ id, at, title: "Reminder" })),
    joined: context.joined ?? [],
    studentName: STUDENT.name,
    library: context.library
      ? { events: context.library.events, bookings: context.library.bookings, cancelledBookings: context.library.cancelledBookings ?? [] }
      : { events: [], bookings: [], cancelledBookings: [] },
    personalEvents: (c?.plan.personalEvents ?? context.personalEvents ?? []).map(({ id, start, end }) => ({ id, start, end, title: "Personal event" })),
    ...(context.memory ? { memory: context.memory } : {}),
    ...(context.memoryScope ? { memoryScope: context.memoryScope } : {}),
    ...(context.gapOverrides ? { gapOverrides: context.gapOverrides } : {}),
    ...(c ? {
      campus: {
        asOf: c.asOf ?? {},
        changes: c.changes.filter(c => !c.id.includes("mail:notice:custom-")).map(({ id, system, since, now }) => ({ id, system, since, now })),
        failed: c.failed.map((f) => f.system),
        custom: [] as CustomNotice[],
      },
    } : {}),
  };
}
