import type { Assignment } from "./data/academics.ts";
import type { Notification } from "./notifications.ts";
import type { Reminder } from "./updates/types.ts";

export const submissionRef = (id: string) => "submission:" + id;
export const localMinute = (ms: number) => new Date(ms + 8 * 3600000).toISOString().slice(0, 16);

export function submissionChoices(now: number, due: string) {
  const tonight = Date.parse(localMinute(now).slice(0,10) + "T20:00:00+08:00");
  const deadline = Date.parse(due);
  return [
    { label:"In 30 minutes", at:Math.ceil(now / 60000) * 60000 + 1800000 },
    { label:"Tonight at 20:00", at:tonight },
    { label:"1 hour before deadline", at:deadline - 3600000 },
  ].filter(c => c.at > now && (deadline <= now || c.at < deadline));
}

export function submissionNotices(reminders: Reminder[], assignments: Assignment[], observedAt: string): Notification[] {
  return reminders.flatMap((r): Notification[] => {
    if (!r.ref?.startsWith("submission:") || Date.parse(r.at) > Date.parse(observedAt)) return [];
    const task = assignments.find(a => submissionRef(a.id) === r.ref);
    if (!task || task.status === "submitted") return [];
    return [{key:r.id + ":" + r.at, icon:"deadline", source:"Submission reminder", text:r.title,
      at:r.at, href:"/hub?section=assignments", action:false, review:false}];
  });
}
