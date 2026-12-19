"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Minus, Plus, Target } from "lucide-react";
import type { CardResolutionState } from "@/lib/chat-history/types";
import type { AgentCard } from "@/lib/agent";
import { dateLabel } from "@/lib/events/checks";
import { goalFromReading } from "@/lib/goals/request";
import { planGoal } from "@/lib/goals/plan";
import type { Goal, GoalPlan, Preferences } from "@/lib/goals/types";
import { asMalaysiaIso, validateStudySessions, type StudySession } from "@/lib/planning";
import { classBlocksFrom, tasksWithGoals } from "@/lib/planning-demo";
import { useApp } from "@/lib/state";
import { DEMO_NOW } from "@/lib/time";
import { TraceList } from "./TraceList";
import { useAgentSources } from "./useAgentSources";

type Card = Extract<AgentCard, { kind: "goal-plan" }>;

const hoursText = (minutes: number) => { const h = minutes / 60; return `${Number.isInteger(h) ? h : h.toFixed(1)} hour${h === 1 ? "" : "s"}`; };
const CHIPS = [60, 120, 180, 240];
const input = "mt-1 block min-h-[44px] w-full min-w-0 rounded-lg border border-sep bg-surface px-2 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent";

/**
 * Plans work for one goal. The card does the planning itself, with the same pure code the agent used, so
 * choosing how long it will take or picking a way to make it fit updates the plan in place without a new request.
 * Nothing is saved until the student approves.
 */
export function GoalPlanCard({ card, cardState, onCardStateChange }: { card: Card; cardState?: CardResolutionState; onCardStateChange?: (state: CardResolutionState | null) => void }) {
  const { reading } = card;
  const { sources, prefs, assignments, classes, studySessions, submitted } = useAgentSources();
  const [effort, setEffort] = useState(reading.effortMinutes);
  const [deadline, setDeadline] = useState(reading.deadline ? reading.deadline.slice(0, 16) : "");
  const [editingInputs, setEditingInputs] = useState(false);
  const [chosen, setChosen] = useState<{ id: string; prefs: Preferences } | null>(null);

  const goal = useMemo(() => goalFromReading({ ...reading, effortMinutes: effort, deadline: deadline ? `${deadline}:00+08:00` : "", missing: [] }, DEMO_NOW), [reading, effort, deadline]);
  const plan = useMemo(() => goal ? planGoal({ goal, prefs: chosen?.prefs ?? prefs, sources: { ...sources, studySessions: studySessions.filter((s) => s.taskId !== goal.id) } }) : null, [goal, chosen, prefs, sources, studySessions]);

  if (cardState?.status === "saved" || cardState?.status === "rejected") return <section aria-label="Plan for a goal" className="rounded-2xl bg-surface px-3.5 py-3"><p role="status" className="t-caption">{cardState.status === "saved" ? "Previously saved: " : ""}{cardState.summary}</p></section>;
  return (
    <section className="goal-plan-card overflow-hidden rounded-2xl bg-surface" aria-label="Plan for a goal">
      <header className="flex items-start gap-2.5 border-b border-sep px-3.5 py-3">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-accent"><Target size={15} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[0.95rem] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{reading.title || "Your goal"}</h3>
          <p className="t-caption">{goal ? `${hoursText(goal.effortMinutes)} before ${dateLabel(goal.deadline.slice(0, 10))}, ${goal.deadline.slice(11, 16)}` : "Not saved"}</p>
        </div>
      </header>

      {goal && <button type="button" onClick={() => setEditingInputs(v => !v)} aria-expanded={editingInputs} className="press flex min-h-11 w-full items-center justify-between gap-2 px-3.5 text-sm font-medium text-accent"><span>{editingInputs ? "Hide plan settings" : "Change duration or deadline"}</span><ChevronDown size={15} className={editingInputs ? "rotate-180" : ""} aria-hidden /></button>}
      <div className="space-y-3 px-3.5 py-3" hidden={!!goal && !editingInputs}>
        <div>
          <p id="goal-effort-label" className="t-caption mb-1.5 font-semibold text-label">How long will it take?</p>
          <div role="group" aria-labelledby="goal-effort-label" className="goal-effort-options flex flex-wrap items-center gap-2">
            {CHIPS.map((m) => (
              <button key={m} type="button" aria-pressed={effort === m} onClick={() => setEffort(m)} className={`press min-h-11 rounded-full px-4 text-[0.88rem] font-semibold ${effort === m ? "bg-accent text-accent-fg" : "bg-surface-2 text-label"}`}>{hoursText(m)}</button>
            ))}
            <span className="goal-custom-effort inline-flex items-center rounded-full bg-surface-2">
              <button type="button" aria-label="30 minutes less" disabled={effort <= 30} onClick={() => setEffort(Math.max(30, (effort || 60) - 30))} className="press grid h-11 w-11 place-items-center disabled:opacity-35"><Minus size={16} aria-hidden /></button>
              <span className="min-w-[4.5rem] text-center text-[0.85rem] font-semibold tabular-nums" aria-live="polite">{effort ? hoursText(effort) : "Choose"}</span>
              <button type="button" aria-label="30 minutes more" disabled={effort >= 2400} onClick={() => setEffort(Math.min(2400, (effort || 0) + 30))} className="press grid h-11 w-11 place-items-center disabled:opacity-35"><Plus size={16} aria-hidden /></button>
            </span>
          </div>
        </div>
        <label className="t-caption block font-semibold text-label">Deadline
          <input type="datetime-local" step={300} value={deadline} onChange={(e) => setDeadline(e.target.value)} className={input} />
        </label>
      </div>

      {reading.notes.length > 0 && <details className="mx-3.5 mb-2 rounded-lg bg-surface-2 px-3 py-1 text-xs text-label-2"><summary className="min-h-10 cursor-pointer content-center font-medium">{reading.notes.some(n => n.includes("due earlier")) ? "Deadline adjusted to Moodle due date" : "Deadline source & assumptions"}</summary>{reading.notes.map(n => <p key={n} className="pb-2">{n}</p>)}</details>}
      {!goal && <p className="px-3.5 pb-3 text-xs text-label-2" role="status">{!deadline ? "Choose a deadline" : !effort ? "Choose how long it will take" : "Choose a deadline in the future"}.</p>}
      {goal && plan && (
        <GoalPlanReview key={`${goal.id}:${goal.deadline}:${goal.effortMinutes}:${chosen?.id ?? ""}:${plan.sessions.map((s) => s.id).join(",")}`}
          goal={goal} plan={plan} chosenId={chosen?.id ?? null} onCardStateChange={onCardStateChange}
          onChoose={(o) => setChosen(o ? { id: o.id, prefs: o.prefs } : null)}
          context={{ assignments, classes, studySessions, submitted }} />
      )}
    </section>
  );
}

