"use client";
import { dismissOnBackdrop } from "@/components/ui/dialogBackdrop";

import Link from "next/link";
import { ClassDirections } from "../map/ClassDirections";
import { useRef, useState } from "react";
import { CalendarX2, DoorOpen, MapPin, Plus } from "lucide-react";
import { COURSE_BY_ID, type ClassSession } from "@/lib/data/academics";
import { PLACE_BY_ID, ROOM_BY_CODE } from "@/lib/data/campus";
import { atDay, dateShort } from "@/lib/time";
import { classesOn, TODAY_IDX, statusText } from "@/lib/schedule";
import { Item, PageHeader, Pill, Segmented, Stagger, toneClass } from "@/components/ui/kit";
import { ReplacementPanel } from "@/components/replacement/ReplacementPanel";
import { useApp } from "@/lib/state";
import { draftFromEvent, emptyDraft } from "@/lib/plans/entries";
import { EntrySheet, type Editor } from "@/components/plans/EntrySheet";
import { ymd } from "@/lib/library/policy";
import { useCampus } from "@/lib/sync/CampusProvider";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const HOURS = Array.from({ length: 11 }, (_, i) => 8 + i);

export function TimetableView({ initialDay, onDayChange }: { initialDay?: number | null; onDayChange?: (day: number | null) => void } = {}) {
  const [view, setView] = useState<"day" | "week">(initialDay === null || (initialDay === undefined && TODAY_IDX >= 5) ? "week" : "day");
  const [day, setDay] = useState(initialDay ?? (TODAY_IDX < 5 ? TODAY_IDX : 0));
  const { data } = useCampus();
  const list = classesOn(day, data.classes);
  const { personalEvents } = useApp();
  const [editor, setEditor] = useState<Editor | null>(null);
  const dates = WEEKDAYS.map((_, i) => ymd(+atDay(i, "12:00")));
  const events = personalEvents.filter(e => view === "day" ? e.start.startsWith(dates[day]) : dates.includes(e.start.slice(0, 10)))
    .sort((a, b) => a.start.localeCompare(b.start));
  return (
    <div>
      <PageHeader eyebrow="Semester 1, Week 10" title="Timetable" />

      <ReplacementPanel onShowDay={(d) => { setView("day"); setDay(d); onDayChange?.(d); }} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="View" value={view} onChange={v => { setView(v); onDayChange?.(v === "week" ? null : day); }} options={[{ value: "day", liveControl: "timetable_day", label: "Day" }, { value: "week", liveControl: "timetable_week", label: "Week" }]} />
        {view === "day" && (
          <div className="rail -mx-1 -mb-2 -mt-1 flex min-w-[min(266px,100%)] max-w-full flex-1 gap-1.5 overflow-x-auto p-1 pb-2 pr-2 [&>:first-child]:ml-auto" role="tablist" aria-label="Day">
            {WEEKDAYS.map((d, i) => {
              const dots = classesOn(i, data.classes).some((c) => c.status !== "normal");
              return (
                <button key={d} data-live-control={["monday", "tuesday", "wednesday", "thursday", "friday"][i]} role="tab" aria-selected={day === i} onClick={() => { setDay(i); onDayChange?.(i); }} className="press relative flex min-h-[56px] min-w-[46px] max-w-[58px] flex-1 basis-0 flex-col items-center justify-center rounded-2xl text-[0.8rem] font-semibold" style={{ background: day === i ? "var(--accent)" : "var(--surface)", color: day === i ? "var(--accent-fg)" : "var(--label)", boxShadow: "var(--shadow-sm)" }}>
                  <span className="opacity-70">{d}</span>
                  <span className="tnum text-[1.1rem] tracking-[-0.02em]">{23 + i}</span>
                  {dots && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full" style={{ background: day === i ? "var(--accent-fg)" : "var(--orange)" }} />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button type="button" className="press btn btn-tint min-h-11" onClick={() => setEditor({
          draft: emptyDraft("event", dates[day], "14:00", "15:00"), mode: "create", key: 0,
        })}><Plus size={20} strokeWidth={1.75} aria-hidden /> Add to calendar</button>
        <span className="t-caption">Personal entries stay in this browser.</span>
      </div>
      {events.length > 0 && <section aria-label="Personal events" className="mb-4 divide-y divide-sep">
        {events.map(event => <button key={event.id} type="button" className="press flex min-h-11 w-full flex-wrap items-center gap-x-3 py-2 text-left text-sm"
          onClick={() => setEditor({ draft: draftFromEvent(event), mode: "edit", key: 0 })}>
          <span className="tnum">{dateShort(new Date(event.start))}, {event.start.slice(11, 16)} to {event.end.slice(11, 16)}</span>
          <span className="min-w-0 break-words font-semibold">{event.title}</span>
          <span className="ml-auto text-accent">Edit</span>
        </button>)}
      </section>}
      <EntrySheet editor={editor} onClose={() => setEditor(null)} onDate={date => {
        const index = dates.indexOf(date);
        if (index >= 0 && view === "day") { setDay(index); onDayChange?.(index); }
      }} />

      {view === "day" ? (
        <Stagger key={day} className="space-y-3">
          {list.length === 0 && <p className="t-sub">No classes.</p>}
          {list.map((c) => {
            const course = COURSE_BY_ID[c.courseId];
            const t = toneClass[course.tone];
            const cancelled = c.status === "cancelled";
            const room = ROOM_BY_CODE[c.room];
            const notice = data.notices.find((n) => n.id === c.noticeId);
            return (
              <Item key={c.id}>
                <article className="card relative flex min-w-0 flex-wrap gap-4 p-4 sm:flex-nowrap sm:p-5">
                  <div className="w-14 shrink-0 text-right">
                    <p className="tnum text-[1.1rem] font-bold tracking-[-0.02em]" style={{ textDecoration: cancelled ? "line-through" : undefined, opacity: cancelled ? 0.5 : 1 }}>{c.start}</p>
                    <p className="tnum t-caption">{c.end}</p>
                  </div>
                  <span className={`w-1 shrink-0 rounded-full ${cancelled ? "bg-red" : t.dot}`} aria-hidden />
                  <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h3 className={`t-headline timetable-entry min-w-0 break-words ${cancelled ? "line-through opacity-50" : ""}`}>{course.title}</h3>
                      {c.status !== "normal" && <Pill tone={cancelled ? "red" : c.status === "makeup" ? "green" : "orange"}>{statusText(c)}</Pill>}
                    </div>
                    <p className="t-sub mt-0.5">{course.code} {c.kind} in {c.room}{room ? `, ${PLACE_BY_ID[room.place].name}` : ""}{c.status === "room-changed" ? ` (was ${c.originalRoom})` : ""}</p>
                    {notice && c.status !== "normal" && (
                      <p className="mt-3 flex min-w-0 gap-2 rounded-xl px-3 py-2 text-[0.85rem]" style={{ background: cancelled ? "var(--red-soft)" : "var(--orange-soft)" }}>
                        {cancelled ? <CalendarX2 size={16} className="mt-0.5 shrink-0 text-red" /> : <DoorOpen size={16} className="mt-0.5 shrink-0 text-orange" />}
                        <span className="min-w-0 flex-1 break-words">{notice.body}</span>
                      </p>
                    )}
                    {!cancelled && process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" && <div className="mt-3"><ClassDirections session={c} /></div>}
                  </div>
                  {!cancelled && <Link href={`/hub?section=map&focus=${c.room}`} aria-label={`Show ${c.room} on map`} className="press grid h-11 w-11 shrink-0 place-items-center self-start rounded-full bg-accent-soft text-accent max-sm:absolute max-sm:right-4 max-sm:top-4"><MapPin size={19} /></Link>}
                </article>
              </Item>
            );
          })}
        </Stagger>
      ) : (
        <WeekGrid classes={data.classes} days={WEEKDAYS} />
      )}
    </div>
  );
}

function WeekGrid({ classes, days }: { classes: readonly ClassSession[]; days: string[] }) {
  const rowH = 56;
  const details = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string>();
  const session = classes.find(c => c.id === selected && c.status !== "cancelled");
  return (
    <div className="card overflow-x-auto">
      <dialog ref={details} {...dismissOnBackdrop} aria-label="Class location" className="fixed inset-0 m-auto w-[min(460px,92vw)] rounded-2xl bg-surface p-4 text-label backdrop:bg-black/40">
        {session && <>
          <h3 className="t-headline">{COURSE_BY_ID[session.courseId].title}</h3>
          <p className="t-sub mb-3">{days[session.day]} {session.start} to {session.end}, {session.room}</p>
          <ClassDirections session={session} />
          <Link className="press btn btn-sm btn-plain mt-3" href={`/hub?section=map&focus=${session.room}`}>Show on map</Link>
        </>}
        <button type="button" className="press btn btn-sm btn-plain mt-3" onClick={() => details.current?.close()}>Close</button>
      </dialog>
      <div className="min-w-[720px] p-4">
        <div className="grid" style={{ gridTemplateColumns: `48px repeat(${days.length}, 1fr)` }}>
          <div />
          {days.map((d, i) => (
            <div key={d} className="pb-3 text-center"><p className="t-eyebrow">{d}</p><p className="tnum text-[1.15rem] font-bold" style={{ color: i === TODAY_IDX ? "var(--accent)" : undefined }}>{dateShort(atDay(i, "00:00")).split(" ")[0]}</p></div>
          ))}
        </div>
        <div className="relative grid" style={{ gridTemplateColumns: `48px repeat(${days.length}, 1fr)`, height: HOURS.length * rowH }}>
          <div className="relative">
            {HOURS.map((h, i) => <span key={h} className="tnum t-caption absolute right-2 -translate-y-1/2" style={{ top: i * rowH }}>{String(h).padStart(2, "0")}:00</span>)}
          </div>
          {days.map((d, di) => (
            <div key={d} className="relative border-l border-sep">
              {HOURS.map((h, i) => <div key={h} className="absolute inset-x-0 border-t border-sep" style={{ top: i * rowH }} />)}
              {classesOn(di, classes).map((c) => {
                const [sh, sm] = c.start.split(":").map(Number);
                const [eh, em] = c.end.split(":").map(Number);
                const top = ((sh - 8) * 60 + sm) / 60 * rowH;
                const h = ((eh * 60 + em) - (sh * 60 + sm)) / 60 * rowH;
                const course = COURSE_BY_ID[c.courseId];
                const t = toneClass[course.tone];
                const cancelled = c.status === "cancelled";
                const content = <>
                    <span className={`block font-bold ${cancelled ? "line-through" : ""}`}>{course.code}</span>
                    <span className="block opacity-80">{c.kind} in {c.room}</span>
                  </>;
                const layout = {
                  className: `press absolute inset-x-1 overflow-hidden rounded-lg px-2 py-1.5 text-[0.75rem] leading-tight ${cancelled ? "bg-red-soft text-red" : `${t.bg} ${t.fg}`}`,
                  style: { top: top + 2, height: h - 4, outline: c.status !== "normal" && !cancelled ? "2px solid var(--orange)" : undefined }
                };
                if (!cancelled && process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes") {
                  return <button key={c.id} type="button" aria-haspopup="dialog" {...layout}
                    onClick={() => { setSelected(c.id); details.current?.showModal(); }}>{content}</button>;
                }
                return (
                  <Link key={c.id} href={cancelled ? "/hub?section=timetable" : `/hub?section=map&focus=${c.room}`} {...layout}>{content}</Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
