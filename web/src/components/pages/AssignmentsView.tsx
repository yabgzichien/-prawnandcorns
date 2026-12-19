"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarPlus, Check, RefreshCw, Unplug } from "lucide-react";
import { COURSE_BY_ID, type Assignment } from "@/lib/data/academics";
import { dueLabel, relative, atDay } from "@/lib/time";
import { deadlinesICS, download } from "@/lib/ics";
import { SubmissionReminder } from "./SubmissionReminder";
import { useApp } from "@/lib/state";
import { SPRING } from "@/lib/hooks";
import { Item, PageHeader, Segmented, Stagger, toneClass } from "@/components/ui/kit";
import { ConsentSheet } from "@/components/connections/ConsentSheet";
import { useCampus } from "@/lib/sync/CampusProvider";
import { markedHereOnly, MOODLE_NOT_SUBMITTED } from "@/lib/sync/view";

type Filter = "open" | "done" | "all";
const COMPLETION_FEEDBACK_MS = 450;
const REFLOW = { duration: 0.2, ease: "easeOut" as const };

export function AssignmentsView({ initialAssignmentIds, initialShowAll, initialFilter, onContextChange }: { initialAssignmentIds?: string[]; initialShowAll?: boolean; initialFilter?: Filter; onContextChange?: (showAll: boolean, filter: Filter) => void } = {}) {
  const { submitted, toggleSubmitted, showToast } = useApp();
  const { data, connections, disconnect, syncNow, syncing, failed } = useCampus();
  const [focused, setFocused] = useState(Boolean(initialAssignmentIds?.length) && !initialShowAll);
  const ASSIGNMENTS = useMemo(() => focused && initialAssignmentIds ? data.assignments.filter(a => initialAssignmentIds.includes(a.id)) : data.assignments, [data.assignments, focused, initialAssignmentIds]);
  const moodle = connections.moodle ? "connected" : "disconnected";
  const moodleProblem = failed.some((f) => f.system === "moodle");
  const [filter, setFilter] = useState<Filter>(initialFilter ?? (initialAssignmentIds?.length ? "all" : "open"));
  const [recent, setRecent] = useState<string>();
  const ready = ASSIGNMENTS.find(a => a.id === recent && submitted.includes(a.id) && a.status !== "submitted");
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState<Set<string>>(() => new Set());
  const removalTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const filterTabs = useRef<HTMLDivElement>(null);
  const focusFilterOnChange = useRef(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    const timers = removalTimers.current;
    return () => { timers.forEach(timer => clearTimeout(timer)); timers.clear(); };
  }, []);

  useEffect(() => {
    if (!focusFilterOnChange.current) return;
    focusFilterOnChange.current = false;
    filterTabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
  }, [filter]);

  function changeFilter(next: Filter, moveFocus = false) {
    focusFilterOnChange.current = moveFocus;
    setFilter(next);
    onContextChange?.(!focused, next);
  }

  const isDone = (a: Assignment) => a.status === "submitted" || submitted.includes(a.id);
  function changeCompletion(a: Assignment, trigger: HTMLButtonElement) {
    const pending = removalTimers.current.get(a.id);
    if (pending !== undefined) clearTimeout(pending);
    removalTimers.current.delete(a.id);
    if (isDone(a)) {
      setLeaving(previous => { const next = new Set(previous); next.delete(a.id); return next; });
    } else {
      // Save immediately, but leave this row in place long enough to show the checked state.
      setLeaving(previous => new Set(previous).add(a.id));
      removalTimers.current.set(a.id, setTimeout(() => {
        removalTimers.current.delete(a.id);
        if (document.activeElement === trigger) filterTabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
        setLeaving(previous => { const next = new Set(previous); next.delete(a.id); return next; });
      }, COMPLETION_FEEDBACK_MS));
    }
    setRecent(isDone(a) ? undefined : a.id);
    toggleSubmitted(a.id);
  }

  const groups = useMemo(() => {
    const all = [...ASSIGNMENTS].sort((a, b) => new Date(a.due).getTime() - new Date(b.due).getTime());
    const inDoneGroup = (a: Assignment) => isDone(a) && (filter === "done" || !leaving.has(a.id));
    const list = all.filter((a) => filter === "all" || (filter === "done" ? isDone(a) : !inDoneGroup(a)));
    const weekEnd = atDay(7, "00:00");
    const g = [
      { title: "Overdue", tone: "red", items: list.filter((a) => !inDoneGroup(a) && a.status === "overdue") },
      { title: "This week", tone: "orange", items: list.filter((a) => !inDoneGroup(a) && a.status !== "overdue" && new Date(a.due) < weekEnd) },
      { title: "Later", tone: "blue", items: list.filter((a) => !inDoneGroup(a) && new Date(a.due) >= weekEnd) },
      { title: "Done", tone: "green", items: list.filter(inDoneGroup) },
    ];
    return g.filter((x) => x.items.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, submitted, ASSIGNMENTS, leaving]);

  const hasCompleted = ASSIGNMENTS.some(isDone);
  const hasOpen = ASSIGNMENTS.some(a => !isDone(a));
  const emptyTitle = groups.length ? null
    : ASSIGNMENTS.length === 0
      ? focused ? "These assignments are no longer available" : "No assignments to show"
      : filter === "open" ? (focused ? "No open assignments in this conversation" : "No open assignments")
      : "No completed assignments";
  const caughtUp = emptyTitle !== null && filter === "open" && !focused && hasCompleted;

  return (
    <div>
      <PageHeader eyebrow="Coursework" title="Assignments"
        action={<div className="flex flex-wrap gap-2">
          {moodle === "connected" ? <>
            <button onClick={() => { void syncNow(); showToast("Refreshing assignments"); }} disabled={syncing} className="press btn btn-sm btn-plain disabled:opacity-40"><RefreshCw size={14} /> {moodleProblem ? "Retry sync" : "Refresh"}</button>
            <button onClick={() => disconnect("moodle")} className="press btn btn-sm btn-plain"><Unplug size={14} /> Disconnect</button>
          </> : <button onClick={() => setAsking(true)} className="press btn btn-sm btn-tint">Connect Moodle</button>}
          <button onClick={() => { download("xmum-deadlines.ics", deadlinesICS(ASSIGNMENTS)); showToast("Deadlines exported with reminders"); }} className="press btn btn-sm btn-plain"><CalendarPlus size={16} /> Export .ics</button>
        </div>} />

      <aside aria-label="Moodle status" className="mb-4 rounded-xl border border-sep bg-surface-2 px-4 py-3 text-sm leading-5">
        <strong className="text-label">{moodleProblem ? "Simulated Moodle updates are delayed. We’ll retry automatically while you’re online." : moodle === "connected" ? "Moodle (simulated data). Sync active." : "Moodle is not connected. Showing simulated data."}</strong>
        <p className="mt-1">Done saves progress on this device. Compass cannot upload assignments or verify submissions. Submit manually on your school&rsquo;s Moodle.</p>
      </aside>

      <div ref={filterTabs} className="mb-4"><Segmented label="Filter" value={filter} onChange={v => changeFilter(v)} options={[{ value: "open", liveControl: "assignments_open", label: "Open" }, { value: "done", liveControl: "assignments_done", label: "Done" }, { value: "all", liveControl: "assignments_all", label: "All" }]} /></div>

      {filter === "open" && ready && <div className="mb-4 rounded-xl bg-accent-soft px-4 pt-3 pb-1 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-x-4 lg:py-2">
        <p className="text-sm font-semibold">{ready.title} is ready to submit</p>
        <SubmissionReminder key={ready.id} task={ready} />
      </div>}
      {focused && <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="t-caption">{ASSIGNMENTS.length} assignment{ASSIGNMENTS.length === 1 ? "" : "s"} from your conversation{ASSIGNMENTS.length === 0 ? ". These records are no longer available." : ""}</p><button type="button" onClick={() => { setFocused(false); onContextChange?.(true, filter); }} className="press btn btn-plain min-h-11">Show all assignments</button></div>}
      <Stagger key={filter} className="space-y-6">
        {groups.map((g) => (
          <motion.div key={g.title} layout={reduced ? false : "position"} transition={{ layout: REFLOW }}>
            <Item>
              <h2 className="t-eyebrow mb-2 flex items-center gap-2 px-1"><span className={`h-2 w-2 rounded-full bg-${g.tone}`} style={{ background: `var(--${g.tone === "blue" ? "accent" : g.tone})` }} />{g.title}, {g.items.length}</h2>
              <ul className="card divide-y divide-sep overflow-hidden">
                {g.items.map((a) => {
                  const done = isDone(a);
                  const warn = markedHereOnly(a, submitted, data);
                  const course = COURSE_BY_ID[a.courseId];
                  return (
                    <motion.li key={a.id} layout={reduced ? false : "position"} transition={{ layout: REFLOW }}>
                      <button onClick={event => changeCompletion(a, event.currentTarget)} aria-pressed={done} disabled={a.status === "submitted"} className="press-row grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-4 py-3.5 text-left disabled:opacity-100 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors" style={{ borderColor: done ? "var(--green)" : "var(--label-3)", background: done ? "var(--green)" : "transparent" }}>
                          <AnimatePresence>{done && <motion.span initial={reduced ? false : { scale: 0 }} animate={{ scale: 1 }} exit={reduced ? undefined : { scale: 0 }} transition={reduced ? { duration: 0 } : SPRING}><Check size={16} color="#fff" strokeWidth={3.5} aria-hidden="true" /></motion.span>}</AnimatePresence>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block break-words text-[1rem] font-semibold tracking-[-0.012em] ${done ? "text-label-2 line-through" : ""}`}>{a.title}</span>
                          <span className="t-caption mt-0.5 flex flex-wrap items-center gap-x-2">
                            <span className={`inline-flex items-center gap-1.5 ${toneClass[course.tone].fg} font-semibold`}><span className={`h-1.5 w-1.5 rounded-full ${toneClass[course.tone].dot}`} />{course.code}</span>
                            {a.note && <span className="text-red">{a.note}</span>}
                          </span>
                          {warn && <span className="mt-1 block text-[0.8rem] font-semibold text-orange">{MOODLE_NOT_SUBMITTED}. Compass cannot submit for you.</span>}
                        </span>
                        <span className="assignment-time col-start-2 min-w-0 max-w-full sm:col-start-3 sm:text-right">
                          <span className="tnum block text-[0.88rem] font-semibold" style={{ color: a.status === "overdue" && !done ? "var(--red)" : undefined }}>{a.status === "overdue" && !done ? "Overdue" : dueLabel(new Date(a.due))}</span>
                          <span className={done ? "block text-sm font-semibold text-label" : "t-caption"}>{done ? (a.status === "submitted" ? "Submitted (sample)" : "Done here only") : relative(new Date(a.due))}</span>
                        </span>
                      </button>
                      {filter !== "open" && done && a.status !== "submitted" && <div className="px-4 sm:pl-14"><SubmissionReminder task={a} /></div>}
                    </motion.li>
                  );
                })}
              </ul>
            </Item>
          </motion.div>
        ))}
        {emptyTitle && <div className="rounded-2xl border border-sep bg-surface-2 px-4 py-5 sm:px-5">
          <h2 className="t-headline">{caughtUp ? "You’re all caught up" : emptyTitle}</h2>
          {caughtUp && <p className="t-caption mt-1">No open assignments in Compass.</p>}
          {filter === "open" && hasCompleted && (
            <button type="button" onClick={() => changeFilter("done", true)} className="press-row mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-accent">
              View completed assignments <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
          {filter === "done" && hasOpen && (
            <button type="button" onClick={() => changeFilter("open", true)} className="press-row mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-accent">
              View open assignments <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
        </div>}
      </Stagger>
      <p role="status" className="sr-only">{emptyTitle ?? ""}</p>


      <ConsentSheet system={asking ? "moodle" : null} onClose={() => setAsking(false)} />
    </div>
  );
}
