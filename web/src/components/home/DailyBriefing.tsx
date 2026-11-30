"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Footprints,
  Info,
  Sparkles,
} from "lucide-react";
import { campusRequest } from "@/lib/agent-tools/request";
import { buildDailyBriefing, type BriefingAction } from "@/lib/briefing";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW } from "@/lib/time";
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
  const { studySessions, personalEvents, reminders, todos, bookings, submitted, widgets, setWidgets, openAgent, hydrated } = useApp();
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

  return (
    <section aria-label="Daily briefing" className="home-briefing card mb-5 min-w-0 max-w-full overflow-hidden p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent" aria-hidden="true">
              <Compass size={16} />
            </span>
            <h2 className="t-headline [overflow-wrap:anywhere]">Daily briefing</h2>
            <Pill tone={showingAi ? "blue" : "teal"} className="max-w-full whitespace-normal text-left">
              {showingAi ? "Gemini insight" : "Deterministic brief"}
            </Pill>
          </div>
          <p className="t-caption mt-1 [overflow-wrap:anywhere]">{briefing.dateLabel}, {briefing.semesterLabel}</p>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="press btn btn-sm btn-plain max-w-full shrink-0 whitespace-normal text-left"
        >
          {expanded ? "Hide details" : "Why & details"}
          <ChevronDown size={14} className={expanded ? "rotate-180 transition-transform" : "transition-transform"} />
        </button>
      </div>

      {/* Key metrics row */}
      <div className="mt-3 flex min-w-0 flex-wrap gap-2" role="list" aria-label="Today at a glance">
        <span role="listitem" className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-1.5 text-[0.84rem] font-semibold [overflow-wrap:anywhere]">
          <CalendarDays size={15} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="tnum">{briefing.metrics.classesToday}</span> active class{briefing.metrics.classesToday === 1 ? "" : "es"} today
          {briefing.metrics.cancelledToday > 0 && (
            <span className="text-orange">({briefing.metrics.cancelledToday} cancelled)</span>
          )}
        </span>
        <span
          role="listitem"
          className={`inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl px-3 py-1.5 text-[0.84rem] font-semibold [overflow-wrap:anywhere] ${
            briefing.metrics.urgentDeadlines > 0 ? "bg-orange-soft text-orange" : "bg-surface-2 text-label"
          }`}
        >
          <Clock size={15} className="shrink-0" aria-hidden="true" />
          <span className="tnum">{briefing.metrics.urgentDeadlines}</span> urgent deadline{briefing.metrics.urgentDeadlines === 1 ? "" : "s"}
        </span>
        <span role="listitem" className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-surface-2 px-3 py-1.5 text-[0.84rem] font-semibold [overflow-wrap:anywhere]">
          <Sparkles size={15} className="shrink-0 text-green" aria-hidden="true" />
          {briefing.metrics.bestFreeSlotMinutes > 0
            ? `${briefing.metrics.bestFreeSlotMinutes}-min free slot`
            : "No long free slot"}
        </span>
        {briefing.metrics.conflictsCount > 0 && (
          <span role="listitem" className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-red-soft px-3 py-1.5 text-[0.84rem] font-semibold text-red [overflow-wrap:anywhere]">
            <AlertTriangle size={15} className="shrink-0" aria-hidden="true" />
            <span className="tnum">{briefing.metrics.conflictsCount}</span> conflict{briefing.metrics.conflictsCount === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {/* Primary concise briefing text */}
      <div className="mt-3 min-w-0 rounded-2xl bg-surface-2 px-3.5 py-3">
        {showingAi ? (
          <p className="text-[0.94rem] leading-relaxed text-label [overflow-wrap:anywhere]">{aiSummary.summary}</p>
        ) : (
          <div className="space-y-1">
            <p className="text-[0.94rem] font-medium leading-relaxed text-label [overflow-wrap:anywhere]">{briefing.fallbackHeadline}</p>
            <p className="text-[0.88rem] leading-relaxed text-label-2 [overflow-wrap:anywhere]">{briefing.fallbackRecommendation}</p>
          </div>
        )}

        {(briefing.nextCommitment || briefing.nextDeadline) && (
          <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-sep pt-2.5 text-[0.82rem] text-label-2">
            {briefing.nextCommitment && (
              <span className="inline-flex max-w-full items-start gap-1.5 font-medium text-label [overflow-wrap:anywhere]">
                <CalendarClock size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  {briefing.nextCommitment.kindLabel}: {briefing.nextCommitment.label} at {briefing.nextCommitment.start}
                  {briefing.nextCommitment.room ? ` (${briefing.nextCommitment.room})` : ""}
                </span>
              </span>
            )}
            {briefing.nextClass && briefing.nextCommitment?.kind !== "class" && (
              <span className="inline-flex max-w-full items-start gap-1.5 font-medium text-label [overflow-wrap:anywhere]">
                <CalendarDays size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  Next class: {briefing.nextClass.label} at {briefing.nextClass.start}
                  {briefing.nextClass.room ? ` (${briefing.nextClass.room})` : ""}
                </span>
              </span>
            )}
            {briefing.nextDeadline && (
              <span className="inline-flex max-w-full items-start gap-1.5 [overflow-wrap:anywhere]">
                <Clock size={14} className="mt-0.5 shrink-0 text-orange" aria-hidden="true" />
                <span>
                  Next deadline: <strong className="text-label">{briefing.nextDeadline.title}</strong> ({briefing.nextDeadline.dueLabel})
                </span>
              </span>
            )}
            {briefing.nextCommitment?.departure && (
              <span className="inline-flex max-w-full items-start gap-1.5 [overflow-wrap:anywhere]">
                <Footprints size={14} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
                <span>
                  Leave by <strong className="text-label">{briefing.nextCommitment.departure.leaveAt}</strong> (est. {briefing.nextCommitment.departure.walkMinutes} min walk from {briefing.nextCommitment.departure.from})
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Actionable recommendations */}
      <div className="mt-3 flex min-w-0 flex-wrap gap-2" role="group" aria-label="Briefing actions">
        {briefing.actions.map((action) => (
          <button
            key={action.id}
            type="button"
            onClick={() => handleAction(action)}
            className={`press btn btn-sm max-w-full whitespace-normal text-left ${
              action.id === "resolve-conflict"
                ? "bg-red-soft text-red"
                : action.id === "find-study"
                  ? "btn-primary"
                  : action.id === "view-plan"
                    ? "btn-tint"
                    : "btn-plain"
            }`}
          >
            {action.label}
            {action.id === "find-study" && <ArrowRight size={14} className="shrink-0" aria-hidden="true" />}
          </button>
        ))}
      </div>

      {/* Expandable deterministic rationale & details */}
      {expanded && (
        <div className="mt-4 space-y-3 border-t border-sep pt-3 text-[0.86rem]">
          {briefing.urgentTask && (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="t-eyebrow">Most urgent academic task</p>
              <p className="mt-1 font-semibold text-label">
                {briefing.urgentTask.title} ({briefing.urgentTask.courseCode}, {briefing.urgentTask.weight}%)
              </p>
              <p className="t-caption mt-0.5">Due: {briefing.urgentTask.dueLabel}</p>
              <p className="t-caption mt-1 flex items-start gap-1.5">
                <Info size={13} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <span>Why shown: {briefing.urgentTask.why}</span>
              </p>
              {briefing.urgentTask.markedHereOnly && (
                <p className="mt-1 text-[0.8rem] font-semibold text-orange">
                  Marked done in Compass only. Moodle still shows it open.
                </p>
              )}
            </div>
          )}

          {briefing.freeOpportunity && (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="t-eyebrow">Free-time opportunity</p>
              <p className="mt-1 font-semibold text-label">{briefing.freeOpportunity.suggestion}</p>
              <p className="t-caption mt-1 flex items-start gap-1.5">
                <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
                <span>Why shown: {briefing.freeOpportunity.why}</span>
              </p>
            </div>
          )}

          {briefing.changesToday.length > 0 && (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="t-eyebrow">Relevant changes today</p>
              <ul className="mt-1.5 space-y-1.5">
                {briefing.changesToday.map((c) => (
                  <li key={c.title}>
                    <p className="font-semibold text-label">{c.title}</p>
                    <p className="t-caption">{c.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {briefing.conflicts.length > 0 && (
            <div className="rounded-xl bg-red-soft p-3 text-red">
              <p className="t-eyebrow !text-red">Schedule conflicts today</p>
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

          {briefing.campusEventSoon && (
            <div className="rounded-xl bg-surface-2 p-3">
              <p className="t-eyebrow">Upcoming campus event</p>
              <p className="mt-1 font-semibold text-label">{briefing.campusEventSoon.title}</p>
              <p className="t-caption">{briefing.campusEventSoon.when} at {briefing.campusEventSoon.where}</p>
            </div>
          )}

          <p className="t-caption">
            {briefing.sourcesSummary} Nothing modifies your schedule automatically.
          </p>
        </div>
      )}
    </section>
  );
}
