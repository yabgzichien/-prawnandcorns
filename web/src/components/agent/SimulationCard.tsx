"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Clock, Footprints, Info, ShieldAlert, Undo2 } from "lucide-react";
import { addDays, dateLabel } from "@/lib/events/checks";
import { extraHardBlocks } from "@/lib/intelligence";
import { ymd } from "@/lib/library/policy";
import { asMalaysiaIso } from "@/lib/planning";
import { classBlocksFrom, tasksFrom } from "@/lib/planning-demo";
import { simulateScenario, type SimulationParams, type SimulationResult } from "@/lib/simulation";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { checkFix } from "@/lib/updates/validate";
import type { Fix } from "@/lib/updates/types";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { Pill, Switch } from "@/components/ui/kit";

const DURATIONS = [30, 60, 90, 120] as const;

const DEADLINE_TONE = {
  safe: { tone: "green", label: "On track" },
  tight: { tone: "orange", label: "Tight window" },
  "at-risk": { tone: "red", label: "At risk" },
} as const;

function describeFixLine(fix: Fix): string {
  switch (fix.type) {
    case "add_calendar_event":
      return `Add to calendar: ${fix.title}, ${dateLabel(ymd(Date.parse(fix.start)))} ${timeOf(new Date(fix.start))} to ${timeOf(new Date(fix.end))}${fix.place ? ` (${fix.place})` : ""}`;
    case "add_study_session":
      return `Schedule study session: ${fix.title}, ${dateLabel(ymd(Date.parse(fix.start)))} ${timeOf(new Date(fix.start))} to ${timeOf(new Date(fix.end))}`;
    case "move_study_session":
      return `Move study session to ${dateLabel(ymd(Date.parse(fix.start)))} ${timeOf(new Date(fix.start))} to ${timeOf(new Date(fix.end))}`;
    default:
      return fix.reason;
  }
}

