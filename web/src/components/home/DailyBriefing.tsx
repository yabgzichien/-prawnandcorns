"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Clock,
  Footprints,
  MapPin,
  Sparkles,
} from "lucide-react";
import { campusRequest } from "@/lib/agent-tools/request";
import { buildDailyBriefing, type BriefingAction } from "@/lib/briefing";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { useTimeline } from "./useTimeline";
import { estimateWalk } from "@/lib/intelligence";
import { dateLabel } from "@/lib/events/checks";
import { DEMO_NOW, timeOf, dueLabel } from "@/lib/time";
import { suggestTodayPlan } from "@/lib/today-plan";
import { NoticeRow } from "./NoticeRows";
import { SuggestedPlan } from "./SuggestedPlan";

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
  const { studySessions, personalEvents, reminders, todos, bookings, submitted, preferences, openAgent, hydrated } = useApp();
  const campus = useCampus();
  const [expanded, setExpanded] = useState(false);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [aiRequested, setAiRequested] = useState(false);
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
    if (!hydrated || !expanded || !aiRequested) return;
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
      if (lastFetchedFingerprint.current === briefing.fingerprint) lastFetchedFingerprint.current = null;
    };
  }, [hydrated, expanded, aiRequested, briefing.fingerprint]);

  const handleAction = (action: BriefingAction) => {
    if (action.id === "view-plan") {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("compass:calendar-view", { detail: "week" }));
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

  const timeline = useTimeline();
  const today = briefing.dateIso.slice(0, 10);
  const schedule = timeline.filter(i => ["class", "event", "exam", "saved"].includes(i.kind) && i.state !== "cancelled");
  const next = schedule.find(i => i.kind === "class" && Date.parse(i.start) > DEMO_NOW.getTime());
  const following = schedule.filter(i => next && Date.parse(i.start) > Date.parse(next.start)).slice(0, 3);
  const deadlines = timeline.filter(i => (i.kind === "deadline" || i.kind === "todo") && !i.done &&
    (i.allDay ? i.date >= today : Date.parse(i.start) >= DEMO_NOW.getTime())).slice(0, 5);
  const todayTodos = timeline.filter(i => i.kind === "todo" && i.date === today);
  const cancelled = timeline.filter(i => i.date === today && i.state === "cancelled");
  const previous = next && schedule.filter(i => i.date === next.date && i.location && i.end &&
    Date.parse(i.end) <= Date.parse(next.start)).sort((a, b) => Date.parse(b.end!) - Date.parse(a.end!))[0];
  const walk = previous?.location && next?.location ? estimateWalk(previous.location, next.location) : null;
  const mapLink = (room: string, showName = false) => (
    <Link href={`/hub?section=map&focus=${encodeURIComponent(room)}`} aria-label={`Find room ${room} on campus map`}
      className={`press inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full font-semibold text-accent ${showName ? "max-w-full bg-surface px-3 ring-1 ring-accent/20 hover:bg-surface-2" : "shrink-0 hover:bg-accent-soft"}`}>
      <MapPin size={17} className="shrink-0" aria-hidden />{showName && <span>{room}</span>}
    </Link>
  );
  const todayNotices = campus.data.notices.filter(n => campus.data.classes.some(c => c.noticeId === n.id && c.day === (new Date(DEMO_NOW.getTime() + 8 * 3600_000).getUTCDay() + 6) % 7 && c.status !== "normal"));
  const showingAi = aiStatus === "ready" && aiSummary?.fingerprint === briefing.fingerprint;

  return (
    <section aria-label="Daily briefing" className="home-briefing mb-4 min-w-0 max-w-full p-4 sm:p-5">
      <div className="briefing-heading mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="t-headline !text-[clamp(1.75rem,3.5vw,2.35rem)]">Daily Briefing</h2>
        <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => openAgent()} className="press btn btn-sm btn-tint"><Sparkles size={15} aria-hidden /> Open assistant</button>
        <button type="button" onClick={() => { setExpanded((v) => !v); setAiRequested(false); }} aria-expanded={expanded}
          className="press briefing-details-trigger shrink-0 text-label-2">
          {expanded ? "Hide details" : "Why & details"}
          <ChevronDown size={14} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
        </button>
      </div>
      </div>
      <div className="grid gap-3 @min-[46rem]:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section aria-label="Next Class" className="grid min-w-0 overflow-hidden rounded-2xl border border-sep bg-surface @min-[32rem]:grid-cols-2">
          <div className="flex min-w-0 flex-col justify-center gap-2 bg-accent-soft p-4">
            <h3 className="t-headline text-accent">Next Class</h3>
            {next ? <>
              <div className="flex min-w-0 items-center">
                <strong className="tnum shrink-0 pr-2.5 text-[clamp(1.95rem,4cqi,2.4rem)] leading-none" style={{ fontFamily: '"Times New Roman", serif' }}>{timeOf(new Date(next.start))}</strong>
                <strong className="min-w-0 flex-1 border-l border-sep pl-2.5 text-lg leading-tight" style={{ fontFamily: '"Newsreader", Georgia, serif' }}>{next.title}</strong>
              </div>
              {next.date !== today && <p className="t-caption">{dateLabel(next.date)}</p>}
              <div className="flex flex-wrap items-center gap-2 text-sm">
                {next.location && mapLink(next.location, true)}
                {walk !== null && <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-surface/85 px-3 text-label-2 ring-1 ring-sep/80"><Footprints size={15} aria-hidden />Leave by <strong>{timeOf(new Date(Date.parse(next.start) - (walk + 5) * 60000))}</strong></span>}
              </div>
            </> : <p className="t-sub">No upcoming classes.</p>}
          </div>
          <div className="border-t border-sep px-4 py-3 @min-[32rem]:border-t-0 @min-[32rem]:border-l">
            <h4 className="t-caption font-semibold">Up next</h4>
            <ul className="divide-y divide-sep">{following.map(i => <li key={i.id} className="flex min-h-11 items-center gap-2 py-1 text-sm">
              <span className="tnum shrink-0 text-xs text-label-2">{i.date !== today && <span className="block">{dateLabel(i.date)}</span>}{timeOf(new Date(i.start))}</span>
              <span className="min-w-0 flex-1" style={i.kind === "class" ? { fontFamily: '"Newsreader", Georgia, serif' } : undefined}>{i.title}</span>{i.location && mapLink(i.location)}
            </li>)}</ul>
            {!following.length && <p className="t-sub">No later items scheduled.</p>}
          </div>
        </section>
        <section className="min-w-0 rounded-2xl border border-sep bg-surface p-4 @min-[46rem]:col-start-1">
          <h3 className="t-headline">Due Soon</h3>
          <ul className="mt-1 divide-y divide-sep">{deadlines.map(i => <li key={i.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 font-medium">{i.title}</span>
            <span className="tnum max-w-[46%] shrink-0 text-right text-label-2">{i.allDay ? (i.date === today ? "Today" : dateLabel(i.date)) : dueLabel(new Date(i.start))}</span>
          </li>)}</ul>
          {!deadlines.length && <p className="t-sub">No upcoming deadlines.</p>}
        </section>
        <div className="flex min-w-0 flex-col rounded-2xl border border-sep bg-surface p-4 @min-[46rem]:col-start-2 @min-[46rem]:row-span-2 @min-[46rem]:row-start-1">
          <div className="flex-1">
            <h3 className="t-headline">To-do List</h3>
            {todayTodos.length ? <ul className="mt-1 divide-y divide-sep">
              {todayTodos.map(i => <li key={i.id} className="flex justify-between gap-2 py-2 text-sm">
                <span className={i.done ? "line-through" : undefined}>{i.title}</span>
                <span className="tnum shrink-0 text-label-2">{i.done ? "Done" : i.allDay ? "" : timeOf(new Date(i.start))}</span>
              </li>)}
            </ul> : <p className="t-sub mt-2">No to-dos due today.</p>}
          </div>
          {!!cancelled.length && <div className="mt-4 border-t border-sep pt-3 text-sm">{cancelled.map(i => <p key={i.id} className="flex items-baseline gap-2">
            <AlertTriangle size={15} className="shrink-0 self-center text-orange" /><span><strong>Cancelled class:</strong> {i.title}, {timeOf(new Date(i.start))}</span>
          </p>)}</div>}
        </div>
      </div>
      {expanded && <>
      {(briefing.metrics.cancelledToday > 0 || briefing.metrics.conflictsCount > 0 || briefing.changesToday.length > 0) && (
        <button type="button" onClick={() => setUpdatesOpen(v => !v)} aria-expanded={updatesOpen} className="briefing-updates press mt-3 flex min-h-10 w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-surface-2 px-3 py-2 text-left text-[0.8rem]">
          <AlertTriangle size={15} className="shrink-0 text-orange" aria-hidden />
          {briefing.metrics.cancelledToday > 0 && <span className="font-medium text-orange">{briefing.metrics.cancelledToday} cancelled class{briefing.metrics.cancelledToday === 1 ? "" : "es"}</span>}
          {briefing.metrics.conflictsCount > 0 && <span className="font-semibold text-red">{briefing.metrics.conflictsCount} schedule conflict{briefing.metrics.conflictsCount === 1 ? "" : "s"}</span>}
          {briefing.changesToday.length > 0 && <span className="text-label-2">{briefing.changesToday.length} update{briefing.changesToday.length === 1 ? "" : "s"}</span>}
          <ChevronDown size={14} className={`ml-auto shrink-0 text-label-2 transition-transform ${updatesOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
      )}
      {updatesOpen && <section aria-label="Schedule updates" className="mt-2 divide-y divide-sep px-1">
        {todayNotices.map(n => <NoticeRow key={n.id} notice={n} classes={campus.data.classes} />)}
        {briefing.changesToday.filter(c => !todayNotices.some(n => n.courseId && campus.data.classes.some(x => x.noticeId === n.id && c.title.startsWith(x.courseId.toUpperCase())))).map(c => <details key={c.title} className="group py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-medium"><span className="min-w-0 flex-1">{c.title}</span><ChevronDown size={15} className="shrink-0 text-label-2 group-open:rotate-180" aria-hidden /></summary>
          <p className="mt-2 text-sm text-label-2">{c.detail}</p>
        </details>)}
        {briefing.conflicts.map((c, i) => <div key={i} className="py-2"><p className="text-sm font-semibold text-red">{c.label} overlaps {c.withLabel}</p><p className="text-xs text-label-2">{c.resolution}</p></div>)}
      </section>}
      <div className="today-brief-actions" role="group" aria-label="Briefing actions">
        {briefing.actions.filter(a => a.id === "view-plan" || a.id === "resolve-conflict").map(action => (
          <button key={action.id} type="button" onClick={() => handleAction(action)} className={`press briefing-action ${action.id === "resolve-conflict" ? "text-red" : "text-accent"}`}>
            {action.label}{action.id === "view-plan" && <ArrowRight size={14} aria-hidden />}
          </button>
        ))}
        <details className="briefing-more-actions group">
          <summary className="press briefing-action cursor-pointer text-label-2">More <ChevronDown size={13} aria-hidden /></summary>
          <div className="briefing-extra-actions">
            {briefing.actions.filter(a => a.id === "find-study" && !suggestedPlan).map(action => (
              <button key={action.id} type="button" onClick={() => handleAction(action)} className="press btn btn-sm btn-plain">{action.label}</button>
            ))}
          </div>
        </details>
      </div>

      <SuggestedPlan plan={suggestedPlan} />
      </>}

      {expanded && <section aria-label="Briefing details" className="mt-3 divide-y divide-sep border-t border-sep">
        {briefing.urgentTask && <details className="group py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2"><Clock size={16} className="shrink-0 text-orange" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-xs text-label-2">Most urgent academic task</span><strong className="block text-sm">{briefing.urgentTask.title}</strong></span><ChevronDown size={16} className="shrink-0 text-label-2 group-open:rotate-180" aria-hidden /></summary>
          <div className="mt-2 rounded-xl bg-surface-2 p-3 text-sm"><p>{briefing.urgentTask.courseCode}, {briefing.urgentTask.weight}% of course</p><p className="font-semibold">Due {briefing.urgentTask.dueLabel}</p><p className="mt-1 text-label-2">{briefing.urgentTask.why}</p>{briefing.urgentTask.markedHereOnly && <p className="mt-1 text-orange">Marked done in Compass only. Moodle still shows it open.</p>}</div>
        </details>}
        {briefing.freeOpportunity && <details className="group py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2"><Sparkles size={16} className="shrink-0 text-teal" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-xs text-label-2">Free-time opportunity</span><strong className="block text-sm">{briefing.freeOpportunity.start} to {briefing.freeOpportunity.end}</strong></span><span className="text-sm font-medium">{briefing.freeOpportunity.minutes}m</span><ChevronDown size={16} className="shrink-0 text-label-2 group-open:rotate-180" aria-hidden /></summary>
          <p className="mt-2 text-sm text-label-2">{briefing.freeOpportunity.why}</p>
        </details>}
        {briefing.nextCommitment?.departure && <details className="group py-2">
          <summary className="flex cursor-pointer list-none items-center gap-2"><Footprints size={16} className="shrink-0 text-accent" aria-hidden /><span className="flex-1 text-sm font-medium">Leave by {briefing.nextCommitment.departure.leaveAt}</span><ChevronDown size={16} className="text-label-2 group-open:rotate-180" aria-hidden /></summary><p className="mt-2 text-sm text-label-2">{briefing.nextCommitment.departure.note}</p>
        </details>}
        {briefing.changesToday.length > 0 && <button type="button" className="press flex w-full items-center gap-2 py-3 text-left text-sm font-medium" onClick={() => setUpdatesOpen(true)}><CalendarDays size={16} className="text-accent" aria-hidden /><span className="flex-1">Relevant changes today</span><span>{briefing.changesToday.length}</span><ArrowRight size={15} aria-hidden /></button>}
        {briefing.campusEventSoon && <details className="group py-2"><summary className="flex cursor-pointer list-none items-center gap-2 text-sm"><CalendarDays size={16} className="text-accent" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-xs text-label-2">Upcoming campus event</span><strong>{briefing.campusEventSoon.title}</strong></span><ChevronDown size={16} aria-hidden /></summary><p className="mt-2 text-sm text-label-2">{briefing.campusEventSoon.when} at {briefing.campusEventSoon.where}</p></details>}
        <div className="py-2">
          <button type="button" className="press flex w-full items-center gap-2 py-1 text-left text-sm font-medium text-accent" aria-expanded={aiRequested} onClick={() => setAiRequested(v => !v)}><Sparkles size={16} aria-hidden /><span className="flex-1">{aiRequested ? "Hide AI explanation" : "Explain with AI"}</span><ChevronDown size={16} aria-hidden /></button>
          {aiRequested && <div className="mt-2 rounded-xl bg-surface-2 p-3 text-sm" aria-live="polite"><p className="t-caption font-semibold">{showingAi ? "Gemini insight" : aiStatus === "loading" ? "Preparing AI insight" : "Deterministic brief"}</p>{showingAi ? <p className="mt-1 leading-relaxed">{aiSummary.summary}</p> : <p className="mt-1 leading-relaxed text-label-2">{briefing.fallbackRecommendation}</p>}</div>}
        </div>
        <details className="py-2"><summary className="cursor-pointer text-xs text-label-2">Data sources</summary><p className="mt-1 text-xs text-label-2">{briefing.sourcesSummary} Nothing modifies your schedule automatically.</p></details>
      </section>}
    </section>
  );
}
