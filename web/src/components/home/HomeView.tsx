"use client";

import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import { useStudentName } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { STUDENT } from "@/lib/data/academics";
import { DEMO_NOW } from "@/lib/time";
import { SECTIONS } from "@/components/hub/sections";
import { DailyBriefing } from "./DailyBriefing";
import { MasterCalendar } from "./MasterCalendar";

import { useCampus } from "@/lib/sync/CampusProvider";
import { buildDailyBriefing } from "@/lib/briefing";
import { suggestTodayPlan } from "@/lib/today-plan";
import { SuggestedPlan } from "./SuggestedPlan";

function CalendarSuggestion() {
  const { data } = useCampus();
  const { studySessions, personalEvents, bookings, submitted, todos, preferences } = useApp();
  const plan = useMemo(() => {
    const context = { classes: data.classes, assignments: data.assignments, studySessions, personalEvents, bookings, submitted, todos, now: DEMO_NOW };
    return suggestTodayPlan(buildDailyBriefing(context), context, preferences);
  }, [data.classes, data.assignments, studySessions, personalEvents, bookings, submitted, todos, preferences]);
  return <SuggestedPlan plan={plan} />;
}

export function HomeView() {
  const student = useStudentName();
  const today = DEMO_NOW.toISOString().slice(0, 10);
  const dateText = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(DEMO_NOW);
  const { openAgent } = useApp();
  const [prompt, setPrompt] = useState("");
  return <div className="home-view compass-today">
    <style>{`.today-context { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:12px; margin-top:14px; }
.today-date { display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:10px; color:#586253; font-size:.78rem; font-weight:500; }
.today-date time { font-weight:600; }
.today-context-dot { flex:none; width:3px; height:3px; border-radius:50%; background:currentColor; color:#777b6d; }
.today-shortcuts { margin-top:0; display:flex; flex-wrap:wrap; justify-content:center; gap:8px; }
@media (max-width: 900px) { .today-date { flex-basis:100%; } .today-shortcut-divider { display:none; } }
@media (max-width: 480px) { .today-date { flex-direction:column; gap:4px; } .today-date .today-context-dot { display:none; } }
`}</style>
    <section className="today-surface">
      <header className="today-hero">
        <p>Your personal campus agent</p>
        <h1><span className="heading-highlight" style={{ background: "linear-gradient(transparent 58%, #ffd361 58%, #ffd361 94%, transparent 94%)", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>What&apos;s next</span>, {student.first}?</h1>
        <form onSubmit={event => { event.preventDefault(); openAgent(prompt.trim() || undefined); setPrompt(""); }}>
          <input aria-label="Ask Compass" placeholder="Ask Compass to plan, organise or help..." value={prompt} onChange={event => setPrompt(event.target.value)} />
          <button aria-label="Open assistant"><ArrowRight /></button>
        </form>
        <div className="today-context"><div className="today-date"><time dateTime={today || undefined}>{dateText}</time><span className="today-context-dot" aria-hidden="true" /><span>{STUDENT.year}, {STUDENT.semester.replace("Semester", "Sem")}</span></div><span className="today-context-dot today-shortcut-divider" aria-hidden="true" /><div className="today-shortcuts">{[{ label: "Plan my day", Icon: CalendarDays }, { label: "Upcoming club events", Icon: Users }, { label: "Campus map", Icon: MapPin }].map(({ label, Icon }) => <button type="button" key={label} onClick={() => { if (label === "Campus map") { openAgent(); window.dispatchEvent(new CustomEvent("compass:select-tool", { detail: "map" })); } else { openAgent(label); } }}><Icon size={17} />{label}</button>)}</div></div>
      </header>
      <DailyBriefing />
    </section>
    <section className="today-tools">
      <h2 id="campus-tools" tabIndex={-1}><span className="heading-highlight" style={{ background: "linear-gradient(transparent 58%, #ffd361 58%, #ffd361 94%, transparent 94%)", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>Explore</span> with Compass</h2>
      <nav aria-label="Campus tools">{SECTIONS.map(({id,title,icon: Icon}) =>
        <button key={id} onClick={() => { openAgent(); window.dispatchEvent(new CustomEvent("compass:select-tool", {detail:id})); }}><Icon size={32} /><span>{title}</span></button>)}</nav>
      <details data-widget="calendar"><summary>Master Calendar</summary><MasterCalendar /><CalendarSuggestion /></details>
    </section>
    <p className="t-caption text-center">Simulated campus data</p>
  </div>;
}
