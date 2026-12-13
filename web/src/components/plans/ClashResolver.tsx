"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { freeTimesFor, studyMoveFor, type EntryDraft, type FreeTime } from "@/lib/plans/entries";
import { useTimeline } from "@/components/home/useTimeline";
import { useCampus } from "@/lib/sync/CampusProvider";
import { extraHardBlocks } from "@/lib/intelligence";
import { classBlocksFrom, tasksWithGoals } from "@/lib/planning-demo";
import { asMalaysiaIso } from "@/lib/planning";
import { DEMO_NOW } from "@/lib/time";
import { useApp } from "@/lib/state";

/**
 * When a new event overlaps something, Compass does not stop at the warning. It offers the nearest free times
 * of the same length that day, and, when the overlap is a saved study session, to move that session instead.
 * The times are worked out by code from the calendar. A tap only fills the form or asks the app to move the
 * session through the same checks as every other change, with Undo.
 */
export function ClashResolver({ draft, onUseTime }: { draft: EntryDraft; onUseTime?: (t: FreeTime) => void }) {
  const items = useTimeline();
  const { applyUpdates, studySessions, reminders, personalEvents, goals, submitted, bookings } = useApp();
  const { data, changes } = useCampus();
  const [error, setError] = useState("");
  const freeTimes = useMemo(() => (onUseTime ? freeTimesFor(items, draft) : []), [items, draft, onUseTime]);
  const studyMove = useMemo(() => studyMoveFor(items, draft, { studySessions, reminders, personalEvents }, {
    now: asMalaysiaIso(DEMO_NOW.getTime()),
    tasks: tasksWithGoals(data.assignments, goals, submitted),
    classBlocks: [...classBlocksFrom(data.classes), ...extraHardBlocks(bookings)],
    changeIds: new Set(changes.map((c) => c.id)),
  }), [items, draft, studySessions, reminders, personalEvents, goals, submitted, bookings, data, changes]);
  if (freeTimes.length === 0 && !studyMove) return null;
  return (
    <div className="rounded-xl bg-accent-soft px-3 py-2.5" data-testid="clash-resolution">
      <p className="flex items-center gap-1.5 text-[0.82rem] font-semibold text-accent"><Sparkles size={14} aria-hidden /> Compass suggests</p>
      {freeTimes.length > 0 && onUseTime && <div className="mt-1.5 flex flex-wrap gap-1.5">
        {freeTimes.map((t) => <button key={t.start} type="button" onClick={() => onUseTime(t)} className="press btn btn-sm btn-tint">Use {t.start} to {t.end}</button>)}
      </div>}
      {studyMove && <div className={freeTimes.length > 0 ? "mt-2" : "mt-1"}>
        <p className="text-[0.8rem] text-label-2">{freeTimes.length > 0 ? "Or keep this time and move" : "Keep this time and move"} your study session &ldquo;{studyMove.title}&rdquo; from {studyMove.from.start} to {studyMove.to.start} to {studyMove.to.end}.</p>
        <button type="button" className="press btn btn-sm btn-tint mt-1.5" onClick={() => {
          setError("");
          const r = applyUpdates([studyMove.fix]);
          if (!r.ok) setError(r.error);
        }}>Move study session</button>
        {error && <p role="alert" className="mt-1 text-[0.8rem] text-red">{error}</p>}
      </div>}
    </div>
  );
}