export function SimulationCard({
  result: initialResult,
  onParamsChange,
  historical,
  cardState,
  onCardStateChange,
}: {
  result: SimulationResult;
  onParamsChange?: (params: SimulationParams) => void;
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
}) {
  const { studySessions, reminders, personalEvents, bookings, submitted, applyUpdates, undoLastApply, lastApply } = useApp();
  const { data } = useCampus();
  const [params, setParams] = useState<SimulationParams>(initialResult.params);
  const [selectedAltIds, setSelectedAltIds] = useState<Set<string>>(() => new Set());
  const [confirmStep, setConfirmStep] = useState(false);
  const [saveState, setSaveState] = useState<{ kind: "idle" } | { kind: "saved"; applyId: number; summary: string }>(() =>
    cardState?.status === "saved" ? { kind: "saved", applyId: -1, summary: cardState.summary } : { kind: "idle" },
  );
  const [error, setError] = useState("");

  const updateParams = (patch: Partial<SimulationParams>) => {
    setError("");
    setConfirmStep(false);
    setSaveState({ kind: "idle" });
    setParams((prev) => {
      const next = { ...prev, ...patch, assumedTime: false };
      onParamsChange?.(next);
      return next;
    });
  };

  const sim = useMemo(
    () =>
      simulateScenario(params, {
        classes: data.classes,
        assignments: data.assignments,
        studySessions,
        personalEvents,
        bookings,
        submitted,
        now: DEMO_NOW,
      }),
    [params, data.classes, data.assignments, studySessions, personalEvents, bookings, submitted],
  );

  // Build exact proposed fixes from simulation + any selected alternative study slots
  const selectedAlts = sim.alternatives.filter((a) => selectedAltIds.has(a.id));
  const fixesToApply: Fix[] = useMemo(() => {
    const out: Fix[] = [];
    for (const base of sim.proposedChanges) {
      // If a move alternative was selected for the same session, prefer the alternative
      const replaced =
        base.type === "move_study_session" &&
        selectedAlts.some((alt) => alt.fix.type === "move_study_session" && alt.fix.sessionId === base.sessionId);
      if (!replaced) out.push(base);
    }
    for (const alt of selectedAlts) {
      out.push(alt.fix);
    }
    return out;
  }, [sim.proposedChanges, selectedAlts]);

  const validationError = useMemo(() => {
    if (!params.include) return "Switch the scenario On to apply changes.";
    if (fixesToApply.length === 0) return sim.applyBlockReason ?? "No valid change selected.";
    const ctx = {
      now: asMalaysiaIso(DEMO_NOW.getTime()),
      tasks: tasksFrom(data.assignments, submitted),
      classBlocks: [...classBlocksFrom(data.classes), ...extraHardBlocks(bookings)],
      changeIds: new Set<string>(),
    };
    let simPlan = { studySessions: [...studySessions], reminders: [...reminders], personalEvents: [...personalEvents] };
    for (const f of fixesToApply) {
      const res = checkFix(f, simPlan, ctx);
      if (!res.ok) return res.error;
      if (f.type === "add_calendar_event") {
        if (personalEvents.some((e) => e.title === f.title && e.start === f.start && e.end === f.end)) {
          return "Already in your saved plans.";
        }
        simPlan = {
          ...simPlan,
          personalEvents: [...simPlan.personalEvents, { id: `ev-${f.id}`, title: f.title, start: f.start, end: f.end, place: f.place }],
        };
      } else if (f.type === "add_study_session") {
        if (studySessions.some((s) => s.title === f.title && s.start === f.start && s.end === f.end)) {
          return "Already in your saved study plan.";
        }
        simPlan = {
          ...simPlan,
          studySessions: [...simPlan.studySessions, { id: f.sessionId, taskId: f.taskId, title: f.title, start: f.start, end: f.end }],
        };
      } else if (f.type === "move_study_session") {
        simPlan = {
          ...simPlan,
          studySessions: simPlan.studySessions.map((s) => (s.id === f.sessionId ? { ...s, start: f.start, end: f.end } : s)),
        };
      }
    }
    return null;
  }, [params.include, fixesToApply, sim.applyBlockReason, data.assignments, data.classes, submitted, bookings, studySessions, reminders, personalEvents]);

  const toggleAlternative = (id: string) => {
    setError("");
    setSelectedAltIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmAndSave = () => {
    setError("");
    const res = applyUpdates(fixesToApply);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSaveState({ kind: "saved", applyId: res.applyId, summary: res.summary });
    onCardStateChange?.({ status: "saved", summary: res.summary, at: new Date().toISOString() });
    setConfirmStep(false);
  };

  const effectiveSaveState = cardState?.status === "saved" && saveState.kind === "idle"
    ? { kind: "saved" as const, applyId: -1, summary: cardState.summary }
    : saveState;

  if (effectiveSaveState.kind === "saved") {
    const canUndo = effectiveSaveState.applyId > 0 && lastApply?.id === effectiveSaveState.applyId;
    return (
      <section className="rounded-2xl bg-surface p-4" aria-label="What-if simulation">
        <div className="flex flex-wrap items-center gap-3" role="status">
          <CheckCircle2 size={18} className="shrink-0 text-green" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-[0.9rem] font-medium">
            {effectiveSaveState.applyId < 0 ? `Previously saved: ${effectiveSaveState.summary}` : effectiveSaveState.summary}
          </p>
          {canUndo && (
            <button
              type="button"
              onClick={() => {
                if (undoLastApply()) {
                  setSaveState({ kind: "idle" });
                  onCardStateChange?.(null);
                }
              }}
              className="press btn btn-sm btn-tint"
            >
              <Undo2 size={14} /> Undo
            </button>
          )}
        </div>
      </section>
    );
  }

  const primaryDeadline = sim.deadlineImpacts[0];
  const todayIso = ymd(DEMO_NOW.getTime());
  const deltaPrefix = sim.deltaStudyMinutes > 0 ? "+" : "";

  return (
    <section className="space-y-3.5 rounded-2xl bg-surface p-3.5 sm:p-4" aria-label="What-if simulation">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[0.98rem] font-semibold text-label">{params.title}</h3>
            <Pill tone="purple">Simulation</Pill>
          </div>
          <p className="t-caption mt-0.5">
            {params.kind === "postpone_study"
              ? `Target: ${dateLabel(params.targetDate ?? addDays(todayIso, 1))}, ${params.targetStart ?? params.start}`
              : params.kind === "lecturer_absence"
                ? `User-reported absence (${dateLabel(params.date)}), official timetable unchanged`
                : `${dateLabel(params.date)}, starts ${params.start} (${params.durationMinutes} min)`}
            {params.place ? `, at ${params.place}` : ""}
            {historical ? " (recalculated against current plans)" : ""}
          </p>
        </div>
        <Pill tone="orange">Not saved</Pill>
      </div>

      {/* Direct parameter controls (recalculates locally with zero API calls) */}
      <div className="space-y-2.5 rounded-xl bg-surface-2 p-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.86rem] font-semibold text-label">
            {params.kind === "postpone_study"
              ? "Apply schedule move"
              : params.kind === "lecturer_absence"
                ? `Simulate ${params.courseCode ?? "lecturer"} absence`
                : `Include "${params.title}"`}
          </span>
          <Switch
            checked={params.include}
            onChange={(checked) => updateParams({ include: checked })}
            label={`Include ${params.title}`}
          />
        </div>

        {params.kind !== "lecturer_absence" && (
          <>
            <div className="space-y-1.5">
              <span className="t-caption block font-semibold">Duration</span>
              <div role="group" aria-label="Simulation duration" className="flex flex-wrap gap-1.5">
                {DURATIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    aria-pressed={params.durationMinutes === mins}
                    onClick={() => updateParams({ durationMinutes: mins, include: true })}
                    className={`press min-h-9 flex-1 whitespace-nowrap rounded-lg px-2.5 text-[0.82rem] font-semibold ${
                      params.durationMinutes === mins ? "bg-accent text-accent-fg shadow-sm" : "bg-surface text-label-2 ring-1 ring-sep"
                    }`}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="grid gap-1">
                <span className="t-caption font-semibold">{params.kind === "postpone_study" ? "Target date" : "Date"}</span>
                <input
                  type="date"
                  value={params.kind === "postpone_study" ? (params.targetDate ?? addDays(todayIso, 1)) : params.date}
                  onChange={(e) =>
                    params.kind === "postpone_study"
                      ? updateParams({ targetDate: e.target.value, include: true })
                      : updateParams({ date: e.target.value, include: true })
                  }
                  className="min-w-0 rounded-lg border border-sep bg-surface px-2.5 py-1.5 text-[0.84rem] text-label"
                />
              </label>
              <label className="grid gap-1">
                <span className="t-caption font-semibold">{params.kind === "postpone_study" ? "Target start time" : "Start time"}</span>
                <input
                  type="time"
                  value={params.kind === "postpone_study" ? (params.targetStart ?? params.start) : params.start}
                  onChange={(e) =>
                    params.kind === "postpone_study"
                      ? updateParams({ targetStart: e.target.value, include: true })
                      : updateParams({ start: e.target.value, include: true })
                  }
                  className="min-w-0 rounded-lg border border-sep bg-surface px-2.5 py-1.5 text-[0.84rem] text-label"
                />
              </label>
            </div>
          </>
        )}
      </div>

      {/* Current plan vs Hypothetical plan comparison */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" aria-label="Plan comparison">
        <div className="rounded-xl bg-surface-2 p-3">
          <p className="t-eyebrow">Current plan</p>
          <p className="mt-1 text-[1.15rem] font-semibold tabular-nums text-label">
            {sim.baseline.availableStudyMinutesToday} min free
          </p>
          <p className="t-caption">
            {sim.baseline.availableStudyMinutesBeforeDeadline} min free before next deadline
          </p>
          <p className="t-caption mt-1">{sim.baseline.conflictsCount} simulated conflicts</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-3 ring-1 ring-accent/30">
          <p className="t-eyebrow text-accent">Hypothetical plan</p>
          <p className="mt-1 flex items-baseline gap-2 text-[1.15rem] font-semibold tabular-nums text-label">
            <span>{sim.simulated.availableStudyMinutesToday} min free</span>
            <span className={`text-[0.8rem] font-semibold ${sim.deltaStudyMinutes < 0 ? "text-orange" : "text-green"}`}>
              ({deltaPrefix}{sim.deltaStudyMinutes} min)
            </span>
          </p>
          <p className="t-caption">
            {sim.simulated.availableStudyMinutesBeforeDeadline} min free before next deadline
          </p>
          <p className={`t-caption mt-1 font-medium ${sim.simulated.conflictsCount > 0 ? "text-red" : "text-green"}`}>
            {sim.simulated.conflictsCount} conflict{sim.simulated.conflictsCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      {/* Benefits */}
      {sim.benefits.length > 0 && (
        <ul className="space-y-1 text-[0.84rem]">
          {sim.benefits.map((b) => (
            <li key={b} className="flex items-start gap-2 text-label">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-green" aria-hidden="true" />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Conflicts */}
      {sim.conflicts.length > 0 && (
        <div className="rounded-xl bg-red-soft p-3 text-[0.84rem] text-red" role="status">
          <p className="flex items-center gap-1.5 font-semibold">
            <ShieldAlert size={15} aria-hidden="true" />
            Conflicts detected ({sim.conflicts.length})
          </p>
          <ul className="mt-1.5 space-y-1">
            {sim.conflicts.map((c, idx) => (
              <li key={`${c.label}-${idx}`}>
                <span className="font-medium">{c.label}</span> overlaps {c.withLabel} ({c.timeRange})
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Deadline impact (plain explanations, no fabricated numeric scores) */}
      {sim.deadlineImpacts.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="t-eyebrow">Deadline impact</h4>
            {primaryDeadline && (
              <Pill tone={DEADLINE_TONE[primaryDeadline.status].tone}>
                {DEADLINE_TONE[primaryDeadline.status].label}
              </Pill>
            )}
          </div>
          <ul className="space-y-1.5">
            {sim.deadlineImpacts.map((d) => {
              const badge = DEADLINE_TONE[d.status];
              return (
                <li key={d.assignmentId} className="rounded-xl bg-surface-2 px-3 py-2 text-[0.84rem]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-label">{d.title} ({d.courseCode})</span>
                    <Pill tone={badge.tone}>{badge.label}</Pill>
                  </div>
                  <p className="t-caption mt-0.5">{d.reason}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Travel impact */}
      {sim.travelImpact && (
        <div className="rounded-xl bg-surface-2 px-3 py-2 text-[0.82rem] text-label-2">
          <p className="flex items-center gap-1.5 font-semibold text-label">
            <Footprints size={14} className="text-teal" aria-hidden="true" />
            Travel estimate
          </p>
          <p className="mt-0.5">
            {sim.travelImpact.outboundMin !== undefined && sim.travelImpact.from
              ? `From ${sim.travelImpact.from} to ${sim.travelImpact.to}: approx. ${sim.travelImpact.outboundMin} min. `
              : ""}
            {sim.travelImpact.onwardMin !== undefined && sim.travelImpact.onward
              ? `Onward to ${sim.travelImpact.onward}: approx. ${sim.travelImpact.onwardMin} min. `
              : ""}
            {sim.travelImpact.note}
          </p>
        </div>
      )}

      {/* Recommended alternatives */}
      {sim.alternatives.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="t-eyebrow">Recommended alternatives</h4>
          <ul className="space-y-1.5">
            {sim.alternatives.map((alt) => {
              const checked = selectedAltIds.has(alt.id);
              return (
                <li key={alt.id}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-surface-2 px-3 py-2.5 text-[0.84rem] ring-1 ring-sep">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleAlternative(alt.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-label">{alt.label}</p>
                      <p className="t-caption">{alt.description}</p>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {sim.assumptions.length > 0 && (
        <p className="t-caption flex items-start gap-1.5">
          <Info size={13} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
          <span>{sim.assumptions.join(" ")}</span>
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-soft px-3 py-2 text-[0.8rem] text-red">
          {error}
        </p>
      )}

      {/* Confirmation gate */}
      {!confirmStep ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sep pt-3">
          <p className="t-caption">Nothing in your real schedule has changed.</p>
          <button
            type="button"
            disabled={!params.include || fixesToApply.length === 0 || Boolean(validationError)}
            onClick={() => setConfirmStep(true)}
            className="press btn btn-sm btn-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            Apply hypothetical plan <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-2.5 rounded-xl bg-accent-soft p-3" aria-label="Confirm hypothetical changes">
          <p className="text-[0.86rem] font-semibold text-label">Proposed changes to save in this browser:</p>
          <ul className="space-y-1 text-[0.82rem] text-label">
            {fixesToApply.map((f) => (
              <li key={f.id} className="flex items-start gap-1.5">
                <Clock size={14} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                <span>{describeFixLine(f)}</span>
              </li>
            ))}
          </ul>
          {validationError && (
            <p role="alert" className="text-[0.8rem] font-semibold text-red">
              {validationError}
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              disabled={Boolean(validationError)}
              onClick={confirmAndSave}
              className="press btn btn-sm btn-primary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check size={14} /> Confirm & save
            </button>
            <button
              type="button"
              onClick={() => setConfirmStep(false)}
              className="press btn btn-sm btn-plain"
            >
              Keep simulating
            </button>
          </div>
        </div>
      )}

      {!confirmStep && validationError && params.include && (
        <p className="text-[0.78rem] text-orange" role="status">
          Cannot apply yet: {validationError}
        </p>
      )}
    </section>
  );
}
