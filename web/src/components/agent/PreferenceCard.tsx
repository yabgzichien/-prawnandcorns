"use client";

import { useState } from "react";
import { Check, Repeat } from "lucide-react";
import type { CardResolutionState } from "@/lib/chat-history/types";
import type { AgentCard } from "@/lib/agent";
import { isTime, toMinutes } from "@/lib/events/checks";
import type { ProtectedBlock } from "@/lib/goals/types";
import { useApp } from "@/lib/state";

type Card = Extract<AgentCard, { kind: "preference" }>;

export const DAY_LETTERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const input = "mt-1 block min-h-[44px] w-full min-w-0 rounded-lg border border-sep bg-surface px-2 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** A routine the student wants kept free. They check the days and times, then press Save. */
export function PreferenceCard({ card, cardState, onCardStateChange }: { card: Card; cardState?: CardResolutionState; onCardStateChange?: (state: CardResolutionState | null) => void }) {
  const { preferences, savePreferences } = useApp();
  const first = card.reading.block;
  const [label, setLabel] = useState(first?.label ?? "Routine");
  const [days, setDays] = useState<number[]>(first?.days ?? []);
  const [start, setStart] = useState(card.reading.missing.includes("time") ? "" : first?.start ?? "");
  const [end, setEnd] = useState(card.reading.missing.includes("time") ? "" : first?.end ?? "");
  const [state, setState] = useState<"edit" | "saved" | "skipped">("edit");
  const [error, setError] = useState("");

  if (cardState?.status === "saved") return <p role="status" className="t-caption rounded-2xl bg-surface px-3.5 py-3">Previously saved: {cardState.summary}. Check Your routine for current status.</p>;
  if (cardState?.status === "rejected") return <p className="t-caption rounded-2xl bg-surface px-3.5 py-3">Not saved.</p>;
  if (state === "saved") return <p role="status" className="flex items-start gap-2 rounded-2xl bg-surface px-3.5 py-3 text-[0.9rem] font-medium"><Check size={17} className="mt-0.5 shrink-0 text-green" strokeWidth={3} aria-hidden />Saved in this browser: {label}, {days.map((d) => DAY_LETTERS[d]).join(", ")} {start} to {end}. Plans now leave that time free. You can undo from the message that appeared.</p>;
  if (state === "skipped") return <p className="t-caption rounded-2xl bg-surface px-3.5 py-3">Not saved.</p>;

  const toggle = (d: number) => { setError(""); setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort())); };
  const save = () => {
    const name = label.trim();
    if (!name) return setError("Give the routine a name.");
    if (!days.length) return setError("Choose at least one day.");
    if (!isTime(start) || !isTime(end) || toMinutes(end) <= toMinutes(start)) return setError("Choose a start time and an end time after it.");
    const block: ProtectedBlock = { id: first?.id ?? `p-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${days.join("")}-${start.replace(":", "")}`, label: name, days, start, end };
    if (preferences.protectedBlocks.length >= 12 && !preferences.protectedBlocks.some((b) => b.id === block.id)) return setError("You already keep 12 routines free. Remove one first.");
    const r = savePreferences({ ...preferences, protectedBlocks: [...preferences.protectedBlocks.filter((b) => b.id !== block.id), block] }, `Routine saved: ${name}`);
    if (r.ok) { setState("saved"); onCardStateChange?.({ status: "saved", summary: `Saved in this browser: ${name}`, savedId: block.id, at: new Date().toISOString() }); } else setError(r.error);
  };

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Routine to keep free">
      <header className="flex items-center gap-2.5 border-b border-sep px-3.5 py-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent"><Repeat size={15} aria-hidden /></span>
        <div className="min-w-0 flex-1"><h3 className="text-[0.95rem] font-semibold tracking-[-0.01em]">Keep this time free</h3><p className="t-caption">Not saved yet. Planning will leave it alone once you save.</p></div>
      </header>
      <div className="space-y-3 px-3.5 py-3">
        {card.reading.notes.map((n) => <p key={n} className="rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange">{n}</p>)}
        <label className="t-caption block font-semibold text-label">Name<input value={label} maxLength={40} onChange={(e) => { setError(""); setLabel(e.target.value); }} className={input} /></label>
        <div>
          <p id="routine-days" className="t-caption mb-1.5 font-semibold text-label">Days</p>
          <div role="group" aria-labelledby="routine-days" className="flex flex-wrap gap-2">
            {DAY_LETTERS.map((d, i) => <button key={d} type="button" aria-pressed={days.includes(i)} onClick={() => toggle(i)} className={`press min-h-11 min-w-11 rounded-full px-3 text-[0.85rem] font-semibold ${days.includes(i) ? "bg-accent text-accent-fg" : "bg-surface-2 text-label"}`}>{d}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="t-caption font-semibold text-label">From<input type="time" step={900} value={start} onChange={(e) => { setError(""); setStart(e.target.value); }} className={input} /></label>
          <label className="t-caption font-semibold text-label">To<input type="time" step={900} value={end} onChange={(e) => { setError(""); setEnd(e.target.value); }} className={input} /></label>
        </div>
        {error && <p className="text-[0.8rem] text-red" role="alert">{error}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={save} className="press btn btn-primary min-h-11 flex-1 justify-center"><Check size={16} aria-hidden /> Save routine</button>
          <button type="button" onClick={() => { setState("skipped"); onCardStateChange?.({ status: "rejected", summary: "Not saved", at: new Date().toISOString() }); }} className="press btn btn-plain min-h-11 flex-1 justify-center">Not now</button>
        </div>
        <p className="t-caption">Saved in this browser only. You can remove it any time under Your routine.</p>
      </div>
    </section>
  );
}
