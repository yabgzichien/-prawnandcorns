"use client";

import { Check, ChevronDown } from "lucide-react";
import { TRACE_LABEL, limitTrace, type TraceStep } from "@/lib/trace";

/**
 * "How I decided": what the agent read, which rules it applied, what it tried and what it checked.
 * Every line comes from the code that did the work. A native disclosure, so the keyboard works and reduced motion has nothing to turn off.
 */
export function TraceList({ steps, title = "How I decided" }: { steps: readonly TraceStep[]; title?: string }) {
  const shown = limitTrace(steps);
  if (shown.length === 0) return null;
  return (
    <details className="group rounded-xl bg-surface-2">
      <summary className="press-row flex min-h-[44px] cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-[0.82rem] font-semibold text-label-2 [&::-webkit-details-marker]:hidden">
        <Check size={14} className="shrink-0 text-green" strokeWidth={3} aria-hidden />
        <span className="flex-1">{title}</span>
        <ChevronDown size={15} aria-hidden className="shrink-0 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
      </summary>
      <ol className="space-y-2 px-3 pb-3 pt-1">
        {shown.map((s, i) => (
          <li key={i} className="grid grid-cols-[4.75rem_minmax(0,1fr)] gap-2 text-[0.8rem] leading-[1.4]">
            <span className="pt-px text-[0.68rem] font-semibold uppercase tracking-[0.06em] text-label-3">{TRACE_LABEL[s.kind]}</span>
            <span className="min-w-0 text-label [overflow-wrap:anywhere]">{s.text}{s.source ? <span className="text-label-3"> Source: {s.source}.</span> : null}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
