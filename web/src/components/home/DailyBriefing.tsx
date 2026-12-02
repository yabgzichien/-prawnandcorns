"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  BookOpen,
  ChevronDown,
  Clock,
  Compass,
  MapPin,
  Sparkles,
} from "lucide-react";
import { campusRequest } from "@/lib/agent-tools/request";
import { buildDailyBriefing, type BriefingAction } from "@/lib/briefing";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW } from "@/lib/time";
import { suggestTodayPlan } from "@/lib/today-plan";
import { SuggestedPlan } from "./SuggestedPlan";
import { Pill } from "@/components/ui/kit";

type CachedAiSummary = {
  fingerprint: string;
  summary: string;
  model: string;
};

const aiSummaryCache = new Map<string, CachedAiSummary>();
let agentConfigPromise: Promise<boolean> | null = null;

function checkGeminiConfigured(): Promise<boolean> {
  if (!agentConfigPromise) {
    agentConfigPromise = fetch("/api/briefing", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          await res.text().catch(() => {});
          return { configured: false };
        }
        return (await res.json()) as { configured?: boolean };
      })
      .then((data) => data.configured === true)
      .catch(() => false);
  }
  return agentConfigPromise;
}

export function DailyBriefing() {
  const router = useRouter();
  const { studySessions, personalEvents, reminders, todos, bookings, submitted, preferences, widgets, setWidgets, openAgent, hydrated } = useApp();
  const campus = useCampus();
  const [expanded, setExpanded] = useState(false);
  const [aiSummary, setAiSummary] = useState<CachedAiSummary | null>(null);
  const [aiStatus, setAiStatus] = useState<"idle" | "loading" | "ready" | "offline">("idle");
  const lastFetchedFingerprint = useRef<string | null>(null);
  const reqCtxRef = useRef<ReturnType<typeof campusRequest> | null>(null);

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

  useEffect(() => {
    reqCtxRef.current = campusRequest({
      submitted,
      studySessions,
      library: { events: [], bookings },
      personalEvents,
      campus: campus.snapshot
        ? {
            data: campus.data,
            items: campus.snapshot.items,
            changes: campus.changes,
            failed: campus.failed.map((f) => ({ system: f.system, message: f.error.message })),
            plan: { studySessions, reminders, personalEvents },
            submitted,
            now: DEMO_NOW,
            asOf: campus.snapshot.asOf,
          }
        : undefined,
    });
  });

  useEffect(() => {
    if (!hydrated) return;
    const cached = aiSummaryCache.get(briefing.fingerprint);
    if (cached) {
      queueMicrotask(() => {
        setAiSummary(cached);
        setAiStatus("ready");
      });
      return;
    }
    if (lastFetchedFingerprint.current === briefing.fingerprint) return;
    let active = true;
    const controller = new AbortController();

    checkGeminiConfigured().then((configured) => {
      if (!active) return;
      if (!configured) {
        setAiStatus("offline");
        setAiSummary(null);
        return;
      }
      if (lastFetchedFingerprint.current === briefing.fingerprint) return;
      lastFetchedFingerprint.current = briefing.fingerprint;
      setAiStatus("loading");

      fetch("/api/briefing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ context: reqCtxRef.current ?? {} }),
        signal: controller.signal,
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) {
            await res.text().catch(() => {});
            throw new Error(`HTTP ${res.status}`);
          }
          return res.json() as Promise<{ mode?: string; summary?: string; model?: string; fingerprint?: string }>;
        })
        .then((data) => {
          if (!active) return;
          if (data.mode === "gemini" && typeof data.summary === "string" && data.summary.trim()) {
            const entry: CachedAiSummary = {
              fingerprint: briefing.fingerprint,
              summary: data.summary,
              model: typeof data.model === "string" ? data.model : "Gemini",
            };
            aiSummaryCache.set(briefing.fingerprint, entry);
            setAiSummary(entry);
            setAiStatus("ready");
          } else {
            setAiStatus("offline");
            setAiSummary(null);
          }
        })
        .catch(() => {
          if (!active) return;
          setAiStatus("offline");
          setAiSummary(null);
        });
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [hydrated, briefing.fingerprint]);

  const handleAction = (action: BriefingAction) => {
    if (action.id === "view-plan") {
      const calPref = widgets.find((w) => w.id === "calendar");
      if (calPref?.hidden) {
        setWidgets(widgets.map((w) => (w.id === "calendar" ? { ...w, hidden: false } : w)));
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("compass:calendar-view", { detail: "today" }));
        const el = document.querySelector<HTMLElement>('[data-widget="calendar"]');
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
        else router.push("/hub?section=timetable");
      }
      return;
    }
    if (action.id === "ask-compass") {
      openAgent();
      return;
    }
    if (action.prompt) openAgent(action.prompt);
  };

  const showingAi = aiStatus === "ready" && aiSummary?.fingerprint === briefing.fingerprint;

  const { nextClass, nextCommitment, urgentTask, metrics } = briefing;
  const change = briefing.changesToday.find((item) => item.glance);
  const facts = [
    { icon: CalendarDays, label: "Class change", value: change?.glance?.label ?? "No changes today", detail: change?.glance?.status },
    { icon: CalendarDays, label: "Next class", value: nextClass?.label ?? "No more classes today", detail: nextClass && [nextClass.start + " to " + nextClass.end, nextClass.room, nextCommitment?.kind === "class" && nextCommitment.departure && "Leave by " + nextCommitment.departure.leaveAt].filter(Boolean).join(", ") },
    { icon: Sparkles, label: "Free to study", value: metrics.bestFreeSlotLabel ?? "No 30-minute window" },
  ];

  return (
    <section aria-label="Daily briefing" className="home-briefing mb-5 w-full min-w-0 px-4 pb-4 pt-6 sm:px-5">
      <header className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Compass size={22} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <h2 className="t-headline">Daily briefing</h2>
            <p className="t-caption">{briefing.dateLabel}, {briefing.semesterLabel} (Demo)</p>
          </div>
        </div>
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="press btn btn-sm btn-tint">
          Details <ChevronDown size={14} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
        </button>
      </header>
      {urgentTask && (
        <div className="mt-4 flex items-start gap-3 rounded-xl bg-orange-soft px-4 py-3 text-orange">
          <Clock size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div><strong>{urgentTask.title}</strong><p>Due {urgentTask.dueAt.replace(/^Today, /, "today at ")}</p></div>
        </div>
      )}
      <dl className="briefing-facts my-4">
        {facts.map(({ icon: Icon, label, value, detail }) => (
          <div key={label} className="flex items-start gap-2">
            <Icon size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <div>
              <dt className="t-caption">{label}</dt>
              <dd className="font-semibold">{value}</dd>
              {detail && <dd className="t-caption">{detail}</dd>}
            </div>
          </div>
        ))}
      </dl>
      <div aria-label="Today at a glance" role="group" className="mb-3 flex flex-wrap gap-2">
        <button type="button" className="press btn btn-sm btn-tint" onClick={() => router.push("/timetable")}>{metrics.classesToday} active {metrics.classesToday === 1 ? "class" : "classes"} today</button>
        <button type="button" className="press btn btn-sm btn-tint" onClick={() => router.push("/assignments")}>{metrics.urgentDeadlines} urgent deadline{metrics.urgentDeadlines === 1 ? "" : "s"}</button>
        <button type="button" className="press btn btn-sm btn-tint" onClick={() => openAgent(metrics.bestFreeSlotMinutes ? `Help me plan my ${metrics.bestFreeSlotMinutes} minute free slot today` : "Help me find free time today")}>Best free slot: {metrics.bestFreeSlotMinutes} min</button>
      </div>
      {briefing.changesToday.length > 0 && <details className="mb-3 rounded-xl bg-surface/70 px-3 py-2">
        <summary className="cursor-pointer text-sm font-semibold">{metrics.cancelledToday > 0 && `${metrics.cancelledToday} cancelled ${metrics.cancelledToday === 1 ? "class" : "classes"}, `}{briefing.changesToday.length} schedule update{briefing.changesToday.length === 1 ? "" : "s"}</summary>
        {briefing.changesToday.map((item) => <p key={item.title} className="mt-2 text-sm"><strong>{item.title}.</strong> {item.detail}</p>)}
      </details>}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {briefing.actions.filter((a) => a.id === "view-plan" || a.id === "find-study").map((action) => (
          <button type="button" key={action.id} onClick={() => handleAction(action)} className={action.id === "view-plan" ? "press btn btn-sm btn-primary" : "press text-sm font-semibold text-accent underline underline-offset-4"}>
            {action.label}
          </button>
        ))}
      </div>
      <SuggestedPlan plan={suggestedPlan} />
      {expanded && (
        <div className="mt-4 space-y-3 border-t border-sep pt-3 text-[0.86rem]">
          <p>{metrics.classesToday} active {metrics.classesToday === 1 ? "class" : "classes"} today, {metrics.cancelledToday} cancelled, {metrics.urgentDeadlines} urgent deadline{metrics.urgentDeadlines === 1 ? "" : "s"}.</p>
          <div className="briefing-detail-columns" style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16.5rem), 1fr))",
            gap: "1rem",
          }}>
            <section>
              <h3 className="t-eyebrow">Additional deadlines</h3>
              {briefing.additionalDeadlines.length ? (
                <ul className="divide-y divide-sep">
                  {briefing.additionalDeadlines.map((item) => (
                    <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2 py-2">
                      <span>{item.title}{item.overdue && <span className="ml-1 inline-block rounded bg-orange-soft px-1.5 text-xs font-semibold text-orange">Overdue</span>}</span>
                      <span className="t-caption text-right tabular-nums">{item.dueLabel}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="t-caption py-2">No additional deadlines.</p>}
            </section>
            <section>
              <h3 className="t-eyebrow">Study and campus</h3>
              <dl className="divide-y divide-sep">
                {[
                  { icon: BookOpen, label: "Study session", lines: [briefing.nextStudy ? [briefing.nextStudy.title, briefing.nextStudy.when].join(", ") : "No upcoming study session."] },
                  { icon: Clock, label: "Suggested study slot", lines: [briefing.freeOpportunity ? [urgentTask?.title, metrics.bestFreeSlotLabel, `${briefing.freeOpportunity.minutes} min`].filter(Boolean).join(", ") : "No 30-minute window."] },
                  { icon: CalendarDays, label: "Class changes", lines: briefing.changesToday.filter((item) => item.glance).map((item) => `${item.title}. ${item.detail}`) },
                  { icon: MapPin, label: "Campus event", lines: [briefing.campusEventSoon ? [briefing.campusEventSoon.title, briefing.campusEventSoon.when, briefing.campusEventSoon.where].join(", ") : "No upcoming event."] },
                ].map(({ icon: Icon, label, lines }) => (
                  <div key={label} className="relative py-2 pl-6">
                    <Icon size={16} aria-hidden="true" className="absolute left-0 top-2.5 text-accent" />
                    <dt className="font-semibold">{label}</dt>
                    {(lines.length ? lines : ["No class changes today."]).map((line, i) => <dd key={i} className="t-caption">{line}</dd>)}
                  </div>
                ))}
              </dl>
            </section>
          </div>
          {briefing.changesToday.filter((item) => !item.glance).map((item) => <p key={item.title}>{item.title}. {item.detail}</p>)}
          {nextCommitment && !["study", "class"].includes(nextCommitment.kind) && <p>{[nextCommitment.kindLabel, nextCommitment.label, nextCommitment.start, nextCommitment.room].filter(Boolean).join(", ")}</p>}
          {nextCommitment?.departure && <p>Leave by {nextCommitment.departure.leaveAt}. {nextCommitment.departure.note}</p>}
          {showingAi && <p><Pill tone="blue">Gemini insight</Pill> {aiSummary.summary}</p>}
          {briefing.stateKind !== "normal" && <p>{briefing.fallbackHeadline} {briefing.fallbackRecommendation}</p>}
          {urgentTask?.markedHereOnly && <p className="text-orange">Marked done in Compass only. Moodle still shows it open.</p>}
          {briefing.conflicts.length > 0 && (
            <div className="rounded-xl bg-red-soft p-3 text-red">
              <p className="t-eyebrow !text-red">Schedule conflicts today ({metrics.conflictsCount})</p>
              <ul className="mt-1.5 space-y-1">
                {briefing.conflicts.map((c, idx) => (
                  <li key={`${c.label}-${idx}`}>
                    <p className="font-semibold">{c.label} overlaps {c.withLabel}</p>
                    <p className="text-[0.8rem]">{c.resolution}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2 border-t border-sep pt-3">
            {briefing.actions.filter((a) => a.id === "ask-compass" || a.id === "resolve-conflict").map((action) => (
              <button key={action.id} type="button" className="press btn btn-sm btn-tint" onClick={() => handleAction(action)}>{action.label}</button>
            ))}
            <details className="min-w-0 flex-1 basis-48">
              <summary className="w-fit cursor-pointer font-semibold text-accent">Why these suggestions?</summary>
              <div className="t-caption mt-2 space-y-2">
                {urgentTask && <p><strong>{urgentTask.courseCode}</strong>, {urgentTask.why} {urgentTask.status === "overdue" && urgentTask.dueLabel}</p>}
                {briefing.freeOpportunity && <p>{briefing.freeOpportunity.why}</p>}
                {!showingAi && <Pill tone="teal">Deterministic brief</Pill>}
                <p>{briefing.sourcesSummary} Nothing modifies your schedule automatically.</p>
              </div>
            </details>
          </div>
        </div>
      )}
    </section>
  );
}
