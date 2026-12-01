"use client";

import Link from "next/link";
import { useState } from "react";
import { Clock, MapPin, CheckCircle, AlertTriangle, ArrowRight, ChevronDown, Utensils, BookOpen, Coffee } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import type { CardResolutionState } from "@/lib/chat-history/types";
import type { GapResult } from "@/lib/intelligence";
import { timeOf, dateShort } from "@/lib/time";
import { Pill } from "@/components/ui/kit";
import { UpdatesCard } from "./UpdatesCard";

type Card = Extract<AgentCard, { kind: "smart-gap" | "day-recovery" }>;
export function IntelligenceCard({
  card,
  onNavigate,
  historical,
  cardState,
  onCardStateChange,
  scheduleChanged,
  onRecheck,
}: {
  card: Card;
  onNavigate: () => void;
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
  scheduleChanged?: boolean;
  onRecheck?: () => void;
}) {
  if (card.kind === "smart-gap") {
    return (
      <GapCard
        result={card.result}
        onNavigate={onNavigate}
        historical={historical}
        scheduleChanged={scheduleChanged}
        onRecheck={onRecheck}
      />
    );
  }
  const { result } = card;
  const unresolved = result.conflicts.filter(c => !c.resolution.startsWith("Suggested "));
  return <section className="space-y-3" aria-label="Adaptive day recovery">
    <div>
      <p className="text-xs font-medium text-label-2">{dateShort(new Date(result.date+"T12:00:00+08:00"))}{historical ? " (historical check, revalidated live)" : ""}</p>
      <h3 className="mt-1 text-xl font-semibold">{result.conflicts.length ? `${result.proposal.fixes.length} study sessions can be moved` : "Your day is on track"}</h3>
      <p className="t-caption mt-1">{result.conflicts.length} affected commitments. {result.proposal.fixes.length} proposed study moves.</p>
    </div>
    {result.proposal.fixes.length > 0 && (
      <UpdatesCard
        card={{ proposal: result.proposal }}
        historical={historical}
        cardState={cardState}
        onCardStateChange={onCardStateChange}
      />
    )}
    {unresolved.length > 0 && <div className="rounded-xl bg-surface p-3"><h4 className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle size={16} className="text-orange"/> Needs your attention</h4>{unresolved.map((c,i) => <div key={i} className="mt-2 text-sm"><p className="font-medium">{c.label}</p><p className="t-caption">Clashes with {c.with}. {c.resolution}</p></div>)}
      <Link href="/hub?section=library" onClick={onNavigate} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">Review library bookings <ArrowRight size={14}/></Link>
    </div>}
  </section>;
}

