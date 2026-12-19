"use client";

import { PersonalEventMove } from "./EventAlternatives";
import Link from "next/link";
import { ArrowUpRight, BookOpen, CalendarClock, ChevronDown, DoorOpen, Footprints } from "lucide-react";
import type { RippleImpact } from "@/lib/assistant-intelligence/ripple";
import { AssignmentFollowThrough } from "./AssignmentFollowThrough";

const ICON = { study: BookOpen, deadline: BookOpen, booking: DoorOpen, event: CalendarClock, travel: Footprints };
function ImpactRow({ impact }: { impact: RippleImpact }) {
  const Icon = ICON[impact.kind];
  return <li className="flex min-w-0 items-start gap-2.5 py-2">
    <Icon size={17} className={"mt-0.5 shrink-0 " + (impact.attention ? "text-orange" : "text-accent")} aria-hidden/>
    <div className="min-w-0 flex-1">
      <p className="break-words text-[0.85rem] font-semibold">{impact.title}</p>
      <p className="mt-0.5 break-words text-[0.8rem] leading-relaxed text-label-2">{impact.detail}</p>
      {impact.kind === "event" && impact.attention && <PersonalEventMove id={impact.targetId}/>}
      {impact.kind === "booking" && <Link href="/library" className="press inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent">Review reservations <ArrowUpRight size={13} aria-hidden/></Link>}
      {impact.kind === "travel" && <Link href="/map" className="press inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-accent">Open campus map <ArrowUpRight size={13} aria-hidden/></Link>}
    </div>
  </li>;
}
export function RippleSummary({ impacts }: { impacts: readonly RippleImpact[] }) {
  const first = impacts[0];
  if (!first) return null;
  const attention = impacts.filter(i => i.attention).length;
  return <section className="mb-3 border-b border-sep pb-2" aria-label="Ripple impact">
    <div className="flex items-baseline justify-between gap-2">
      <h4 className="text-[0.95rem] font-semibold">What this affects</h4>
      <span className="text-xs font-medium text-label-2">{impacts.length} {impacts.length === 1 ? "impact" : "impacts"}</span>
    </div>
    <p className="t-caption mt-0.5">{attention ? attention + (attention === 1 ? " item needs attention." : " items need attention.") : "Review the changed commitments and estimated effects."} Findings from fictional campus data.</p>
    <ul><ImpactRow impact={first}/></ul>
    {impacts.length > 1 && <details className="group pb-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[0.8rem] font-semibold text-accent"><ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden/> See {impacts.length - 1} more {impacts.length === 2 ? "impact" : "impacts"}</summary>
      <ul className="divide-y divide-sep">{impacts.slice(1).map(i => <ImpactRow key={i.kind + ":" + i.targetId} impact={i}/>)}</ul>
    </details>}
    {impacts.some(i=>i.kind === "booking" || i.kind === "event" || i.kind === "travel") && <p className="t-caption pb-2">Reservations, personal events and routes still need your review. Approving a study plan will not change them.</p>}
  </section>;
}
export function RippleFollowThrough({ impacts }: { impacts?: readonly RippleImpact[] }) {
  const id = impacts?.find(i => i.assignmentId)?.assignmentId;
  return id ? <AssignmentFollowThrough assignmentId={id}/> : null;
}
