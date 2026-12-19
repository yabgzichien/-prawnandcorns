"use client";

import { useId, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import { assessCommitment, type CommitmentVerdict } from "@/lib/advice/commitment";
import { compareCommitment } from "@/lib/assistant-intelligence/compare";
import { POLICY_NOTE } from "@/lib/advice/policy";
import { dateLabel } from "@/lib/events/checks";
import { useApp } from "@/lib/state";
import { DEMO_NOW } from "@/lib/time";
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
  const hoursId = useId();
  const [hours, setHours] = useState(card.request.hoursPerWeek);
  const [draftHours, setDraftHours] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const request = useMemo(() => ({ ...card.request, hoursPerWeek: hours, hoursAssumed: card.request.hoursAssumed && !touched, assumptions: touched ? [] : card.request.assumptions }), [card.request, hours, touched]);
  const result = useMemo(() => assessCommitment({ request, sources, prefs, goals, assignments, submitted, now: DEMO_NOW }), [request, sources, prefs, goals, assignments, submitted]);
  const v = VERDICT[result.verdict];
  const reduced = Math.max(0.5, Math.floor(hours) / 2);
  const comparison = useMemo(() => compareCommitment({ request, sources, prefs, goals, assignments, submitted, now: DEMO_NOW }, reduced), [request, sources, prefs, goals, assignments, submitted, reduced]);
  const options = [{ key: "full", title: "Take it on", ...comparison.full }, { key: "reduced", title: "Negotiate fewer hours", ...comparison.reduced }, { key: "none", title: "Keep current commitments", ...comparison.none }];
  const widest = Math.max(1, ...result.weeks.map((w) => w.freeHours));
  const clamp = (h: number) => Math.min(40, Math.max(0.5, Math.round(h * 2) / 2));
  const commitHours = () => {
    if (draftHours !== null && draftHours.trim() && Number.isFinite(Number(draftHours))) {
      setTouched(true); setHours(clamp(Number(draftHours)));
    }
    setDraftHours(null);
  };
  const step = (d: number) => { setDraftHours(null); setTouched(true); setHours((h) => clamp(h + d)); };

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Commitment advice">
      <header className="px-3.5 pb-2 pt-3.5">
        <h3 className="break-words text-[0.95rem] font-semibold">What if: {request.title}</h3>
        <p role="status" className={"mt-1 text-sm font-medium " + (result.verdict === "overloaded" ? "text-red" : result.verdict === "trade-offs" ? "text-orange" : "text-green")}>{v.label}</p>
      </header>

      <div className="space-y-2.5 px-3.5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={hoursId} className="text-[0.8rem] font-medium text-label-2">Hours per week</label>
          <div className="inline-flex max-w-full items-center rounded-xl bg-surface-2">
            <button type="button" aria-label="Half an hour less a week" disabled={hours <= 0.5} onClick={() => step(-0.5)} className="press grid h-11 w-11 shrink-0 place-items-center disabled:opacity-40"><Minus size={16} aria-hidden /></button>
            <input id={hoursId} type="number" inputMode="decimal" min={0.5} max={40} step={0.5} value={draftHours ?? hours} onChange={e=>setDraftHours(e.target.value)} onBlur={commitHours} onKeyDown={e=>{ if(e.key==="Enter"){e.preventDefault(); e.currentTarget.blur();} }} className="h-11 w-12 min-w-0 bg-transparent text-center text-sm font-semibold tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"/>
            <button type="button" aria-label="Half an hour more a week" disabled={hours >= 40} onClick={() => step(0.5)} className="press grid h-11 w-11 shrink-0 place-items-center disabled:opacity-40"><Plus size={16} aria-hidden /></button>
          </div>
        </div>
        {result.assumptions.map((a) => <p key={a} className="rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange">{a}</p>)}

        {(result.collisions[0] || result.pressure[0] || result.protectedHit[0]) && <p className="text-[0.8rem] leading-relaxed text-label-2">{result.collisions[0] || result.pressure[0] || result.protectedHit[0]}</p>}
        <div aria-label="Compare your options" className="space-y-2">
          <h4 className="text-[0.9rem] font-semibold">Compare your options</h4>
          <p className="t-caption">Time left in your busiest week.</p>
          <ul className="divide-y divide-sep">
            {options.filter(o => o.key !== "reduced" || o.hours < hours).map(o => <li key={o.key} className="flex min-w-0 items-baseline justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="break-words text-[0.85rem] font-medium">{o.title}</p>
                <p className="t-caption">{o.hours ? "+" + o.hours : "No extra"} {o.hours ? "h/week" : "hours"}{o.key !== "full" ? ". " + VERDICT[o.verdict].label : ""}.</p>
              </div>
              <p className={"shrink-0 text-right text-[1.05rem] font-semibold tabular-nums " + (o.minimumSlack < 0 ? "text-red" : "text-label")}><span>{Math.abs(o.minimumSlack)} h</span><span className="block text-xs font-normal text-label-2">{o.minimumSlack < 0 ? "short" : "left"}</span></p>
            </li>)}
          </ul>
          {comparison.reduced.collisions.length > 0 && <p className="t-caption">Reducing weekly hours alone does not remove the dated clash. A different time would need checking.</p>}
          <p className="t-caption">Estimates use demo rules, not XMUM policy. Nothing saved.</p>
        </div>
        <details className="border-t border-sep pt-1">
          <summary className="min-h-11 cursor-pointer py-3 text-[0.85rem] font-semibold text-accent">See weekly breakdown</summary>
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
        </details>
      </div>
    </section>
  );
}
