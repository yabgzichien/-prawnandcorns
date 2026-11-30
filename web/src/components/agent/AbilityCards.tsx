"use client";

import { motion, useReducedMotion } from "motion/react";
import { CalendarPlus, ClipboardCheck, ListChecks, Scale, X } from "lucide-react";
import { useState } from "react";
import { ABILITIES, AGENT_PROMISE, type AbilityId } from "@/lib/agent-abilities";
import { SPRING } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { DAY_LETTERS, PreferenceCard } from "./PreferenceCard";

const ICON: Record<AbilityId, typeof Scale> = { plan: ListChecks, check: Scale, add: CalendarPlus, review: ClipboardCheck };

/**
 * The first thing a student sees: who Compass is, what it does, and four things to tap that really work.
 * Responds on press, enters with a spring that does not overshoot, and skips the movement when the system asks for less.
 */
export function AbilityIntro({ onRun, heading = true }: { onRun: (prompt: string) => void; heading?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <div>
      {heading && (
        <>
          <h3 className="t-title !text-[1.8rem] !tracking-[-0.025em]">Compass, your planning agent</h3>
          <p className="t-sub mt-2">{AGENT_PROMISE}</p>
        </>
      )}
      <div role="group" aria-label="What Compass can do" className="mt-6 grid gap-2.5 sm:grid-cols-2">
        {ABILITIES.map((a, i) => {
          const Icon = ICON[a.id];
          return (
            <motion.button key={a.id} type="button" onClick={() => onRun(a.prompt)}
              initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: reduce ? 0 : i * 0.04 }}
              className="press flex min-w-0 flex-col items-start gap-1.5 rounded-2xl border border-sep bg-surface p-3.5 text-left hover:bg-surface-2">
              <span className="flex items-center gap-2 text-[0.95rem] font-semibold tracking-[-0.01em]"><Icon size={17} className="shrink-0 text-accent" aria-hidden />{a.title}</span>
              <span className="text-[0.82rem] leading-[1.4] text-label-2">{a.promise}</span>
              <span className="mt-0.5 text-[0.8rem] font-medium leading-[1.35] text-accent [overflow-wrap:anywhere]">Try: &ldquo;{a.prompt}&rdquo;</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** What Compass remembers about the student's week. Always visible, always removable. */
export function RoutineEditor() {
  const { preferences, savePreferences } = useApp();
  const [adding, setAdding] = useState(false);
  const blocks = preferences.protectedBlocks;
  return (
    <section aria-label="Your routine" className="rounded-2xl bg-surface p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[0.92rem] font-semibold tracking-[-0.01em]">Your routine</h4>
          <p className="t-caption">Time Compass keeps free when it plans. Saved in this browser only.</p>
        </div>
        <button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding} className="press btn btn-sm btn-tint min-h-11 shrink-0">{adding ? "Close" : "Add"}</button>
      </div>
      {blocks.length === 0 && !adding && <p className="mt-2 text-[0.85rem] text-label-2">Nothing yet. Try saying: &ldquo;Remember that I play badminton on Tuesday and Thursday from 5 to 7pm.&rdquo;</p>}
      {blocks.length > 0 && (
        <ul className="mt-2 divide-y divide-sep">
          {blocks.map((b) => (
            <li key={b.id} className="flex items-center gap-2 py-1.5">
              <div className="min-w-0 flex-1"><p className="truncate text-[0.88rem] font-semibold">{b.label}</p><p className="t-caption">{b.days.map((d) => DAY_LETTERS[d]).join(", ")}, {b.start} to {b.end}</p></div>
              <button type="button" aria-label={`Remove ${b.label}`} onClick={() => savePreferences({ ...preferences, protectedBlocks: blocks.filter((x) => x.id !== b.id) }, `Removed ${b.label} from your routine`)} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-label-2"><X size={16} aria-hidden /></button>
            </li>
          ))}
        </ul>
      )}
      {adding && <div className="mt-3"><PreferenceCard key={blocks.length} card={{ kind: "preference", reading: { isRequest: true, block: null, missing: ["days", "time"], notes: [] } }} /></div>}
    </section>
  );
}
