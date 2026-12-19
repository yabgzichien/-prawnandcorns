"use client";

import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Hourglass, Plus } from "lucide-react";
import { daysFrom, monthLabel, monthStartOf, weekStartOf, type TimelineItem } from "@/lib/calendar/timeline";
import { addDays, dateLabel } from "@/lib/events/checks";
import { ymd } from "@/lib/library/policy";
import { draftFromEvent, draftFromReminder, draftFromTodo, emptyDraft, hourAfter, type EntryDraft } from "@/lib/plans/entries";
import { ItemTarget, MonthGrid, WeekGrid, type CalendarActions, type EntryRef } from "./CalendarGrid";
import { CardInfo } from "./CardInfo";
import { EventPopup } from "./EventPopup";
import { TodoPanel } from "./TodoPanel";
import { useTimeline } from "./useTimeline";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { EntryEditor } from "@/components/plans/EntryEditor";
import { Sheet } from "@/components/ui/Sheet";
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

type Editor = { draft: EntryDraft; mode: "create" | "edit"; key: number };

/** Everything that is going to happen, in a week grid or a month grid, with a categorized to-do list. The student can add, edit and tick things off; everything else opens the page that owns it. */
export function MasterCalendar() {
  const { personalEvents, reminders, todos, saveEntry, deleteEntry, setTodoDone, removeStudySession } = useApp();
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

      {view !== "today" && (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button type="button" title="Go to today’s date" onClick={() => setAnchor(TODAY)} className="press btn btn-sm btn-plain">Today</button>
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${unit}`} className="press grid h-9 w-9 place-items-center rounded-full bg-surface-2 ring-1 ring-sep"><ChevronLeft size={18} /></button>
            <button type="button" onClick={() => step(1)} aria-label={`Next ${unit}`} className="press grid h-9 w-9 place-items-center rounded-full bg-surface-2 ring-1 ring-sep"><ChevronRight size={18} /></button>
            <h3 className="t-headline ml-1 min-w-0 flex-1 !text-[1.05rem]" aria-live="polite">{label}</h3>
          </div>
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
      )}

      <div hidden={view !== "today"}><TodoPanel onEdit={openEdit} onAddDate={setAnchor} /></div>

      <div className="relative h-6">
        <CardInfo label="Master calendar information">
          Times are in Malaysia time. Classes show this week only, because the timetable covers one week. Entries marked saved in this browser are yours: you can add, change and remove them, and they stay on this device. Nothing here is sent to the university.
        </CardInfo>
      </div>

      {inBrowser && createPortal(<EventPopup item={detail} onClose={() => setDetail(null)} onRemove={removableSession ? () => { removeStudySession(removableSession); setDetail(null); } : undefined} />, document.body)}
      {inBrowser && createPortal(
        <Sheet open={!!editor} onClose={() => setEditor(null)} label={editor?.mode === "edit" ? "Edit entry" : "Add to calendar"} modalOnDesktop fitContent>
          {editor && (
            <>
              <div className="flex items-center justify-between px-5 pb-2 pt-3 lg:pt-5">
                <h2 className="t-headline">{editor.mode === "edit" ? (editor.draft.kind === "todo" ? "Edit to-do" : editor.draft.kind === "reminder" ? "Edit reminder" : "Edit event") : "Add to your calendar"}</h2>
                <button type="button" onClick={() => setEditor(null)} className="press btn btn-sm btn-plain">Close</button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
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
                    if (d.date) setAnchor(d.date);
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
