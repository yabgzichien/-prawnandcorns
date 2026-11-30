"use client";

import { ArrowRight, CalendarX2, ChevronDown, Clock, DoorOpen } from "lucide-react";
import { COURSE_BY_ID, sessionDate, type ClassSession, type Notice } from "@/lib/data/academics";
import { dayShort, dateShort } from "@/lib/time";

/** Use linked timetable records, not guesses extracted from notification prose. */
export function NoticeRow({ notice, classes }: { notice: Notice; classes: readonly ClassSession[] }) {
  const linked = classes.filter(c => c.noticeId === notice.id);
  const changed = linked.find(c => c.status === "room-changed" || c.status === "cancelled");
  const replacement = linked.find(c => c.status === "makeup");
  const when = (c: ClassSession) => `${dayShort(sessionDate(c).start)} ${dateShort(sessionDate(c).start)}, ${c.start} to ${c.end}`;
  const title = changed ? `${COURSE_BY_ID[changed.courseId]?.code ?? changed.courseId} ${changed.kind}` : notice.title;
  const Icon = notice.kind === "cancellation" ? CalendarX2 : notice.kind === "room" ? DoorOpen : Clock;
  const tone = notice.kind === "cancellation" ? "bg-red-soft text-red" : notice.kind === "room" ? "bg-orange-soft text-orange" : "bg-accent-soft text-accent";
  return <details className="group min-w-0">
    <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 rounded-xl py-2 focus-visible:outline-2 focus-visible:outline-accent">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={17} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{title}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-label-2">
          {notice.kind === "cancellation" && <><strong className="text-red">Cancelled</strong>{changed && <span>{when(changed)}</span>}</>}
          {notice.kind === "room" && (changed?.originalRoom ? <><span className="line-through">{changed.originalRoom}</span><ArrowRight size={12} aria-hidden /><strong className="text-label">{changed.room}</strong></> : "Room changed")}
          {notice.kind === "admin" && "Academic notice"}
        </span>
      </span>
      <ChevronDown size={16} className="shrink-0 text-label-2 transition-transform group-open:rotate-180" aria-hidden />
    </summary>
    <div className="mb-2 ml-0 space-y-2 rounded-xl bg-surface-2 px-3 py-2.5 sm:ml-11">
      {replacement && <div><p className="text-xs font-semibold text-accent">Make-up class</p><p className="text-sm font-medium">{when(replacement)}</p><p className="text-xs text-label-2">{replacement.room}</p></div>}
      <p className="text-sm leading-relaxed text-label-2">{notice.body}</p>
      <p className="text-xs text-label-2">{notice.source}</p>
    </div>
  </details>;
}
