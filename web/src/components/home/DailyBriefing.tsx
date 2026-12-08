"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Check, ChevronDown, MapPin, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { TODO_CATEGORIES } from "@/lib/plans/entries";
import { timeAlerts } from "@/lib/calendar/alerts";
import { dateLabel } from "@/lib/events/checks";
import { placeId } from "@/lib/intelligence";
import { buildDailyBriefing } from "@/lib/briefing";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { suggestTodayPlan } from "@/lib/today-plan";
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
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const node = dialog.current;
    const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = "hidden";
    return () => { node?.close(); document.body.style.overflow = overflow; invoker?.focus(); };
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
  const { studySessions, personalEvents, todos, bookings, submitted, preferences } = useApp();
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

  const suggestedPlan = useMemo(() => suggestTodayPlan(briefing, {
    classes: campus.data.classes, assignments: campus.data.assignments, studySessions, personalEvents, bookings, submitted, now: DEMO_NOW,
  }, preferences), [briefing, campus.data.classes, campus.data.assignments, studySessions, personalEvents, bookings, submitted, preferences]);

  const timeline = useTimeline();
  const today = briefing.dateIso.slice(0, 10);
  const schedule = timeline.filter(i => ["class", "event", "exam", "saved"].includes(i.kind) && i.state !== "cancelled" && i.date === today);
  const next = schedule.find(i => i.kind === "class" && Date.parse(i.start) > DEMO_NOW.getTime());
  const todayTodos = timeline.filter(i => i.kind === "todo" && i.date === today);
  const remaining = todayTodos.filter(item => !item.done).length;
  const gap = briefing.freeOpportunity;
  const study = suggestedPlan?.segments.find(segment => segment.kind === "study");
  const deadlines = campus.data.assignments.filter(a => a.status !== "submitted" && (!submitted.includes(a.id) || campus.data.live.includes("moodle"))).sort((a, b) => a.due.localeCompare(b.due));
  const urgentIds = new Set(timeAlerts({ assignments: campus.data.assignments, markedDone: submitted, now: DEMO_NOW }).filter(a => a.level === "urgent" && ["deadline", "overdue", "unsubmitted"].includes(a.kind)).map(a => a.id.slice(2)));
  const urgent = deadlines.filter(a => urgentIds.has(a.id));
  const savedStudy = studySessions.filter(s => s.start.slice(0, 10) === today);
  const blocks = [
    { title: "Next Class", value: next ? timeOf(new Date(next.start)) : "All clear", lines: next ? [next.title, next.location].filter(Boolean) : ["No more classes today"] },
    { title: "Deadlines", value: `${urgent.length} urgent`, lines: urgent.length ? urgent.map(a => a.title) : [deadlines.length ? `${deadlines.length} upcoming deadlines` : "No outstanding deadlines"] },
    { title: "To-do", value: remaining ? `${remaining} left today` : "All clear today", lines: todayTodos.filter(t => !t.done).map(t => t.title) },
    { title: "Smart Breaks", value: gap ? `${gap.minutes} min` : "No gap", lines: gap ? [`${gap.start} to ${gap.end}`, gap.suggestion] : ["No free window found today"] },
    { title: "Study Planner", value: study ? `${study.minutes} min` : `${savedStudy.length} saved`, lines: study ? [suggestedPlan!.session.title, "Suggested, not saved"] : savedStudy.map(s => s.title) },
  ];
  const empty = (text: string) => <p className="brief-empty">{text}</p>;
  return (<>
    <style>{`
.brief-blocks button { cursor: pointer; }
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
.brief-dialog.brief-dialog a { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; margin-top: 8px; padding: 6px 10px; color: #294e54; background: #dcebe4; border: 1px solid #899b8e; border-radius: 8px; font-size: .78rem; font-weight: 700; text-decoration: none; }
.brief-dialog.brief-dialog footer { flex: none; padding: 13px 24px; border-top: 1px solid #d6d3c6; color: #586253; font-size: .7rem; line-height: 1.5; }
.brief-dialog.brief-dialog :is(button, a):focus-visible { outline: 3px solid #385772; outline-offset: 3px; }

@media (prefers-reduced-motion: no-preference) {
  .brief-dialog.brief-dialog[open] { animation: arrive 240ms cubic-bezier(.2,.8,.2,1) both; }
  .brief-dialog.brief-dialog[open]::backdrop { animation: veil 240ms ease-out both; }
  @keyframes arrive { from { opacity: 0; transform: translateY(12px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
  @keyframes veil { from { opacity: 0; } to { opacity: 1; } }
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
    <div className="brief-blocks">{blocks.map(({title,value,lines}, index) => hidden.includes(title) ? null : <button key={title} data-tone={index} aria-haspopup="dialog" onClick={() => setActive(title)}>
      <span>{title}</span><strong>{value}</strong><ul>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul>
      <span className="brief-card-hint">View details <ArrowUpRight aria-hidden="true" size={17} /></span>
    </button>)}</div>
    <dialog ref={dialog} className="brief-dialog" style={{ position: "fixed", inset: 0, margin: "auto", width: "min(580px, calc(100vw - 40px))", height: "fit-content", maxHeight: "calc(100dvh - 56px)", padding: 0, background: "#faf7ed", color: "#24251f", border: "2px solid #24251f", borderRadius: 20, boxShadow: "7px 8px 0 #24251f", overflow: "hidden" }} aria-labelledby="brief-dialog-title" onCancel={() => setActive(null)} onClick={event => { if (event.target === event.currentTarget) { const r = event.currentTarget.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) setActive(null); } }}>
      <header><div><p>Daily briefing</p><h2 id="brief-dialog-title">{active === "Next Class" ? "Today's schedule" : active}</h2></div><button type="button" aria-label="Close briefing" onClick={() => setActive(null)} autoFocus><X size={20} /></button></header>
      <div className="brief-dialog-content">
        {active === "Next Class" && (schedule.length ? <ul className="brief-detail-list">{schedule.map(item => <li key={item.id}><span className="brief-detail-meta">{timeOf(new Date(item.start))}{item.end && ` to ${timeOf(new Date(item.end))}`}</span><h3>{item.title}</h3>{item.location && <p>{item.location}</p>}{item.location && placeId(item.location) && <a className="brief-map-link" href={`/hub?section=map&focus=${encodeURIComponent(item.location)}`}><MapPin size={15} /> View on campus map</a>}</li>)}</ul> : empty("No scheduled commitments today."))}
        {active === "Deadlines" && (deadlines.length ? <ul className="brief-detail-list">{deadlines.map(item => <li key={item.id}><span className="brief-detail-meta">{urgentIds.has(item.id) ? "Urgent: " : "Due: "}{dateLabel(item.due.slice(0, 10))}</span><h3>{item.title}</h3></li>)}</ul> : empty("No outstanding deadlines."))}
        {active === "To-do" && TODO_CATEGORIES.map(category => <section className="brief-detail-group" key={category}><h3>{category}</h3>{todos.some(t => (t.category ?? "Study") === category) ? <ul className="brief-detail-list">{todos.filter(t => (t.category ?? "Study") === category).map(t => <li key={t.id}><p className={t.done ? "brief-completed" : undefined}>{t.title}</p><span className="brief-detail-meta">{t.done ? "Completed" : t.due ? `Due ${dateLabel(t.due)}` : "No due date"}</span></li>)}</ul> : empty("No tasks in this section.")}</section>)}
        {active === "Smart Breaks" && (gap ? <section className="brief-detail-group"><span className="brief-detail-meta">{gap.start} to {gap.end}, {gap.minutes} minutes</span><h3>{gap.suggestion}</h3><p>{gap.why}</p></section> : empty("No free window found today."))}
        {active === "Study Planner" && <>{savedStudy.length > 0 && <section className="brief-detail-group"><h3>Saved in this browser</h3><ul className="brief-detail-list">{savedStudy.map(s => <li key={s.id}><span className="brief-detail-meta">{timeOf(new Date(s.start))} to {timeOf(new Date(s.end))}</span><h3>{s.title}</h3></li>)}</ul></section>}{suggestedPlan && <section className="brief-detail-group"><h3>{suggestedPlan.session.title}</h3><p>Suggested, not saved</p><ul className="brief-detail-list">{suggestedPlan.segments.map(s => <li key={s.start}><span className="brief-detail-meta">{timeOf(new Date(s.start))} to {timeOf(new Date(s.end))}</span><h3>{s.kind === "study" ? "Focus session" : s.kind === "free" ? "Free time" : "Time to get ready"}</h3><p>{s.minutes} minutes</p></li>)}</ul></section>}{!savedStudy.length && !suggestedPlan && empty("No study sessions or suitable suggestions for today.")}</>}
      </div><footer>Demo campus data. Personal lists are held in this browser.</footer>
    </dialog>
  </>);
}
