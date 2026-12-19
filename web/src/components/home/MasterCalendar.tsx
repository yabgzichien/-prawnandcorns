"use client";

import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Hourglass, Plus } from "lucide-react";
import { daysFrom, monthLabel, monthStartOf, weekStartOf, type TimelineItem } from "@/lib/calendar/timeline";
import { addDays, dateLabel } from "@/lib/events/checks";
import { ymd } from "@/lib/library/policy";
import { draftFromEvent, draftFromReminder, draftFromTodo, emptyDraft, hourAfter } from "@/lib/plans/entries";
import { ItemTarget, MonthGrid, WeekGrid, type CalendarActions, type EntryRef } from "./CalendarGrid";
import { CardInfo } from "./CardInfo";
import { EventPopup } from "./EventPopup";
import { TodoPanel } from "./TodoPanel";
import { useTimeline } from "./useTimeline";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { EntrySheet, type Editor } from "@/components/plans/EntrySheet";
import { CardTitle, Segmented } from "@/components/ui/kit";

type View = "today" | "week" | "month";
const VIEWS: { value: View; label: string }[] = [
  { value: "today", label: "To-do" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const TODAY = ymd(DEMO_NOW.getTime());

/** The next whole hour after the demo time, for an event added today. Other days start at nine. */
const defaultStart = (date: string) => (date === TODAY ? `${String(Math.min(23, Number(timeOf(DEMO_NOW).slice(0, 2)) + 1)).padStart(2, "0")}:00` : "09:00");

/** True once the page is running in the browser, so a portal into the body is allowed. */
const useInBrowser = () => useSyncExternalStore(() => () => {}, () => true, () => false);

/** Everything that is going to happen, in a week grid or a month grid, with a categorized to-do list. The student can add, edit and tick things off; everything else opens the page that owns it. */
export function MasterCalendar({ initialDate }: { initialDate?: string } = {}) {
  const { personalEvents, reminders, todos, setTodoDone, removeStudySession } = useApp();
  const items = useTimeline();
  // Keep the initial server and hydration render visible and motion-free.
  const reduce = useMediaQuery("(prefers-reduced-motion: reduce)", true);
  const calendarRoot = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const root = calendarRoot.current;
    if (!root) return;
    const measure = () => setNarrow(root.clientWidth < 700);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  const inBrowser = useInBrowser();
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(initialDate ?? TODAY);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detail, setDetail] = useState<TimelineItem | null>(null);

  useEffect(() => {
    const onSelectView = (event: Event) => {
      const nextView = (event as CustomEvent<View>).detail;
      if (nextView === "today" || nextView === "week" || nextView === "month") {
        setView(nextView);
        setAnchor(TODAY);
        setDetail(null);
      }
    };
    window.addEventListener("compass:calendar-view", onSelectView);
    return () => window.removeEventListener("compass:calendar-view", onSelectView);
  }, []);

  const overdue = items.filter((i) => i.state === "overdue" && i.kind !== "todo");

  const count = narrow ? 3 : 7;
  const days = daysFrom(narrow ? anchor : weekStartOf(anchor), count);
  const step = (dir: 1 | -1) => setAnchor((a) => (view === "month" ? monthStartOf(a, dir) : addDays(narrow ? a : weekStartOf(a), dir * count)));
  const label = view === "month" ? monthLabel(anchor) : `${dateLabel(days[0])} to ${dateLabel(days[days.length - 1])}`;
  const unit = view === "month" ? "month" : narrow ? "3 days" : "week";

  const openCreate = useCallback((date: string, start: string) => {
    setEditor((cur) => ({ draft: { ...emptyDraft("event", date, start, hourAfter(start)) }, mode: "create", key: (cur?.key ?? 0) + 1 }));
  }, []);
  const openEdit = useCallback((ref: EntryRef) => {
    const draft = ref.kind === "event" ? personalEvents.find((e) => e.id === ref.id) && draftFromEvent(personalEvents.find((e) => e.id === ref.id)!)
      : ref.kind === "reminder" ? reminders.find((r) => r.id === ref.id) && draftFromReminder(reminders.find((r) => r.id === ref.id)!)
      : todos.find((t) => t.id === ref.id) && draftFromTodo(todos.find((t) => t.id === ref.id)!);
    if (draft) setEditor((cur) => ({ draft, mode: "edit", key: (cur?.key ?? 0) + 1 }));
  }, [personalEvents, reminders, todos]);
  const actions: CalendarActions = useMemo(() => ({ onEdit: openEdit, onCreate: openCreate, onToggleTodo: setTodoDone, onOpen: setDetail }), [openEdit, openCreate, setTodoDone]);
  const addDate = view === "week" && !days.includes(TODAY) ? days[0] : TODAY;
  // A saved study session is not editable here, but the student can take it away, with the same Undo a deleted entry gets.
  const removableSession = detail?.sessionId;

  return (
    <div ref={calendarRoot} className="flex min-h-0 min-w-0 flex-col">
      <CardTitle
        icon={<CalendarDays size={19} className="text-accent" />}
        title="Master calendar"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => openCreate(addDate, defaultStart(addDate))} aria-label="Add to calendar or to-do" className="press btn btn-sm btn-primary"><Plus size={16} /> Add</button>
            <Segmented label="Calendar view" value={view} options={VIEWS} onChange={setView} />
          </div>
        }
      />

      {initialDate && anchor === initialDate && view === "week" && (
        <section aria-label="Saved on this day" className="my-3 rounded-xl bg-accent-soft px-4 py-3">
          <h3 className="font-semibold">{dateLabel(anchor)}</h3>
          {items.filter(item => item.saved && item.date === anchor).map(item => (
            <p key={item.id} className="mt-1 break-words">
              {!item.allDay && <span className="mr-2 tabular-nums">{item.start.slice(11, 16)}{item.end && " to " + item.end.slice(11, 16)}</span>}
              {item.title}
            </p>
          ))}
          {!items.some(item => item.saved && item.date === anchor) && <p>No saved items on this day.</p>}
        </section>
      )}
      {view !== "today" && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button type="button" title="Go to today’s date" onClick={() => setAnchor(TODAY)} className="press btn btn-sm btn-plain">Today</button>
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${unit}`} className="press grid h-9 w-9 place-items-center rounded-full bg-surface-2 ring-1 ring-sep"><ChevronLeft size={18} /></button>
            <button type="button" onClick={() => step(1)} aria-label={`Next ${unit}`} className="press grid h-9 w-9 place-items-center rounded-full bg-surface-2 ring-1 ring-sep"><ChevronRight size={18} /></button>
            <h3 className="t-headline ml-1 min-w-0 flex-1 !text-[1.05rem]" aria-live="polite">{label}</h3>
          </div>
          <OverdueNotice items={overdue} actions={actions} />
          <motion.div key={`${view}:${view === "month" ? anchor.slice(0, 7) : days[0]}:${narrow}`} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
            {view === "week"
              ? <WeekGrid items={items} days={days} today={TODAY} narrow={narrow} actions={actions} />
              : <MonthGrid items={items} anchor={anchor} today={TODAY} narrow={narrow} onOpenDay={(d) => { setAnchor(d); setView("week"); }} />}
          </motion.div>
        </>
      )}

      <div hidden={view !== "today"}><TodoPanel onEdit={openEdit} onAddDate={setAnchor} /></div>

      <div className="relative h-6">
        <CardInfo label="Master calendar information">
          Times are in Malaysia time. Classes show this week only, because the timetable covers one week. Entries marked saved in this browser are yours: you can add, change and remove them, and they stay on this device. Nothing here is sent to the university.
        </CardInfo>
      </div>

      {inBrowser && createPortal(<EventPopup item={detail} onClose={() => setDetail(null)} onRemove={removableSession ? () => { removeStudySession(removableSession); setDetail(null); } : undefined} />, document.body)}
      <EntrySheet editor={editor} onClose={() => setEditor(null)} onDate={setAnchor} />
    </div>
  );
}


function OverdueNotice({ items, actions }: { items: TimelineItem[]; actions: CalendarActions }) {
  if (!items.length) return null;
  const label = (
    <span className="flex shrink-0 items-center gap-1.5 font-semibold text-red">
      <Hourglass size={16} strokeWidth={1.75} aria-hidden />
      {items.length} overdue
    </span>
  );
  const row = "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm text-label hover:bg-surface-2";
  const link = (item: TimelineItem, single = false) => (
    <ItemTarget key={item.id} item={item} actions={actions} className={row}>
      {single && label}
      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{item.title}</span>
      <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-label-2" aria-hidden />
    </ItemTarget>
  );
  return (
    <section aria-label="Overdue items" className="mb-2 rounded-lg border border-sep">
      {items.length === 1 ? link(items[0], true) : (
        <details className="group/overdue">
          <summary className={row + " cursor-pointer list-none [&::-webkit-details-marker]:hidden"}>
            {label}
            <span className="min-w-0 flex-1 truncate font-medium">View all</span>
            <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-label-2 group-open/overdue:rotate-90" aria-hidden />
          </summary>
          <div className="divide-y divide-sep border-t border-sep">{items.map(item => link(item))}</div>
        </details>
      )}
    </section>
  );
}
