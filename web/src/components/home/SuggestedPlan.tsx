"use client";

import { useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, BookOpen, CheckCircle2, Coffee, Footprints, Sparkles } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/state";
import { DEMO_NOW } from "@/lib/time";
import { ymd } from "@/lib/library/policy";
import type { TodayPlan, TodayPlanSegment } from "@/lib/today-plan";

const segmentStyle = {
  study: { label: "Study", icon: BookOpen, color: "var(--accent)", bg: "bg-accent-soft", fg: "text-accent" },
  free: { label: "Free time", icon: Coffee, color: "var(--teal)", bg: "bg-green-soft", fg: "text-teal" },
  buffer: { label: "Transition", icon: Footprints, color: "var(--label-3)", bg: "bg-surface-2", fg: "text-label-2" },
} as const;
const clock = (s: string) => s.slice(11, 16);
function PlanBar({ segments }: { segments: TodayPlanSegment[] }) {
  const reduce = useReducedMotion();
  return <div className="suggested-bar mt-3">
    <div className="flex h-3 gap-1 overflow-hidden rounded-full" role="img" aria-label={segments.map((s) => `${segmentStyle[s.kind].label}: ${s.minutes} minutes`).join(", ")}>
      {segments.map((s) => <motion.span key={s.kind} initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: .35, ease: "easeOut" }} className="origin-left rounded-sm" style={{ flex: s.minutes, background: segmentStyle[s.kind].color }} />)}
    </div>
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[.78rem] text-label-2">
      {segments.map((s) => <span key={s.kind} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: segmentStyle[s.kind].color }} aria-hidden />{segmentStyle[s.kind].label} <strong className="tnum font-medium text-label">{s.minutes}m</strong></span>)}
    </div>
  </div>;
}

export function SuggestedPlan({ plan }: { plan: TodayPlan | null }) {
  const { confirmStudyPlan, studySessions, hydrated, showToast } = useApp();
  const inBrowser = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [review, setReview] = useState<TodayPlan | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [error, setError] = useState("");
  const saved = studySessions.find((s) => s.id.startsWith("today-") && ymd(Date.parse(s.start)) === ymd(DEMO_NOW.getTime()));
  const visible = hydrated && plan && plan.session.id !== dismissed && !saved;
  const changed = !!review && (!plan || plan.session.id !== review.session.id || JSON.stringify(plan.segments) !== JSON.stringify(review.segments));
  if (!visible && !review && !saved) return null;
  return <>
    {saved ? <section aria-label="Suggested plan" className="mt-3 flex items-center gap-2 rounded-xl bg-green-soft px-3 py-2.5 text-green" role="status">
      <CheckCircle2 size={18} className="shrink-0" aria-hidden /><div className="min-w-0"><p className="text-sm font-semibold">Study time saved</p><p className="text-xs">{clock(saved.start)} to {clock(saved.end)}. {saved.title}</p></div>
    </section> : visible && <section aria-label="Suggested plan" className="suggested-plan-summary mt-3 rounded-2xl border border-sep p-3 sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-x-4">
      <div className="min-w-0">
      <div className="flex items-center gap-1.5 text-xs font-medium text-accent"><Sparkles size={15} aria-hidden />Suggested for you</div>
      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <h3 className="text-[1rem] font-semibold">Study: {plan.session.title}</h3>
        <span className="tnum text-xs font-medium text-label-2">{clock(plan.segments[0].start)} to {clock(plan.segments.at(-1)!.end)}</span>
      </div>
      <PlanBar segments={plan.segments} />
      </div>
      <button type="button" className="press btn btn-sm btn-tint mt-2 w-full justify-between sm:mt-0 sm:w-auto sm:gap-2" onClick={() => { setReview(plan); setError(""); }}>Preview suggested plan <ArrowRight size={16} aria-hidden /></button>
    </section>}
    {inBrowser && createPortal(<Sheet open={!!review} onClose={() => { setReview(null); setError(""); }} label="Review suggested plan" modalOnDesktop>
      {review && <div className="flex min-h-0 flex-1 flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
        <div className="flex items-center justify-between gap-2"><h2 className="t-headline">Your suggested plan</h2><button type="button" className="press btn btn-sm btn-plain" onClick={() => setReview(null)}>Close</button></div>
        <p className="t-caption mt-1">Today, Malaysia time</p>
        <div className="min-h-0 flex-1 overflow-y-auto py-3">
          <PlanBar segments={review.segments} />
          <ol className="mt-4 space-y-3">
            {review.segments.map((s) => { const { label, icon: Icon, bg, fg } = segmentStyle[s.kind]; return <li key={s.kind} className="flex items-start gap-3"><span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${bg} ${fg}`}><Icon size={19} aria-hidden /></span><div className="min-w-0 flex-1"><p className="font-semibold">{s.kind === "study" ? review.session.title : label}</p><p className="t-caption">{clock(s.start)} to {clock(s.end)} ({s.minutes} min)</p>{s.kind === "buffer" && <p className="t-caption">Estimated transition allowance. Check your route.</p>}</div></li>; })}
          </ol>
          <p className="t-caption mt-4">Save study time only. Free time and transition stay open. This is a focus block, not a completion estimate.</p>
          {changed && <p role="alert" className="mt-3 text-sm text-orange">Your schedule changed. Close and review the updated plan.</p>}
          {error && <p role="alert" className="mt-3 text-sm text-red">{error}</p>}
        </div>
        <div className="flex flex-col gap-2 border-t border-sep pt-3">
          <button type="button" disabled={changed} className="press btn btn-primary w-full justify-center disabled:opacity-40" onClick={() => {
            if (changed || !plan) return;
            const result = confirmStudyPlan([plan.session], plan.blocked);
            if (!result.ok) { setError(result.error ?? "Could not save your plan."); return; }
            setReview(null); showToast("Study time saved to your calendar");
          }}>Confirm & save study time</button>
          <button type="button" className="press btn btn-plain w-full justify-center" onClick={() => { setDismissed(review.session.id); setReview(null); }}>Not now</button>
        </div>
      </div>}
    </Sheet>, document.body)}
  </>;
}