function GoalPlanReview({ goal, plan, chosenId, onChoose, context, onCardStateChange }: { onCardStateChange?: (state: CardResolutionState | null) => void; goal: Goal; plan: GoalPlan; chosenId: string | null; onChoose: (o: { id: string; prefs: Preferences } | null) => void; context: { assignments: Parameters<typeof tasksWithGoals>[0]; classes: Parameters<typeof classBlocksFrom>[0]; studySessions: StudySession[]; submitted: string[] } }) {
  const { confirmGoalPlan } = useApp();
  const [sessions, setSessions] = useState<StudySession[]>(plan.sessions);
  const [status, setStatus] = useState<"review" | "saved" | "rejected">("review");
  const [error, setError] = useState("");
  const total = sessions.reduce((n, s) => n + Math.max(0, (Date.parse(s.end) - Date.parse(s.start)) / 60_000), 0);
  const others = context.studySessions.filter((s) => s.taskId !== goal.id);
  const issues = validateStudySessions(sessions, tasksWithGoals(context.assignments, [goal], context.submitted), classBlocksFrom(context.classes), others, asMalaysiaIso(DEMO_NOW.getTime()));
  const reasons = new Map(plan.rationale.map((r) => [r.sessionId, r.text]));
  const edit = (id: string, field: "start" | "end", local: string) => { setError(""); setSessions((all) => all.map((s) => (s.id === id ? { ...s, [field]: `${local}:00+08:00` } : s))); };

  if (status === "saved") return <p role="status" className="flex items-start gap-2 border-t border-sep px-3.5 py-3 text-[0.9rem] font-medium"><Check size={17} className="mt-0.5 shrink-0 text-green" strokeWidth={3} aria-hidden />Saved in this browser: {sessions.length} study session{sessions.length === 1 ? "" : "s"} for this goal. They are on your Home calendar, and you can undo from the message that just appeared.</p>;
  if (status === "rejected") return <p role="status" className="t-caption border-t border-sep px-3.5 py-3">Plan rejected. Nothing was saved.</p>;

  return (
    <div className="border-t border-sep">
      {!plan.feasible && (
        <div className="divide-y divide-sep px-3.5 py-2" role="status">
          <p className="rounded-lg bg-red-soft px-3 py-2 text-[0.85rem] font-medium text-red">{hoursText(plan.shortfallMinutes)} of the {hoursText(goal.effortMinutes)} do not fit before the deadline.</p>
          {plan.options.length > 0 ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Changes that would make it fit">
              {plan.options.map((o) => <button key={o.id} type="button" onClick={() => onChoose({ id: o.id, prefs: o.prefs })} className="press btn btn-sm btn-tint min-h-11">{o.label}</button>)}
            </div>
          ) : <p className="t-caption">Nothing I am allowed to change makes it fit. A later deadline or less work would.</p>}
        </div>
      )}
      {chosenId && <div className="flex items-center justify-between gap-2 px-3.5 pt-3"><p className="t-caption">Using a changed rule for this plan only.</p><button type="button" onClick={() => onChoose(null)} className="press min-h-11 px-2 text-[0.8rem] font-semibold text-accent">Undo change</button></div>}

      <div className="mx-3.5 mt-3 flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-2.5">
        <div><p className="text-xs text-label-2">Study time planned</p><p className="text-lg font-semibold tabular-nums">{hoursText(total)}</p></div>
        <p className="text-right text-xs text-label-2">{sessions.length} session{sessions.length === 1 ? "" : "s"}<br />{total < goal.effortMinutes ? `${hoursText(goal.effortMinutes - total)} still needed` : "Review before saving"}</p>
      </div>
      {sessions.length > 0 && (
        <ol className="space-y-2 px-3.5 py-3">
          {sessions.map((s) => (
            <li key={s.id} className="py-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[0.9rem] font-semibold tabular-nums">{dateLabel(s.start.slice(0, 10))}, {s.start.slice(11, 16)} to {s.end.slice(11, 16)}</p>
                <button type="button" onClick={() => setSessions((all) => all.filter((x) => x.id !== s.id))} aria-label={`Remove the session on ${dateLabel(s.start.slice(0, 10))}`} className="press min-h-11 px-1 text-[0.78rem] font-semibold text-label-2">Remove</button>
              </div>
              <details className="group">
                <summary className="press flex min-h-11 cursor-pointer items-center gap-1 text-sm font-medium text-accent">Edit time & details <ChevronDown size={14} className="group-open:rotate-180" aria-hidden /></summary>
                {reasons.get(s.id) && <p className="t-caption mt-0.5">{reasons.get(s.id)!.replace(/^.*?\d{2}:\d{2} to \d{2}:\d{2}:\s*/, "")}</p>}
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <label className="t-caption font-medium">Start<input type="datetime-local" step={300} value={s.start.slice(0, 16)} onChange={(e) => edit(s.id, "start", e.target.value)} className={input} /></label>
                <label className="t-caption font-medium">End<input type="datetime-local" step={300} value={s.end.slice(0, 16)} onChange={(e) => edit(s.id, "end", e.target.value)} className={input} /></label>
              </div>
              </details>
            </li>
          ))}
        </ol>
      )}
      {plan.protectedKept.length > 0 && <p className="mx-3.5 mb-2 rounded-lg bg-green-soft px-3 py-2 text-[0.8rem] font-medium text-green">Kept free: {plan.protectedKept.join(", ")}.</p>}
      {plan.assumptions.length > 0 && <details className="mx-3.5 mb-2 rounded-xl bg-surface-2 px-3 py-1 text-xs text-label-2"><summary className="min-h-10 cursor-pointer content-center font-medium">Default study window: 09:00 to 21:00</summary>{plan.assumptions.map(a => <p key={a} className="pb-2">{a}</p>)}</details>}
      {issues.length > 0 && <div className="mx-3.5 mb-2 rounded-lg bg-red-soft px-3 py-2 text-[0.8rem] text-red" role="alert">{issues.slice(0, 3).map((i, n) => <p key={n}>{i}</p>)}</div>}
      {error && <p className="mx-3.5 mb-2 text-[0.8rem] text-red" role="alert">{error}</p>}
      <div className="px-3.5 pb-3"><TraceList steps={plan.trace} /></div>
      <div className="border-t border-sep bg-surface px-3.5 pb-3 pt-3">
        <p className="t-caption mb-2">{sessions.length ? "Saves to this device only, not Moodle." : "No sessions to save."}</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          {sessions.length > 0 && <button type="button" disabled={issues.length > 0} onClick={() => { const r = confirmGoalPlan(goal, sessions); if (r.ok) { setStatus("saved"); onCardStateChange?.({ status: "saved", summary: `Saved in this browser: ${sessions.length} study session${sessions.length === 1 ? "" : "s"} for this goal.`, savedId: goal.id, at: new Date().toISOString() }); } else setError(r.error); }} className="press btn btn-primary min-h-11 flex-1 justify-center disabled:cursor-not-allowed disabled:opacity-40"><Check size={16} aria-hidden /> Approve and save</button>}
          <button type="button" onClick={() => { setStatus("rejected"); onCardStateChange?.({ status: "rejected", summary: "Plan rejected. Nothing was saved.", at: new Date().toISOString() }); }} className="press btn btn-plain min-h-11 flex-1 justify-center">Reject plan</button>
        </div>
      </div>
    </div>
  );
}
