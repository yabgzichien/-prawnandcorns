"use client";

import { sessionDate } from "@/lib/data/academics";
import { upcomingClasses } from "@/lib/schedule";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { Fragment, useCallback, useEffect, useRef, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MapPin, BookOpen, Bookmark, CalendarDays, CalendarRange, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, GraduationCap, Hourglass, Plus, Users, Wallet, X, type LucideIcon } from "lucide-react";
import { daysFrom, groupTimeline, isPast, monthLabel, monthStartOf, timeText, weekStartOf, type DayGroup, type TimelineItem } from "@/lib/calendar/timeline";
import { addDays, dateLabel } from "@/lib/events/checks";
import { ymd } from "@/lib/library/policy";
import { draftFromEvent, draftFromReminder, draftFromTodo, emptyDraft, hourAfter, type EntryDraft } from "@/lib/plans/entries";
import { ItemTarget, MonthGrid, TodoCheck, WeekGrid, type CalendarActions, type EntryRef } from "./CalendarGrid";
import { CardInfo } from "./CardInfo";
import { EventPopup } from "./EventPopup";
import { TodoPanel } from "./TodoPanel";
import { useTimeline } from "./useTimeline";
import { SPRING } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { EntryEditor } from "@/components/plans/EntryEditor";
import { Sheet } from "@/components/ui/Sheet";
import { CardTitle, Pill, Segmented, toneClass } from "@/components/ui/kit";

