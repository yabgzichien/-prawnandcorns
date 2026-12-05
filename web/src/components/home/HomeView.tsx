"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { CalendarDays } from "lucide-react";
import { STUDENT } from "@/lib/data/academics";
import { dayLong, dateShort, DEMO_NOW } from "@/lib/time";
import { useStudentName } from "@/lib/hooks";
import { DailyBriefing } from "./DailyBriefing";
import { MasterCalendar } from "./MasterCalendar";

export function HomeView() {
  const student = useStudentName();
  const [greeting, setGreeting] = useState("Good afternoon");
  useEffect(() => {
    const updateGreeting = () => {
      const hour = new Date().getHours();
      setGreeting(hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening");
    };
    updateGreeting();
    const timer = window.setInterval(updateGreeting, 60_000);
    return () => window.clearInterval(timer);
  }, []);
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
