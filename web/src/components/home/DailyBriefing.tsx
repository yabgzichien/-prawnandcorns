"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AlertTriangle, ArrowUpRight, BookOpen, Check, ChevronDown, Clock3, MapPin, Pencil, Plus, SlidersHorizontal, Sparkles, Trash2, X } from "lucide-react";
import { draftFromTodo, emptyDraft, LIMITS, TODO_CATEGORIES, type EntryDraft, type TodoCategory } from "@/lib/plans/entries";
import { scheduledAt, timeText } from "@/lib/calendar/timeline";
import { timeAlerts } from "@/lib/calendar/alerts";
import { dateLabel } from "@/lib/events/checks";
import { placeId } from "@/lib/intelligence";
import { buildDailyBriefing } from "@/lib/briefing";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { upcomingCampusEvents } from "@/lib/events/upcoming";
import { useTimeline } from "./useTimeline";


function subscribePreferences(listener: () => void) {
  window.addEventListener("storage", listener);
  return () => window.removeEventListener("storage", listener);
}

function readPreferences() {
  try { return localStorage.getItem("compass:briefing-blocks") || "[]"; }
  catch { return "[]"; }
}

export function DailyBriefing() {
  const dialog = useRef<HTMLDialogElement>(null);
  const sourceCard = useRef<HTMLButtonElement>(null);
  const popupMotion = useRef<Animation | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [openConflict, setOpenConflict] = useState<string | null>(null);
  const [todoDraft, setTodoDraft] = useState<EntryDraft | null>(null);
  const [todoError, setTodoError] = useState("");
  function resetDialogState() {
    setOpenConflict(null);
    setTodoDraft(null);
    setTodoError("");
    setActive(null);
  }
  function closePopup() {
    const motion = popupMotion.current;
    if (!motion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      resetDialogState();
      return;
    }
    if (dialog.current?.dataset.closing) return;
    const node = dialog.current!;
    const card = sourceCard.current!.getBoundingClientRect();
    const current = getComputedStyle(node);
    const from = { transform: current.transform, opacity: current.opacity };
    const x = card.left + card.width / 2 - (node.offsetLeft + node.offsetWidth / 2);
    const y = card.top + card.height / 2 - (node.offsetTop + node.offsetHeight / 2);
    node.dataset.closing = "true";
    motion.cancel();
    popupMotion.current = node.animate([
      from,
      { transform: `translate(${x}px, ${y}px) scale(.08, .18)`, opacity: 0 },
    ], { duration: 240, easing: "cubic-bezier(.4,0,1,1)", fill: "both" });
    popupMotion.current.onfinish = resetDialogState;
  }
  useEffect(() => {
    if (!active) return;
    const node = dialog.current;
    const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = "hidden";
    if (node && sourceCard.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const card = sourceCard.current.getBoundingClientRect();
      const popup = node.getBoundingClientRect();
      const x = card.left + card.width / 2 - (popup.left + popup.width / 2);
      const y = card.top + card.height / 2 - (popup.top + popup.height / 2);
      popupMotion.current = node.animate([
        { transform: `translate(${x}px, ${y}px) scale(.08, .18) skewY(-8deg)`, opacity: 0 },
        { transform: `translate(${x * .25}px, ${y * .25}px) scale(.65, 1.04) skewY(-3deg)`, opacity: .85, offset: .55 },
        { transform: "translate(0, 0) scale(1, 1) skewY(0deg)", opacity: 1 },
      ], { duration: 380, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" });
    }
    return () => {
      popupMotion.current?.cancel();
      popupMotion.current = null;
      if (node) delete node.dataset.closing;
      node?.close();
      document.body.style.overflow = overflow;
      invoker?.focus();
    };
  }, [active]);
  const storedPreferences = useSyncExternalStore(subscribePreferences, readPreferences, () => "[]");
  const [localHidden, setHidden] = useState<string[] | null>(null);
  const hidden = useMemo(() => {
    if (localHidden) return localHidden;
    try {
      const saved: unknown = JSON.parse(storedPreferences);
      return Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
    } catch { /* Local storage is optional. */ }
    return [];
  }, [localHidden, storedPreferences]);
  const { hydrated, studySessions, personalEvents, todos, bookings, submitted, toast, saveEntry, deleteEntry, setTodoDone } = useApp();
  const campus = useCampus();

  const briefing = useMemo(
    () =>
      buildDailyBriefing({
        classes: campus.data.classes,
        assignments: campus.data.assignments,
        studySessions,
        personalEvents,
        todos,
        bookings,
        notices: campus.data.notices,
        submitted,
        changesCount: campus.changes.length,
        liveMoodle: campus.data.live.includes("moodle"),
        now: DEMO_NOW,
      }),
    [campus.data.classes, campus.data.assignments, campus.data.notices, campus.data.live, campus.changes.length, studySessions, personalEvents, todos, bookings, submitted],
  );

  const timeline = useTimeline();
  const today = briefing.dateIso.slice(0, 10);
  const cancelledClasses = timeline.filter(i => i.kind === "class" && i.state === "cancelled" && i.date === today);
  const schedule = timeline.filter(i => ["class", "event", "exam", "saved"].includes(i.kind) && i.state !== "cancelled" && i.date === today);
  const next = schedule.find(i => i.kind === "class" && Date.parse(i.start) > DEMO_NOW.getTime());
  const todayTodos = timeline.filter(i => i.kind === "todo" && i.date === today);
  const remaining = todayTodos.filter(item => !item.done).length;
  const gap = briefing.freeOpportunity;
  const deadlines = campus.data.assignments.filter(a => a.status !== "submitted" && (!submitted.includes(a.id) || campus.data.live.includes("moodle"))).sort((a, b) => a.due.localeCompare(b.due));
  const urgentIds = new Set(timeAlerts({ assignments: campus.data.assignments, markedDone: submitted, now: DEMO_NOW }).filter(a => a.level === "urgent" && ["deadline", "overdue", "unsubmitted"].includes(a.kind)).map(a => a.id.slice(2)));
  const urgencyOf = (item: (typeof deadlines)[number]) =>
    Date.parse(item.due) <= DEMO_NOW.getTime() ? "overdue" : urgentIds.has(item.id) ? "urgent" : "upcoming";
  const priority = deadlines.filter(item => urgencyOf(item) !== "upcoming");
  const overdue = priority.filter(item => urgencyOf(item) === "overdue").length;
  const urgent = priority.length - overdue;
  const campusEvents = upcomingCampusEvents();
  const campusNotices = campus.data.notices.filter(notice => notice.kind === "admin" && Date.parse(notice.posted) <= DEMO_NOW.getTime())
    .sort((a, b) => b.posted.localeCompare(a.posted));
  const blocks = [
    { title: "Next Class", value: next ? timeOf(new Date(next.start)) : "All clear", lines: next ? [next.title, next.location].filter(Boolean) : ["No more classes today"] },
    { title: "Deadlines", value: `${overdue}\u00a0overdue, ${urgent}\u00a0urgent`, lines: priority.length ? priority.map(a => a.title) : [deadlines.length ? `${deadlines.length} upcoming deadlines` : "No outstanding deadlines"] },
    { title: "To-do", value: remaining ? `${remaining} left today` : "All clear today", lines: todayTodos.filter(t => !t.done).map(t => t.title) },
    // Build time and browser time can differ even on the same day.
    !hydrated ? { title: "Smart Breaks", value: "Calculating…", lines: [] } :
    { title: "Smart Breaks", value: gap ? `${gap.minutes} min` : "No gap", lines: gap ? [`${gap.start} to ${gap.end}`, briefing.urgentTask?.title ?? "Take a break or study"] : ["No free window found today"] },
    { title: "On Campus", value: `${campusEvents.length} upcoming`, lines: campusEvents.length ? campusEvents.slice(0, 2).map(event => event.title) : ["No upcoming events listed"] },
  ];
  const empty = (text: string) => <p className="brief-empty">{text}</p>;
  function submitTodo(event: React.FormEvent) {
    event.preventDefault();
    if (!todoDraft) return;
    const result = saveEntry(todoDraft);
    if (!result.ok) { setTodoError(result.error); return; }
    setTodoDraft(null);
    setTodoError("");
  }
  function renderTodoForm(label: string) {
    if (!todoDraft) return null;
    const isEdit = Boolean(todoDraft.id);
    return (
      <form className="brief-todo-form" onSubmit={submitTodo} aria-label={label}>
        <div className="brief-todo-form-head">
          <h3>{isEdit ? "Edit to-do" : "New to-do"}</h3>
          <button type="button" className="brief-todo-cancel" onClick={() => { setTodoDraft(null); setTodoError(""); }}>Cancel</button>
        </div>
        <label className="brief-todo-field">
          <span>Title</span>
          <input type="text" required maxLength={LIMITS.title} value={todoDraft.title} onChange={e => { setTodoDraft({ ...todoDraft, title: e.target.value }); setTodoError(""); }} placeholder="What needs to be done?" autoFocus />
        </label>
        <div className="brief-todo-field-row">
          <label className="brief-todo-field">
            <span>Section</span>
            <select value={todoDraft.category ?? "Study"} onChange={e => setTodoDraft({ ...todoDraft, category: e.target.value as TodoCategory })}>
              {TODO_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="brief-todo-field">
            <span>Due date</span>
            <input type="date" value={todoDraft.date} onChange={e => { setTodoDraft({ ...todoDraft, date: e.target.value }); setTodoError(""); }} />
          </label>
          <label className="brief-todo-field">
            <span>Due time</span>
            <input type="time" value={todoDraft.start} onChange={e => { setTodoDraft({ ...todoDraft, start: e.target.value }); setTodoError(""); }} />
          </label>
        </div>
        <label className="brief-todo-field">
          <span>Description</span>
          <textarea rows={2} maxLength={LIMITS.description} value={todoDraft.description ?? ""} onChange={e => { setTodoDraft({ ...todoDraft, description: e.target.value }); setTodoError(""); }} placeholder="Optional notes" />
        </label>
        {todoError && <p className="brief-todo-error" role="alert">{todoError}</p>}
        <div className="brief-todo-form-actions">
          <button type="submit" className="brief-todo-save">{isEdit ? "Save changes" : "Add to-do"}</button>
        </div>
      </form>
    );
  }
  return (<>
    <style>{`
.brief-blocks button { cursor: pointer; }
.brief-class-summary { display: grid; gap: 10px; width: 100%; min-width: 0; }
.brief-class-when { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.brief-class-when > time { font-size: clamp(1.2rem, 2vw, 1.7rem); font-weight: 700; line-height: 1.15; letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.brief-blocks button .brief-class-room { display: inline-flex; align-items: center; gap: 4px; min-width: 0; color: #41483f; font-size: .76rem; font-weight: 500; line-height: 1.4; }
.brief-class-room svg { flex: none; }
.brief-blocks button .brief-class-name { margin: 0; font-size: .95rem; font-weight: 650; line-height: 1.4; }
.brief-blocks button .brief-card-hint { display: flex; align-items: center; justify-content: space-between; gap: 12px; align-self: stretch; margin-top: auto; padding: 14px 0 0; border: 0; font-size: .72rem; font-weight: 600; }
.brief-card-hint svg { box-sizing: border-box; width: 25px; height: 25px; padding: 4px; border: 1px solid currentColor; border-radius: 50%; background: rgb(255 255 255 / .3); }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .brief-card-hint svg { transition: transform 180ms ease; }
  .brief-blocks button:hover .brief-card-hint svg { transform: translate(2px, -2px); }
}
.brief-dialog.brief-dialog {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(580px, calc(100vw - 40px));
  height: fit-content;
  max-height: min(780px, calc(100dvh - 56px));
  padding: 0;
  color: #24251f;
  background: #faf7ed;
  border: 2px solid #24251f;
  border-radius: 20px;
  box-shadow: 7px 8px 0 #24251f;
  overflow: hidden;
  font-family: var(--font-sans);
}

.brief-dialog.brief-dialog[open] { display: flex; flex-direction: column; }
.brief-dialog.brief-dialog::backdrop { background: rgb(30 35 31 / .28); backdrop-filter: blur(9px); }
.brief-dialog.brief-dialog > header { display: flex; align-items: center; justify-content: space-between; flex: none; gap: 16px; padding: 20px 24px; background: #eee9d8; border-bottom: 2px solid #24251f; }
.brief-dialog.brief-dialog > header p { margin: 0 0 6px; color: #586253; font-size: .68rem; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; }
.brief-dialog.brief-dialog h2 { margin: 0; font-size: clamp(1.35rem, 4vw, 1.75rem); font-weight: 800; letter-spacing: -.035em; }
.brief-dialog.brief-dialog > header button { display: grid; place-items: center; flex: none; width: 40px; height: 40px; min-height: 40px; padding: 0; border: 1.5px solid #24251f; border-radius: 10px; background: #fffef9; box-shadow: 2px 2px 0 #24251f; cursor: pointer; }
.brief-dialog.brief-dialog > header button:active { transform: translate(1px, 1px); box-shadow: 1px 1px 0 #24251f; }
.brief-dialog.brief-dialog > div { min-height: 0; padding: 22px; overflow-y: auto; overscroll-behavior: contain; }
.brief-dialog.brief-dialog ul { display: grid; gap: 10px; padding: 0; margin: 0; list-style: none; }
.brief-dialog.brief-dialog li { padding: 14px 16px; background: #fffef9; border: 1px solid #777b6d; border-radius: 10px; overflow-wrap: anywhere; }
.brief-dialog.brief-dialog li:last-child { border-bottom: 1px solid #777b6d; }
.brief-dialog.brief-dialog li > span { display: block; margin-bottom: 5px; color: #586253; font-size: .76rem; font-weight: 600; line-height: 1.5; }
.brief-dialog.brief-dialog h3 { margin: 0; font-size: .96rem; font-weight: 700; line-height: 1.5; }
.brief-dialog.brief-dialog p { margin: 4px 0 0; font-size: .86rem; line-height: 1.6; }
.brief-dialog.brief-dialog section { margin: 0 0 14px; padding: 16px; border: 1px solid #a3a694; border-radius: 12px; background: #eeeee3; }
.brief-dialog.brief-dialog section:last-child { margin-bottom: 0; }
.brief-dialog.brief-dialog section > h3 { margin-bottom: 8px; }
.brief-dialog.brief-dialog section > ul { margin-top: 12px; }
.brief-dialog.brief-dialog .brief-cancellations { background: #f8e5df; border-color: #b76a5a; }
.brief-dialog.brief-dialog .brief-schedule-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px 20px; }
.brief-dialog.brief-dialog .brief-schedule-row h3 { font-size: 1.2rem; }
.brief-dialog.brief-dialog .brief-schedule-row .brief-detail-meta { color: #586253; font-size: .76rem; font-weight: 600; line-height: 1.5; }
.brief-dialog.brief-dialog .brief-schedule-room { margin-left: auto; text-align: right; }
.brief-dialog.brief-dialog .brief-deadline-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px 20px; }
.brief-dialog.brief-dialog .brief-deadline-row h3 { flex: 1 1 180px; }
.brief-dialog.brief-dialog .brief-due-badge { display: grid; box-sizing: border-box; flex: 0 0 140px; width: 140px; gap: 2px; margin: 0 0 0 auto; padding: 8px 12px; border: 1px solid #899b8e; border-radius: 12px; background: #dcebe4; color: #294e54; font-size: .76rem; line-height: 1.5; }
.brief-dialog.brief-dialog .brief-due-badge[data-urgency="urgent"] { border-color: #b58b38; background: #fff0c5; color: #725015; }
.brief-dialog.brief-dialog .brief-due-badge[data-urgency="overdue"] { border-color: #b76a5a; background: #f8e5df; color: #8b3328; }
.brief-dialog.brief-dialog .brief-todo-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.brief-dialog.brief-dialog .brief-todo-row,
.brief-dialog.brief-dialog .brief-todo-row:last-child { border-color: #d9dace; }
.brief-dialog.brief-dialog .brief-todo-row .brief-due-badge { border-color: rgb(88 98 83 / .18); }
.brief-dialog.brief-dialog .brief-todo-copy { flex: 1 1 120px; min-width: 0; }
.brief-dialog.brief-dialog .brief-todo-copy > p { margin: 0; }
.brief-dialog.brief-dialog .brief-todo-copy > .brief-todo-description { margin-top: 3px; color: #586253; font-size: .76rem; line-height: 1.5; white-space: pre-wrap; }
.brief-dialog.brief-dialog .brief-todo-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.brief-dialog.brief-dialog .brief-todo-toolbar { display: flex; justify-content: flex-end; margin-bottom: 12px; }
.brief-dialog.brief-dialog .brief-todo-add,
.brief-dialog.brief-dialog .brief-todo-save { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 7px 14px; border: 1.5px solid #24251f; border-radius: 10px; background: #ffd361; color: #24251f; font-size: .84rem; font-weight: 700; box-shadow: 2px 2px 0 #24251f; cursor: pointer; }
.brief-dialog.brief-dialog .brief-todo-add:active,
.brief-dialog.brief-dialog .brief-todo-save:active { transform: translate(1px, 1px); box-shadow: 1px 1px 0 #24251f; }
.brief-dialog.brief-dialog .brief-todo-check { display: grid; place-items: center; flex: none; width: 28px; height: 28px; min-height: 28px; padding: 0; border: 1.5px solid #586253; border-radius: 8px; background: #fffef9; color: #fffef9; cursor: pointer; }
.brief-dialog.brief-dialog .brief-todo-check[aria-pressed="true"] { border-color: #294e54; background: #294e54; }
.brief-dialog.brief-dialog .brief-todo-icon-btn { display: grid; place-items: center; width: 36px; height: 36px; min-height: 36px; padding: 0; border: 1px solid #a3a694; border-radius: 9px; background: #faf7ed; color: #24251f; cursor: pointer; }
.brief-dialog.brief-dialog .brief-todo-icon-btn[data-tone="danger"] { color: #8b3328; border-color: #d7a69b; background: #fdf3f0; }
.brief-dialog.brief-dialog .brief-completed { text-decoration: line-through; color: #586253; }
.brief-dialog.brief-dialog .brief-todo-form { display: grid; gap: 10px; width: 100%; margin: 0 0 14px; padding: 14px; border: 1.5px solid #24251f; border-radius: 12px; background: #fffef9; box-sizing: border-box; }
.brief-dialog.brief-dialog li > .brief-todo-form { margin: 0; padding: 4px 0 0; border: 0; }
.brief-dialog.brief-dialog .brief-todo-form-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.brief-dialog.brief-dialog .brief-todo-cancel { min-height: 36px; padding: 4px 10px; border: 1px solid #a3a694; border-radius: 8px; background: #eeeee3; color: #24251f; font-size: .78rem; font-weight: 600; cursor: pointer; }
.brief-dialog.brief-dialog .brief-todo-field { display: grid; gap: 4px; min-width: 0; }
.brief-dialog.brief-dialog .brief-todo-field > span { color: #586253; font-size: .72rem; font-weight: 700; }
.brief-dialog.brief-dialog .brief-todo-field :is(input, select, textarea) { width: 100%; min-width: 0; min-height: 40px; padding: 7px 10px; border: 1px solid #a3a694; border-radius: 9px; background: #faf7ed; color: #24251f; font: inherit; font-size: 16px; box-sizing: border-box; }
.brief-dialog.brief-dialog .brief-todo-field textarea { min-height: 62px; resize: vertical; }
.brief-dialog.brief-dialog .brief-todo-field-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; }
.brief-dialog.brief-dialog .brief-todo-error { margin: 0; color: #8b3328; font-size: .8rem; font-weight: 600; }
.brief-dialog.brief-dialog .brief-todo-form-actions { display: flex; justify-content: flex-end; }
.brief-dialog.brief-dialog .brief-conflict-button { display: inline-flex; align-items: center; gap: 5px; min-height: 40px; padding: 5px 8px; border: 1px solid #b58b38; border-radius: 9px; background: #fff0c5; color: #725015; font-size: .72rem; font-weight: 700; cursor: pointer; }
.brief-dialog.brief-dialog .brief-conflict-note { flex: 1 0 100%; padding: 8px 10px; border: 1px solid #b58b38; border-radius: 9px; background: #fff0c5; color: #725015; font-size: .78rem; line-height: 1.45; }
.brief-dialog.brief-dialog .brief-due-badge-small { flex-basis: 128px; width: 128px; padding: 6px 8px; border-radius: 10px; font-size: .68rem; }
.brief-dialog.brief-dialog .brief-due-badge[data-urgency="none"] { border-color: #a3a694; background: #eeeee3; color: #586253; }
.brief-dialog.brief-dialog a { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; margin-top: 8px; padding: 6px 10px; color: #294e54; background: #dcebe4; border: 1px solid #899b8e; border-radius: 8px; font-size: .78rem; font-weight: 700; text-decoration: none; }
.brief-dialog.brief-dialog footer { flex: none; padding: 13px 24px; border-top: 1px solid #d6d3c6; color: #586253; font-size: .7rem; line-height: 1.5; }
.brief-dialog.brief-dialog .brief-gap { padding: 0; border: 0; background: transparent; }
.brief-dialog.brief-dialog .brief-gap-label { display: flex; align-items: center; gap: .5rem; margin: 0; color: #586253; font-size: .78rem; font-weight: 600; }
.brief-gap-duration { display: flex; align-items: baseline; flex-wrap: wrap; gap: .4rem; margin-top: .4rem; }
.brief-gap-duration strong { font-size: 2.6rem; line-height: 1.15; letter-spacing: -.04em; }
.brief-gap-duration span { color: #586253; font-size: .9rem; }
.brief-gap figure { margin: 1.4rem 0; }
.brief-gap-track { height: .65rem; border: 1px solid #899b8e; border-radius: 1rem; background: #b8d5c5; position: relative; margin-inline: .3rem; }
.brief-gap-track::before, .brief-gap-track::after { content: ""; position: absolute; top: 50%; width: .7rem; height: .7rem; border: 2px solid #294e54; border-radius: 50%; background: #faf7ed; transform: translateY(-50%); }
.brief-gap-track::before { left: -.3rem; }
.brief-gap-track::after { right: -.3rem; }
.brief-gap figcaption { display: flex; justify-content: space-between; gap: 1rem; margin-top: .6rem; font-size: .95rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.brief-gap figcaption span { display: grid; gap: .1rem; }
.brief-gap figcaption span:last-child { text-align: right; }
.brief-gap figcaption small { color: #586253; font-size: .68rem; font-weight: 500; }
.brief-dialog.brief-dialog .brief-gap-focus { display: flex; align-items: flex-start; gap: .85rem; margin: 0; padding: 1rem; background: #eeeee3; border-color: #d1d5c7; }
.brief-gap-focus > svg { flex: none; box-sizing: content-box; padding: .6rem; border-radius: .7rem; background: #dcebe4; color: #294e54; }
.brief-gap-focus > div { min-width: 0; overflow-wrap: anywhere; }
.brief-dialog.brief-dialog .brief-gap-focus p { margin: 0 0 .3rem; color: #586253; font-size: .72rem; }
.brief-dialog.brief-dialog .brief-gap-focus h3 { font-size: 1.05rem; line-height: 1.4; }
.brief-gap-state { display: block; margin-top: .5rem; color: #586253; font-size: .7rem; }
.brief-dialog.brief-dialog .brief-gap-reason { margin-top: 1rem; color: #586253; font-size: .78rem; }
.brief-dialog.brief-dialog :is(button, a):focus-visible { outline: 3px solid #385772; outline-offset: 3px; }


.brief-dialog.brief-dialog .brief-campus-label { display: flex; align-items: center; gap: .5rem; margin: 0 0 .8rem; color: #586253; font-size: .72rem; font-weight: 700; letter-spacing: .04em; }
.brief-campus-label > span { display: inline-grid; place-items: center; min-width: 1.3rem; height: 1.3rem; border-radius: 50%; background: #e5e5d8; font-size: .65rem; }
.brief-dialog.brief-dialog .brief-campus-events { gap: .65rem; }
.brief-dialog.brief-dialog .brief-campus-event { display: flex; align-items: center; gap: 1rem; padding: .85rem; border: 1px solid #deded0; border-radius: 14px; background: #fffef9; }
.brief-dialog.brief-dialog .brief-campus-event:last-child { border-color: #deded0; }
.brief-dialog.brief-dialog .brief-campus-event:first-child { background: #e6eee5; border-color: #bccdbb; }
.brief-campus-date { display: flex; flex-direction: column; align-items: center; justify-content: center; flex: 0 0 3.5rem; padding: .55rem 0; border-radius: 10px; background: #eee5c9; color: #695323; font-variant-numeric: tabular-nums; }
.brief-campus-event:nth-child(2) .brief-campus-date { background: #dde9e2; color: #294e54; }
.brief-campus-event:nth-child(3) .brief-campus-date { background: #e4e0ee; color: #57466d; }
.brief-campus-event:nth-child(4) .brief-campus-date { background: #f2dfd7; color: #774c3b; }
.brief-campus-date > span { font-size: .6rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
.brief-campus-date > strong { margin: .1rem 0; font-size: 1.65rem; line-height: 1; letter-spacing: -.04em; }
.brief-campus-date > small { font-size: .6rem; }
.brief-campus-info { min-width: 0; flex: 1 1 8rem; }
.brief-dialog.brief-dialog .brief-campus-event { flex-wrap: wrap; }
.brief-dialog.brief-dialog:has(.brief-campus) > header > div { min-width: 0; overflow-wrap: anywhere; }
.brief-dialog.brief-dialog .brief-campus-label { flex-wrap: wrap; }
.brief-dialog.brief-dialog .brief-campus-info h3 { margin-bottom: .3rem; font-size: 1rem; line-height: 1.3; letter-spacing: -.02em; }
.brief-dialog.brief-dialog .brief-campus-info p { display: flex; align-items: baseline; gap: .35rem; margin: .2rem 0 0; color: #586253; font-size: .73rem; line-height: 1.4; }
.brief-campus-info p svg { flex: none; align-self: center; }
.brief-dialog.brief-dialog .brief-campus-notice-label { margin-top: 1.5rem; }
.brief-campus-notice { margin-top: .6rem; border: 1px solid #ddd3b7; border-radius: 12px; background: #f3ecd7; overflow-wrap: anywhere; }
.brief-campus-notice summary { display: flex; align-items: center; justify-content: space-between; gap: .6rem; min-height: 44px; padding: .75rem 1rem; list-style: none; cursor: pointer; font-size: .85rem; font-weight: 650; }
.brief-campus-notice summary::-webkit-details-marker { display: none; }
.brief-campus-notice summary svg { flex: none; }
.brief-campus-notice[open] summary svg { transform: rotate(180deg); }
.brief-campus-notice summary:active { background: #e9dfbe; }
.brief-campus-notice summary:focus-visible { outline: 3px solid #385772; outline-offset: -4px; border-radius: 12px; }
.brief-campus-notice > div { padding: 0 1rem 1rem; }
.brief-dialog.brief-dialog .brief-campus-source { margin-top: .7rem; color: #586253; font-size: .68rem; }

@media (prefers-reduced-motion: no-preference) {
  .brief-dialog.brief-dialog[open]::backdrop { animation: veil 240ms ease-out both; }
  .brief-dialog.brief-dialog[data-closing]::backdrop { animation: unveil 270ms ease-in both; }
  @keyframes veil { from { opacity: 0; } to { opacity: 1; } }
  @keyframes unveil { from { opacity: 1; } to { opacity: 0; } }
}

@media (max-width: 480px) {
  .brief-dialog.brief-dialog > header { padding: 16px; }
  .brief-dialog.brief-dialog > div { padding: 16px; }
  .brief-dialog.brief-dialog footer { padding-inline: 16px; }
}
`}</style>
    <div className="brief-title"><h2><span className="brief-title-icon"><Sparkles size={21} /></span> <span className="heading-highlight" style={{ background: "linear-gradient(transparent 58%, #ffd361 58%, #ffd361 94%, transparent 94%)", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>Daily briefing</span></h2>
      <details className="brief-customise" onKeyDown={event => { if (event.key === "Escape") { event.currentTarget.open = false; event.currentTarget.querySelector("summary")?.focus(); } }}>
        <summary><SlidersHorizontal size={16} /> Customise <ChevronDown size={15} /></summary>
        <fieldset className="brief-options"><legend>Include in your briefing</legend>{blocks.map(({title}) => <label key={title}><input type="checkbox" checked={!hidden.includes(title!)} onChange={() => {
      const updated = hidden.includes(title!) ? hidden.filter(value => value !== title) : [...hidden, title!];
      setHidden(updated);
      try { localStorage.setItem("compass:briefing-blocks", JSON.stringify(updated)); } catch { /* Keep this session preference. */ }
    }} /><span className="brief-option-check" aria-hidden="true"><Check size={15} /></span> {title}</label>)}</fieldset>
      </details></div>
    <div className="brief-blocks">{blocks.map(({title,value,lines}, index) => hidden.includes(title) ? null : <button key={title} data-tone={index} aria-haspopup="dialog" onClick={event => { sourceCard.current = event.currentTarget; setActive(title); }}>
      <span>{title}</span>{title === "Next Class" && next ? <div className="brief-class-summary">
        <div className="brief-class-when"><time dateTime={next.start}>{value}</time>{next.location && <span className="brief-class-room"><MapPin size={14} aria-hidden="true" /><span className="sr-only">Location: </span>{next.location}</span>}</div>
        <p className="brief-class-name">{next.title}</p>
      </div> : title === "Next Class" ? <><strong>{value}</strong><p className="brief-class-name">No more classes today</p></> : <><strong>{value}</strong><ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul></>}
      <span className="brief-card-hint">View details <ArrowUpRight aria-hidden="true" size={17} /></span>
    </button>)}</div>
    <dialog ref={dialog} className="brief-dialog" style={{ position: "fixed", inset: 0, margin: "auto", width: "min(580px, calc(100vw - 40px))", height: "fit-content", maxHeight: "calc(100dvh - 56px)", padding: 0, background: "#faf7ed", color: "#24251f", border: "2px solid #24251f", borderRadius: 20, boxShadow: "7px 8px 0 #24251f", overflow: "hidden" }} aria-labelledby="brief-dialog-title" onCancel={event => { event.preventDefault(); closePopup(); }} onClick={event => { if (event.target === event.currentTarget) { const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closePopup(); } }}>
      <header><div><p>Daily briefing</p><h2 id="brief-dialog-title">{active === "Next Class" ? "Today's schedule" : active}</h2></div><button type="button" aria-label="Close briefing" onClick={closePopup} autoFocus><X size={20} /></button></header>
      <div className="brief-dialog-content">
        {active === "Next Class" && <>
          {cancelledClasses.length > 0 && <section className="brief-cancellations" role="status"><h3>{cancelledClasses.length === 1 ? "Class cancelled" : "Classes cancelled"}</h3>{cancelledClasses.map(item => {
            const original = campus.data.classes.find(c => `class:${c.id}` === item.id);
            const notice = campus.data.notices.find(n => n.id === original?.noticeId && n.kind === "cancellation");
            return <div key={item.id}><p><strong>{item.title}</strong>: {timeOf(new Date(item.start))}{item.end && ` to ${timeOf(new Date(item.end))}`}. No need to attend.</p>
              {notice && <details><summary className="cursor-pointer">View announcement for {item.title}</summary><p>{notice.body}</p></details>}
            </div>;
          })}</section>}
          {schedule.length ? <ul className="brief-detail-list">{schedule.map(item => <li key={item.id} className="brief-schedule-row"><div><span className="brief-detail-meta">{timeOf(new Date(item.start))}{item.end && ` to ${timeOf(new Date(item.end))}`}</span><h3>{item.title}</h3></div>{item.location && <div className="brief-schedule-room"><p>{item.location}</p>{placeId(item.location) && <a className="brief-map-link" href={`/hub?section=map&focus=${encodeURIComponent(item.location)}`}><MapPin size={15} /> View on campus map</a>}</div>}</li>)}</ul> : empty("No scheduled commitments today.")}
        </>}
        {active === "Deadlines" && (deadlines.length ? <ul className="brief-detail-list">{deadlines.map(item => {
          const urgency = urgencyOf(item);
          return <li key={item.id} className="brief-deadline-row"><h3>{item.title}</h3><span className="brief-due-badge" data-urgency={urgency}><strong>{urgency === "overdue" ? "Overdue" : urgency === "urgent" ? "Urgent" : "Upcoming"}</strong><span>Due {dateLabel(item.due.slice(0, 10))}</span></span></li>;
        })}</ul> : empty("No outstanding deadlines."))}
        {active === "To-do" && <>
          {todoDraft && !todoDraft.id ? renderTodoForm("New to-do") : <div className="brief-todo-toolbar"><button type="button" className="brief-todo-add" onClick={() => { setTodoError(""); setTodoDraft({ ...emptyDraft("todo"), category: "Study" }); }}><Plus size={16} aria-hidden="true" /> Add to-do</button></div>}
          {TODO_CATEGORIES.map(category => <section className="brief-detail-group" key={category}><h3>{category}</h3>{todos.some(t => (t.category ?? "Study") === category) ? <ul className="brief-detail-list">{todos.filter(t => (t.category ?? "Study") === category).map(t => {
            if (todoDraft?.id === t.id) return <li key={t.id} className="brief-todo-row">{renderTodoForm(`Edit ${t.title}`)}</li>;
            const dueIn = t.due ? Date.parse(`${t.due}T${t.time ?? "23:59"}:00+08:00`) - DEMO_NOW.getTime() : Infinity;
            const urgency = t.done ? "completed" : !t.due ? "none" : dueIn <= 0 ? "overdue" : dueIn <= 86_400_000 ? "urgent" : "upcoming";
            const conflict = !t.done && t.due && t.time ? scheduledAt(timeline, t.due, t.time)[0] : undefined;
            return <li key={t.id} className="brief-todo-row"><button type="button" className="brief-todo-check" aria-pressed={t.done} aria-label={`Mark ${t.title} as ${t.done ? "open" : "completed"}`} onClick={() => setTodoDone(t.id, !t.done)}>{t.done && <Check size={15} aria-hidden="true" />}</button><div className="brief-todo-copy"><p className={t.done ? "brief-completed" : undefined}>{t.title}</p>{t.description && <p className="brief-todo-description">{t.description}</p>}</div><div className="brief-todo-actions">{conflict && <button type="button" className="brief-conflict-button" aria-label={`Show schedule overlap for ${t.title}`} aria-expanded={openConflict === t.id} onClick={() => setOpenConflict(openConflict === t.id ? null : t.id)}><AlertTriangle size={15} aria-hidden /> Overlap</button>}<span className="brief-due-badge brief-due-badge-small" data-urgency={urgency}><strong>{t.done ? "Completed" : urgency === "none" ? "No due date" : urgency === "overdue" ? "Overdue" : urgency === "urgent" ? "Urgent" : "Upcoming"}</strong>{t.due && <span>Due {dateLabel(t.due)}</span>}</span><button type="button" className="brief-todo-icon-btn" aria-label={`Edit ${t.title}`} onClick={() => { setTodoError(""); setTodoDraft({ ...draftFromTodo(t), category: t.category ?? "Study" }); }}><Pencil size={15} aria-hidden="true" /></button><button type="button" className="brief-todo-icon-btn" data-tone="danger" aria-label={`Remove ${t.title}`} onClick={() => { if (todoDraft?.id === t.id) { setTodoDraft(null); setTodoError(""); } deleteEntry("todo", t.id); }}><Trash2 size={15} aria-hidden="true" /></button></div>{conflict && openConflict === t.id && <div className="brief-conflict-note" role="status">Due during {conflict.title}, {timeText(conflict)}.</div>}</li>;
          })}</ul> : empty("No tasks in this section.")}</section>)}
        </>}
        {active === "Smart Breaks" && (gap ? <section className="brief-gap" aria-label="Free time today">
          <p className="brief-gap-label"><Clock3 size={16} aria-hidden="true" /> Free time today</p>
          <div className="brief-gap-duration"><strong>{Math.floor(gap.minutes / 60) > 0 ? `${Math.floor(gap.minutes / 60)}h` : ""}{gap.minutes % 60 > 0 ? ` ${gap.minutes % 60}m` : ""}</strong><span>available</span></div>
          <figure aria-label={`Free window from ${gap.start} to ${gap.end}, ${gap.minutes} minutes`}>
            <div className="brief-gap-track" aria-hidden="true" />
            <figcaption><span>{gap.start}<small>Start</small></span><span>{gap.end}<small>End</small></span></figcaption>
          </figure>
          <section className="brief-gap-focus"><BookOpen size={21} aria-hidden="true" /><div><p>{briefing.urgentTask ? "Suggested focus" : "Your choice"}</p><h3>{briefing.urgentTask?.title ?? "Take a break or study"}</h3>{briefing.urgentTask && <span className="brief-gap-state">Suggested, not saved</span>}</div></section>
          <p className="brief-gap-reason">{gap.why}</p>
        </section> : empty("No free window found today."))}
        {active === "On Campus" && <div className="brief-campus">
          <h3 className="brief-campus-label">Coming up <span>{campusEvents.length}</span></h3>
          {campusEvents.length ? <ul className="brief-campus-events">{campusEvents.map(event => {
            const date = dateLabel(event.date).split(" ");
            return <li key={event.id} className="brief-campus-event">
              <time className="brief-campus-date" dateTime={event.date}><span>{date[2]}</span><strong>{date[1]}</strong><small>{date[0]}</small></time>
              <div className="brief-campus-info"><h3>{event.title}</h3><p><Clock3 size={13} aria-hidden="true" />{event.start} to {event.end}</p><p><MapPin size={13} aria-hidden="true" />{event.where}</p></div>
            </li>;
          })}</ul> : empty("No upcoming events listed.")}
          <h3 className="brief-campus-label brief-campus-notice-label">Noticeboard</h3>
          {campusNotices.length ? campusNotices.map(notice => <details className="brief-campus-notice" key={notice.id}><summary><span>{notice.title}</span><ChevronDown size={16} aria-hidden="true" /></summary><div><p>{notice.body}</p><p className="brief-campus-source">{notice.source}, {dateLabel(notice.posted.slice(0, 10))}</p></div></details>) : empty("No campus notices available.")}
        </div>}
      </div>
      {active === "To-do" && toast && <footer role="status" className="brief-toast flex items-center justify-between gap-3">
        <span className="min-w-0 text-sm wrap-anywhere">{toast.text}</span>
        {toast.undo && <button type="button" className="press btn btn-tint min-h-11 shrink-0" onClick={toast.undo}>Undo</button>}
      </footer>}
      <footer>{active === "On Campus" ? "Simulated campus data" : "Simulated campus data. Personal lists are held in this browser."}</footer>
    </dialog>
  </>);
}