const ICON: Record<TimelineItem["kind"], LucideIcon> = { class: BookOpen, deadline: Hourglass, exam: GraduationCap, fee: Wallet, event: Users, semester: CalendarRange, saved: Bookmark, todo: CheckSquare };
type View = "today" | "week" | "month";
const VIEWS: { value: View; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const TODAY = ymd(DEMO_NOW.getTime());

/** The next whole hour after the demo time, for an event added today. Other days start at nine. */
const defaultStart = (date: string) => (date === TODAY ? `${String(Math.min(23, Number(timeOf(DEMO_NOW).slice(0, 2)) + 1)).padStart(2, "0")}:00` : "09:00");

/** True once the page is running in the browser, so a portal into the body is allowed. */
const useInBrowser = () => useSyncExternalStore(() => () => {}, () => true, () => false);

type Editor = { draft: EntryDraft; mode: "create" | "edit"; key: number };

/** Everything that is going to happen, as a daily list, a week grid or a month grid. The student can add, edit and tick things off; everything else opens the page that owns it. */
export function MasterCalendar() {
  const { personalEvents, reminders, todos, saveEntry, deleteEntry, setTodoDone } = useApp();
  const items = useTimeline();
  const reduce = useReducedMotion();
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
  const [view, setView] = useState<View>("today");
  const [anchor, setAnchor] = useState(TODAY);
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

  const today = useMemo(() => groupTimeline(items, DEMO_NOW, "week").find((g) => g.isToday)!, [items]);
  const [showPast, setShowPast] = useState(false);
  const pastItems = today.items.filter(i => isPast(i, DEMO_NOW) && i.state !== "cancelled");
  const remaining = today.items.filter(i => !pastItems.includes(i));
  const agenda = { ...today, items: showPast ? today.items : remaining, nowIndex: showPast ? today.nowIndex : 0 };
  const overdue = items.filter((i) => i.state === "overdue");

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

      {view !== "today" && (
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-full bg-surface-2 p-1 ring-1 ring-sep">
              <button type="button" onClick={() => step(-1)} aria-label={`Previous ${unit}`} className="press grid h-8 w-8 place-items-center rounded-full text-label hover:bg-surface"><ChevronLeft size={17} /></button>
              <button type="button" title="Go to today’s date" onClick={() => setAnchor(TODAY)} className="press rounded-full px-3 py-1 text-xs font-semibold text-label hover:bg-surface">Today</button>
              <button type="button" onClick={() => step(1)} aria-label={`Next ${unit}`} className="press grid h-8 w-8 place-items-center rounded-full text-label hover:bg-surface"><ChevronRight size={17} /></button>
            </div>
            <h3 className="t-headline ml-1 min-w-0 flex-1 !text-[1.05rem]" aria-live="polite">{label}</h3>
          </div>
      )}
      <div>
        {view !== "today" ? (
          <>
          {overdue.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-red-soft px-3 py-2 text-[0.85rem] font-semibold text-red">
              <Hourglass size={15} className="shrink-0" aria-hidden /> <span>{overdue.length} overdue:</span>
              {overdue.map((i) => <ItemTarget key={i.id} item={i} actions={actions} className="press min-h-[28px] max-w-full rounded-md px-1 underline decoration-red/40 underline-offset-2 [overflow-wrap:anywhere]">{i.title}</ItemTarget>)}
            </div>
          )}
          <motion.div key={`${view}:${view === "month" ? anchor.slice(0, 7) : days[0]}:${narrow}`} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
            {view === "week"
              ? <WeekGrid items={items} days={days} today={TODAY} narrow={narrow} actions={actions} />
              : <MonthGrid items={items} anchor={anchor} today={TODAY} narrow={narrow} onOpenDay={(d) => { setAnchor(d); setView("week"); }} />}
          </motion.div>
        </>
      ) : (
        <>
          {overdue.length > 0 && <details className="mb-3 rounded-xl bg-red-soft px-3 py-2 text-red"><summary className="cursor-pointer text-sm font-semibold">{overdue.length} overdue</summary><div className="mt-1">{overdue.map(i => <ItemTarget key={i.id} item={i} actions={actions} className="press py-2 text-sm font-medium">{i.title}</ItemTarget>)}</div></details>}
          {pastItems.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPast(v => !v)}
              aria-expanded={showPast}
              className="press mb-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-label-2 ring-1 ring-sep/70 hover:bg-surface-3 hover:text-label"
            >
              <span>{showPast ? "Hide earlier items" : `Show earlier items (${pastItems.length})`}</span>
              <ChevronDown size={14} className={showPast ? "rotate-180 transition-transform" : "transition-transform"} aria-hidden />
            </button>
          )}
          <Group group={agenda} reduce={!!reduce} actions={actions} />
          <NextRoomLink />
        </>
      )}

      <div className="relative">
        <TodoPanel onEdit={openEdit} />

        <CardInfo label="Master calendar information">
          Demo data in Malaysia time. Classes show this week only, because the demo timetable covers one week. Entries marked saved in this browser are yours: you can add, change and remove them, and they stay on this device. Nothing here is sent to the university.
        </CardInfo>
      </div>
      </div>

      {inBrowser && createPortal(<EventPopup item={detail} onClose={() => setDetail(null)} />, document.body)}
      {inBrowser && createPortal(
        <Sheet open={!!editor} onClose={() => setEditor(null)} label={editor?.mode === "edit" ? "Edit entry" : "Add to calendar"} modalOnDesktop fitContent surfaceClassName="calendar-entry-sheet">
          {editor && (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-3 lg:pt-5">
                <h2 className="t-headline">{editor.mode === "edit" ? (editor.draft.kind === "todo" ? "Edit to-do" : editor.draft.kind === "reminder" ? "Edit reminder" : "Edit event") : "Add to your calendar"}</h2>
                <button type="button" onClick={() => setEditor(null)} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-label-2" aria-label="Close"><X size={18} aria-hidden /></button>
              </div>
              <div className="min-h-0 overflow-y-auto px-5">
                <EntryEditor
                  key={editor.key}
                  initial={editor.draft}
                  mode={editor.mode}
                  idPrefix="cal"
                  stickyActions
                  onCancel={() => setEditor(null)}
                  onDelete={editor.draft.id ? () => { deleteEntry(editor.draft.kind, editor.draft.id!); setEditor(null); } : undefined}
                  onSave={(d) => {
                    const r = saveEntry(d);
                    if (!r.ok) return r;
                    setEditor(null);
                    if (d.date) { setAnchor(d.date); if (d.date !== TODAY && view === "today") setView("week"); }
                    return { ok: true };
                  }}
                />
              </div>
            </>
          )}
        </Sheet>, document.body)}
    </div>
  );
}

function NextRoomLink() {
  const { data } = useCampus();
  const next = upcomingClasses(DEMO_NOW, data.classes).find(c => sessionDate(c).start >= DEMO_NOW && ymd(sessionDate(c).start.getTime()) === TODAY);
  return next ? <Link href={`/hub?section=map&focus=${next.room}`} className="press btn btn-sm btn-plain mt-2 self-start"><MapPin size={16} /> Find {next.room}</Link> : null;
}

