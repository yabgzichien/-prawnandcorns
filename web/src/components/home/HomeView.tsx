"use client";

import Image from "next/image";
import { CalendarDays } from "lucide-react";
import { STUDENT } from "@/lib/data/academics";
import { dayLong, dateShort, DEMO_NOW } from "@/lib/time";
import { useStudentName } from "@/lib/hooks";
import { DailyBriefing } from "./DailyBriefing";
import { MasterCalendar } from "./MasterCalendar";

function greetingFor(date: Date) {
  const hour = (date.getUTCHours() + 8) % 24;
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function HomeView() {
  const student = useStudentName();
  // The greeting follows the demo clock (DEMO_NOW, Malaysia time) like every other date on the page,
  // so it never says "Good evening" next to a 13:20 schedule because of the presenter's real clock.
  const greeting = greetingFor(DEMO_NOW);
  return (
    <div className="home-view">
      <header className="home-header pb-6 pt-1">
        <div className="home-header-copy">
          <h1 className="t-display" style={{ letterSpacing: "0.005em" }}>{greeting}, {student.first}.</h1>
          <p className="home-date"><CalendarDays size={19} /> {dayLong(DEMO_NOW)} {dateShort(DEMO_NOW)} <span className="home-date-divider" /> {STUDENT.semester}</p>
          <p className="t-caption mt-1">Demo campus data</p>
        </div>
        <div className="home-campus-art" aria-hidden="true" />
      </header>
      <DailyBriefing />
      <section aria-label="Master calendar" data-widget="calendar" className="home-widget card p-5">
        <Image className="home-widget-art" src="/brand/today-art/today.png" alt="" fill sizes="100vw" />
        <MasterCalendar />
      </section>
    </div>
  );
}
