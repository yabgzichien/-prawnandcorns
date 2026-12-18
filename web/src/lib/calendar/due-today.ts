import { withoutLeadingCourtesy } from "../courtesy.ts";
import type { Assignment } from "../data/academics.ts";
import { ymd } from "../library/policy.ts";
import { DEMO_NOW, timeOf } from "../time.ts";

export type TodayDeadline = Pick<Assignment, "id" | "courseId" | "title" | "weight"> & {
  time: string;
  passed: boolean;
  markedHere: boolean;
};

/** Whole, unambiguous requests only. Other dates and compound requests keep normal routing. */
export function isDueTodayQuery(prompt: string): boolean {
  const text = withoutLeadingCourtesy(prompt).trim().toLowerCase().replace(/[?!？。！]+$/u, "").trim();
  return /^(?:(?:what(?:'s| is| assignments are| homework is) due today)|(?:do i have (?:any assignments|anything) due today)|(?:assignments due today|deadlines today|today's deadlines))$/.test(text) ||
    /^(?:请问[，, ]*)?(?:(?:今天|今日)(?:还有|還有|有)?(?:什么|甚麼|哪些)(?:作业|功课|作業|功課)?(?:要交|要提交|到期)(?:吗|嗎)?|今天的截止日期)$/.test(text);
}

export function todayDeadlines(assignments: readonly Assignment[], submitted: readonly string[], now = DEMO_NOW): TodayDeadline[] {
  const day = ymd(now.getTime());
  return assignments
    .map(a => ({ a, at: Date.parse(a.due), markedHere: submitted.includes(a.id) }))
    .filter(({ a, at }) => a.status !== "submitted" && Number.isFinite(at) && ymd(at) === day)
    .sort((a, b) => Number(a.markedHere) - Number(b.markedHere) || a.at - b.at || b.a.weight - a.a.weight)
    .map(({ a, at, markedHere }) => ({ id: a.id, title: a.title, courseId: a.courseId, weight: a.weight,
      time: timeOf(new Date(at)), passed: at <= now.getTime(), markedHere }));
}
