"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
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
import { DEMO_NOW } from "@/lib/time";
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
  const { studySessions, personalEvents, reminders, todos, bookings, submitted, preferences, widgets, setWidgets, openAgent, hydrated } = useApp();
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

  const todayNotices = campus.data.notices.filter(n => campus.data.classes.some(c => c.noticeId === n.id && c.day === (new Date(DEMO_NOW.getTime() + 8 * 3600_000).getUTCDay() + 6) % 7 && c.status !== "normal"));
  const showingAi = aiStatus === "ready" && aiSummary?.fingerprint === briefing.fingerprint;

  return (
    <section aria-label="Daily briefing" className="home-briefing mb-4 min-w-0 max-w-full p-4 sm:p-5">
      <div className="briefing-heading mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <h2 className="shared-card-title">Daily briefing</h2>
        <button type="button" onClick={() => { setExpanded((v) => !v); setAiRequested(false); }} aria-expanded={expanded}
          className="press briefing-details-trigger shrink-0 text-label-2">
          {expanded ? "Hide details" : "Why & details"}
          <ChevronDown size={14} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
        </button>
      </div>
      <div className="today-briefing-layout grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 20rem), 1fr))" }}>
        <div role="group" aria-label="Next commitment" className="today-focus min-w-0 rounded-2xl border border-accent/20 bg-accent-soft p-3.5 sm:p-4">
          {briefing.nextCommitment ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="t-caption font-semibold text-accent">{briefing.nextCommitment.kindLabel}</span>
                <CalendarClock size={17} className="shrink-0 text-accent" aria-hidden />
              </div>
              <div className="mt-2 flex min-w-0 items-baseline gap-2.5">
                <span className="tnum shrink-0 text-[1.9rem] font-semibold leading-none tracking-tight">{briefing.nextCommitment.start}</span>
                <p className="min-w-0 text-[0.94rem] font-semibold leading-snug [overflow-wrap:anywhere]">{briefing.nextCommitment.label}</p>
              </div>
              <div className="today-next-meta mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.78rem] text-label-2">
                {briefing.nextCommitment.room && (
                  <Link href={`/hub?section=map&focus=${encodeURIComponent(briefing.nextCommitment.room)}`} aria-label={`Find room ${briefing.nextCommitment.room} on campus map`} className="press inline-flex min-h-11 items-center gap-1 font-semibold text-accent underline-offset-2 hover:underline">
                    <MapPin size={14} aria-hidden />{briefing.nextCommitment.room}<ArrowUpRight size={12} aria-hidden />
                  </Link>
                )}
                <span>Until {briefing.nextCommitment.end}</span>
                {briefing.nextCommitment.departure && <span className="inline-flex items-center gap-1 rounded-full bg-surface/85 px-2 py-0.5 ring-1 ring-sep/80"><Footprints size={13} aria-hidden />Leave by <strong className="text-label">{briefing.nextCommitment.departure.leaveAt}</strong></span>}
              </div>
            </>
          ) : (
            <div className="flex items-start gap-3">
              <CheckCircle2 size={22} className="shrink-0 text-accent" aria-hidden />
              <div><p className="font-semibold">No upcoming commitments today</p><p className="t-caption mt-1">Check your deadlines or plan your free time.</p></div>
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="today-metrics grid grid-cols-3 gap-2" role="list" aria-label="Today at a glance">
            <button
              type="button"
              role="listitem"
              onClick={() => {
                const cal = document.querySelector('[data-widget="calendar"]');
                if (cal) cal.scrollIntoView({ behavior: "smooth", block: "start" });
                else router.push("/timetable");
              }}
              className="today-metric-tile group press"
            >
              <span className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <CalendarDays size={15} className="today-metric-lead-icon shrink-0 text-accent" aria-hidden />
                  <span className="tnum text-[1.35rem] font-semibold leading-none">{briefing.metrics.classesToday}</span>
                </span>
                <ArrowUpRight size={13} className="today-metric-arrow shrink-0 text-label-2 opacity-55 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100" aria-hidden />
              </span>
              <span className="block w-full text-[0.73rem] leading-snug text-label-2">
                Active class{briefing.metrics.classesToday === 1 ? "" : "es"} today
              </span>
            </button>
            <button
              type="button"
              role="listitem"
              onClick={() => router.push("/assignments")}
              className="today-metric-tile group press"
            >
              <span className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Clock size={15} className="today-metric-lead-icon shrink-0 text-orange" aria-hidden />
                  <span className={`tnum text-[1.35rem] font-semibold leading-none ${briefing.metrics.urgentDeadlines ? "text-orange" : ""}`}>{briefing.metrics.urgentDeadlines}</span>
                </span>
                <ArrowUpRight size={13} className="today-metric-arrow shrink-0 text-label-2 opacity-55 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100" aria-hidden />
              </span>
              <span className="block w-full text-[0.73rem] leading-snug text-label-2">
                Urgent deadline{briefing.metrics.urgentDeadlines === 1 ? "" : "s"}
              </span>
            </button>
            <button
              type="button"
              role="listitem"
              onClick={() => openAgent(briefing.metrics.bestFreeSlotMinutes > 0
                ? `Help me plan my ${briefing.metrics.bestFreeSlotMinutes} minute free slot today`
                : "Help me find free time in my schedule today")}
              className="today-metric-tile group press"
            >
              <span className="flex w-full items-center justify-between gap-1">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Sparkles size={15} className="today-metric-lead-icon shrink-0 text-green" aria-hidden />
                  <span className="tnum text-[1.35rem] font-semibold leading-none">{briefing.metrics.bestFreeSlotMinutes}<wbr /><span className="ml-0.5 text-[0.7rem] font-medium">min</span></span>
                </span>
                <ArrowUpRight size={13} className="today-metric-arrow shrink-0 text-label-2 opacity-55 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent group-hover:opacity-100" aria-hidden />
              </span>
              <span className="block w-full text-[0.73rem] leading-snug text-label-2">
                Best free slot
              </span>
            </button>
          </div>
          <div className="briefing-deadlines mt-3 space-y-1.5 border-t border-sep pt-2.5 text-[0.82rem]">
            {briefing.nextClass && briefing.nextCommitment?.kind !== "class" && (
              <div role="group" aria-label="Next class" className="flex min-w-0 items-start gap-2"><CalendarDays size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden /><div className="min-w-0 flex-1"><span className="t-caption block">Next class</span><span className="font-medium [overflow-wrap:anywhere]">{briefing.nextClass.label}</span></div><span className="tnum shrink-0 text-label-2">{briefing.nextClass.start}</span></div>
            )}
            {briefing.nextDeadline && (
              <div role="group" aria-label="Next deadline">
                <button
                  type="button"
                  onClick={() => router.push("/assignments")}
                  className="press-row -mx-2 flex w-[calc(100%+1rem)] items-start gap-2 rounded-xl px-2 py-1.5 text-left"
                >
                  <Clock size={15} className="mt-0.5 shrink-0 text-orange" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <span className="t-caption block">Next deadline</span>
                    <span className="font-medium [overflow-wrap:anywhere]">{briefing.nextDeadline.title}</span>
                  </div>
                  <span className="max-w-[40%] text-right text-[0.75rem] text-label-2">{briefing.nextDeadline.dueLabel}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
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
            {briefing.actions.filter(a => a.id === "ask-compass" || (a.id === "find-study" && !suggestedPlan)).map(action => (
              <button key={action.id} type="button" onClick={() => handleAction(action)} className="press btn btn-sm btn-plain">{action.label}</button>
            ))}
          </div>
        </details>
      </div>

      <SuggestedPlan plan={suggestedPlan} />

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
