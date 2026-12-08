"use client";

import { useState } from "react";
import { ArrowRight, CalendarDays, MapPin, Users } from "lucide-react";
import { useStudentName } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { SECTIONS } from "@/components/hub/sections";
import { DailyBriefing } from "./DailyBriefing";
import { MasterCalendar } from "./MasterCalendar";

export function HomeView() {
  const student = useStudentName();
  const { openAgent } = useApp();
  const [prompt, setPrompt] = useState("");
  return <div className="home-view compass-today">
    <section className="today-surface">
      <header className="today-hero">
        <p>Your personal campus agent</p>
        <h1><span className="heading-highlight" style={{ background: "linear-gradient(transparent 58%, #ffd361 58%, #ffd361 94%, transparent 94%)", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>What&apos;s next</span>, {student.first}?</h1>
        <form onSubmit={event => { event.preventDefault(); openAgent(prompt.trim() || undefined); setPrompt(""); }}>
          <input aria-label="Ask Compass" placeholder="Ask Compass to plan, organise or help..." value={prompt} onChange={event => setPrompt(event.target.value)} />
          <button aria-label="Open assistant"><ArrowRight /></button>
        </form>
        <div className="today-shortcuts">{[{ label: "Plan my day", Icon: CalendarDays }, { label: "Upcoming club events", Icon: Users }, { label: "Campus map", Icon: MapPin }].map(({ label, Icon }) => <button type="button" key={label} onClick={() => { if (label === "Campus map") { openAgent(); window.dispatchEvent(new CustomEvent("compass:select-tool", { detail: "map" })); } else { openAgent(label); } }}><Icon size={17} />{label}</button>)}</div>
      </header>
      <DailyBriefing />
    </section>
    <section className="today-tools">
      <h2 id="campus-tools" tabIndex={-1}><span className="heading-highlight" style={{ background: "linear-gradient(transparent 58%, #ffd361 58%, #ffd361 94%, transparent 94%)", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>Explore</span> with Compass</h2>
      <nav aria-label="Campus tools">{SECTIONS.map(({id,title,icon: Icon}) =>
        <button key={id} onClick={() => { openAgent(); window.dispatchEvent(new CustomEvent("compass:select-tool", {detail:id})); }}><Icon size={32} /><span>{title}</span></button>)}</nav>
      <details data-widget="calendar"><summary>Master Calendar</summary><MasterCalendar /></details>
    </section>
    <p className="t-caption text-center">Demo campus data</p>
  </div>;
}
