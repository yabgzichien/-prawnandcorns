"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Scale } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import { assessCommitment, type CommitmentVerdict } from "@/lib/advice/commitment";
import { POLICY_NOTE } from "@/lib/advice/policy";
import { dateLabel } from "@/lib/events/checks";
import { useApp } from "@/lib/state";
import { DEMO_NOW } from "@/lib/time";
import { Pill } from "@/components/ui/kit";
import { TraceList } from "./TraceList";
import { useAgentSources } from "./useAgentSources";

type Card = Extract<AgentCard, { kind: "advice" }>;

const VERDICT: Record<CommitmentVerdict, { label: string; tone: "green" | "orange" | "red"; line: string }> = {
  fits: { label: "Fits", tone: "green", line: "You would still have room every week." },
  "trade-offs": { label: "Fits with trade-offs", tone: "orange", line: "It can work, but some weeks get tight." },
  overloaded: { label: "Would overload you", tone: "red", line: "Something would have to give." },
};

/** The verdict is worked out by code from the numbers shown here. Changing the hours recomputes it on the spot. */
export function AdviceCard({ card }: { card: Card }) {
  const { sources, prefs, goals, assignments, submitted } = useAgentSources();
  const { openAgent } = useApp();
  const [hours, setHours] = useState(card.request.hoursPerWeek);
  const [touched, setTouched] = useState(false);
  const request = useMemo(() => ({ ...card.request, hoursPerWeek: hours, hoursAssumed: card.request.hoursAssumed && !touched, assumptions: touched ? [] : card.request.assumptions }), [card.request, hours, touched]);
  const result = useMemo(() => assessCommitment({ request, sources, prefs, goals, assignments, submitted, now: DEMO_NOW }), [request, sources, prefs, goals, assignments, submitted]);
  const v = VERDICT[result.verdict];
  const widest = Math.max(1, ...result.weeks.map((w) => w.freeHours));
  const step = (d: number) => { setTouched(true); setHours((h) => Math.min(40, Math.max(0.5, Math.round((h + d) * 2) / 2))); };

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Commitment advice">
      <header className="flex items-start gap-2.5 border-b border-sep px-3.5 py-3">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Scale size={15} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[0.95rem] font-semibold tracking-[-0.01em] [overflow-wrap:anywhere]">{request.title}</h3>
          <p className="t-caption">{v.line}</p>
        </div>
        <Pill tone={v.tone}>{v.label}</Pill>
      </header>

      <div className="space-y-3 px-3.5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id="advice-hours" className="text-[0.85rem] font-semibold">Time it takes</p>
          <span role="group" aria-labelledby="advice-hours" className="inline-flex items-center rounded-full bg-surface-2">
            <button type="button" aria-label="Half an hour less a week" onClick={() => step(-0.5)} className="press grid h-11 w-11 place-items-center"><Minus size={16} aria-hidden /></button>
            <span className="min-w-[6.5rem] text-center text-[0.85rem] font-semibold tabular-nums" aria-live="polite">{hours} hours a week</span>
            <button type="button" aria-label="Half an hour more a week" onClick={() => step(0.5)} className="press grid h-11 w-11 place-items-center"><Plus size={16} aria-hidden /></button>
          </span>
        </div>
        {result.assumptions.map((a) => <p key={a} className="rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange">{a}</p>)}

        <ul className="space-y-2.5" aria-label="Free time left each week after this and the work you owe">
          {result.weeks.map((w) => (
            <li key={w.start}>
              <div className="flex items-baseline justify-between gap-2 text-[0.8rem]">
                <span className="font-medium">{w.label}</span>
                <span className={`tabular-nums font-semibold ${w.slackAfter < 0 ? "text-red" : w.slackAfter < 6 ? "text-orange" : "text-green"}`}>{w.slackAfter} h left</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div className="h-full rounded-full bg-accent/35" style={{ width: `${Math.max(0, Math.min(100, (w.slackBefore / widest) * 100))}%` }}>
                  <div className="h-full rounded-full" style={{ width: `${w.slackBefore > 0 ? Math.max(0, Math.min(100, (w.slackAfter / w.slackBefore) * 100)) : 0}%`, background: w.slackAfter < 0 ? "var(--red)" : w.slackAfter < 6 ? "var(--orange)" : "var(--accent)" }} />
                </div>
              </div>
              <p className="t-caption mt-0.5">{w.freeHours} free, {w.owedHours} owed, {w.slackBefore} before, {w.slackAfter} after.</p>
            </li>
          ))}
        </ul>

        <ul className="space-y-1.5">
          {result.reasons.map((r) => <li key={r} className="text-[0.85rem] leading-[1.45] [overflow-wrap:anywhere]">{r}</li>)}
        </ul>

        {request.date && request.start && request.end && (
          <button type="button" onClick={() => openAgent(`I have ${request.title} on ${request.date} from ${request.start} to ${request.end}`)} className="press btn btn-sm btn-tint min-h-11">Check {dateLabel(request.date)} against my calendar</button>
        )}
        <TraceList steps={result.trace} />
        <p className="t-caption">{POLICY_NOTE} You decide. Nothing is saved or booked.</p>
      </div>
    </section>
  );
}