function GapCard({
  result,
  onNavigate,
  historical,
  scheduleChanged,
  onRecheck,
}: {
  result: GapResult;
  onNavigate: () => void;
  historical?: boolean;
  scheduleChanged?: boolean;
  onRecheck?: () => void;
}) {
  const [budget, setBudget] = useState(result.minutes);
  const [selected, setSelected] = useState(0);
  const max = result.availableMinutes ?? result.minutes;
  const presets = [...new Set([15,30,45,60,result.minutes].filter(n => n <= max))].sort((a,b) => a-b);
  const option = result.options[selected];
  const fit = result.options.filter(o => o.total <= budget).length;
  const until = new Date(Date.parse(result.until) + (budget-result.minutes)*60_000);
  const chartMax = Math.max(1, budget, ...result.options.map(o=>o.total));
  const icons = [Utensils, BookOpen, Coffee];
  return <section className="space-y-4" aria-label="Smart gap planner">
    <div>
      <div className="flex items-center justify-between gap-2"><h3 className="text-lg font-semibold">Smart gap planner</h3><Pill tone="blue">{historical ? "Historical estimate" : "Estimates"}</Pill></div>
      {historical && scheduleChanged && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-orange-soft px-3 py-2 text-[0.78rem] text-orange" role="status">
          <span>Your schedule changed since this check.</span>
          {onRecheck && (
            <button type="button" onClick={onRecheck} className="press font-semibold underline underline-offset-2">
              Recheck now
            </button>
          )}
        </div>
      )}
      <div className="mt-3 flex items-baseline gap-2"><Clock size={19} className="self-center text-accent"/><p className="text-2xl font-semibold tabular-nums">{budget} minutes free</p></div>
      <p className="t-caption mt-1">Until {timeOf(until)}. {result.origin ? `${result.originExplicit ? "From" : "Assumed start:"} ${result.origin}` : "Starting location unknown"}.</p>
      {result.next && <p className="mt-1 text-sm">Next: {result.next.label}, {timeOf(new Date(result.next.start))}{result.next.room ? ` at ${result.next.room}` : ""}</p>}
    </div>
    {presets.length > 1 && <div role="group" aria-label="Time budget" className="flex flex-wrap gap-1.5 rounded-xl bg-surface-2 p-1.5">
      {presets.map(n => <button key={n} type="button" aria-pressed={budget===n} onClick={()=>setBudget(n)} className={`press min-h-10 flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-semibold ${budget===n?"bg-surface text-label shadow-sm":"text-label-2"}`}>{n} min</button>)}
    </div>}
    {result.options.length === 0 ? <p className="text-sm">No activity can be assessed safely. Check your location and next commitment.</p> : <>
      <div className="flex items-center justify-between text-sm"><h4 className="font-semibold">What fits?</h4><span aria-live="polite" className="text-label-2">{fit} of {result.options.length} options</span></div>
      <div role="group" aria-label="Compare activities" className="space-y-1.5">
        {result.options.map((o,i)=>{
          const Icon=icons[i] ?? Clock;
          const fits=o.total<=budget;
          return <button key={o.title} type="button" aria-pressed={selected===i} aria-label={`${o.title}, ${o.total} minutes, ${fits?"Estimated fit":"Too tight"}`} onClick={()=>setSelected(i)} className={`press block w-full rounded-xl px-3 py-3 text-left ${selected===i?"bg-surface ring-1 ring-accent":"bg-surface-2"}`}>
            <div className="flex items-center gap-2"><Icon size={17} className="shrink-0 text-label-2"/><span className="min-w-0 flex-1 text-sm font-medium">{o.title}</span><span className="shrink-0 text-sm font-semibold tabular-nums">{o.total} min</span><span className="sr-only">{fits?"Estimated fit":"Too tight"}</span>{fits?<CheckCircle size={16} className="shrink-0 text-green"/>:<AlertTriangle size={16} className="shrink-0 text-orange"/>}</div>
            <div className="relative mt-2 h-2 rounded-full bg-surface-3" aria-hidden><div className={`h-full rounded-full ${fits?"bg-green":"bg-orange"}`} style={{width:`${o.total/chartMax*100}%`}}/><span className="absolute -top-0.5 bottom-[-2px] w-0.5 bg-label" style={{left:`calc(${budget/chartMax*100}% - 1px)`}}/></div>
          </button>;
        })}
      </div>
      <p className="text-xs text-label-2">Marker = your time limit. Select an activity for details.</p>
      {option && <div className="rounded-xl bg-surface p-3 space-y-3">
        <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold">{option.title}</h4><Pill tone={option.total<=budget?"green":"orange"}>{option.total<=budget?"Estimated fit":"Too tight"}</Pill></div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>{[option.outbound,option.activity,option.onward,option.buffer].map((v,i)=><span key={i} style={{width:`${v/option.total*100}%`,background:i===1?"var(--accent)":i===3?"var(--orange)":"var(--label-3)"}} />)}</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs sm:grid-cols-4">{[["Walk there",option.outbound],["Activity",option.activity],["Walk onward",option.onward],["Buffer",option.buffer]].map(([label,n])=><div key={label}><p className="font-semibold text-sm tabular-nums">{n} min</p><p className="text-label-2">{label}</p></div>)}</div>
        <p className="t-caption">{option.note}</p>
        <Link href={`/hub?section=map&${new URLSearchParams({ focus: option.place, ...(result.origin && result.next?.room ? { from: result.origin, via: option.place, to: result.next.room, outbound: String(option.outbound), onward: String(option.onward) } : {}) })}`} onClick={onNavigate} className="press inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-accent"><MapPin size={15}/> View on campus map <ArrowRight size={14}/></Link>
      </div>}
    </>}
    <p className="text-xs text-label-2">Fictional schedule. Approximate walking times; queues and opening hours unknown.</p>
    <details className="text-xs text-label-2"><summary className="cursor-pointer min-h-8 inline-flex items-center gap-1 font-medium">How this was estimated <ChevronDown size={13}/></summary><ul className="space-y-1.5 pt-1">{result.notes.map(n=><li key={n}>{n}</li>)}</ul></details>
  </section>;
}