function Group({ group, reduce, actions }: { group: DayGroup; reduce: boolean; actions: CalendarActions }) {
  const items = group.items;
  return (
    <motion.section
      aria-label={group.label}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={SPRING}
    >
      <h3 className={`t-eyebrow mb-1 ${group.overdue ? "!text-red" : ""}`}>{group.label}</h3>
      <ul className="space-y-1">
        {items.length === 0 && group.nowIndex === 0 && <NowLine />}
        {items.length === 0 && <li className="t-sub px-2 py-3">Nothing else is scheduled today.</li>}
        {items.map((item, i) => (
          <Fragment key={item.id}>
            {group.isToday && group.nowIndex === i && <NowLine />}
            <Row item={item} actions={actions} />
          </Fragment>
        ))}
        {group.isToday && items.length > 0 && group.nowIndex === items.length && <NowLine />}
      </ul>
    </motion.section>
  );
}

function NowLine() {
  return (
    <li aria-label={`Now, ${timeOf(DEMO_NOW)}`} className="flex items-center gap-2 px-2 py-1.5" style={{ color: "var(--red)" }}>
      <span className="inline-flex w-12 shrink-0 items-center justify-center rounded-full bg-red px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wide text-white sm:w-14">Now</span>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--red)" }} />
      <span aria-hidden className="h-px flex-1" style={{ background: "var(--red)", opacity: 0.55 }} />
      <span className="tnum text-[0.72rem] font-semibold">{timeOf(DEMO_NOW)}</span>
    </li>
  );
}

function Row({ item, actions }: { item: TimelineItem; actions: CalendarActions }) {
  const Icon = ICON[item.kind];
  const tone = toneClass[item.tone];
  const past = isPast(item, DEMO_NOW);
  const cancelled = item.state === "cancelled";
  const when = timeText(item).split(" to ");
  const pillTone = item.state === "cancelled" || item.state === "overdue" ? "red" : item.state === "changed" ? "orange" : item.state === "replacement" ? "green" : null;
  const body = (
    <>
      <span className="tnum w-14 shrink-0 text-sm font-semibold leading-tight text-label sm:w-20">
        {when[0]}{when[1] && <span className="block text-xs font-normal text-label-2">to {when[1]}</span>}
      </span>
      <span className={`h-9 w-1 shrink-0 rounded-full ${cancelled || item.state === "overdue" ? "bg-red" : tone.dot}`} aria-hidden />
      <span className={`hidden h-9 w-9 shrink-0 place-items-center rounded-xl sm:grid ${tone.bg} ${tone.fg}`} aria-hidden><Icon size={17} /></span>
      <span className="min-w-0 flex-1">
        <span className={`block text-[0.95rem] font-semibold leading-snug tracking-[-0.01em] [overflow-wrap:anywhere] ${cancelled || item.done ? "text-label-3 line-through" : ""}`}>{item.title}</span>
        <span className="block text-xs text-label-2 [overflow-wrap:anywhere]">
          {item.kind === "class" ? item.detail.split(", ").slice(1).join(", ") || item.detail : item.kind === "saved" ? item.label + (item.label === "Library booking" ? `, ${item.detail}` : "") : item.kind === "deadline" ? item.detail.split(", ")[0] : item.detail}
        </span>
        {pillTone && item.stateLabel && <span className="mt-1 block sm:hidden"><Pill tone={pillTone}>{item.stateLabel}</Pill></span>}
      </span>
      {pillTone && item.stateLabel && <span className="hidden shrink-0 sm:block"><Pill tone={pillTone}>{item.stateLabel}</Pill></span>}
    </>
  );
  return (
    <li style={{ opacity: past || item.done ? 0.8 : 1 }}>
      {item.kind === "todo" ? (
        <div className="flex items-center">
          <TodoCheck item={item} actions={actions} size={20} />
          <ItemTarget item={item} actions={actions} className="press-row flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-2">{body}</ItemTarget>
        </div>
      ) : (
        <ItemTarget item={item} actions={actions} className="press-row flex min-h-[44px] items-center gap-2 rounded-xl px-2 py-2">{body}</ItemTarget>
      )}
    </li>
  );
}
