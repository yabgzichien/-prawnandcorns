"use client";

import { useMemo, useState } from "react";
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
    <div className="mt-3 border-t border-sep pt-2.5 text-sm" data-testid="clash-resolution">
      {freeTimes.length > 0 && onUseTime && (
        <div role="group" aria-label="Compass suggests">
          <p className="mb-2 font-semibold">Compass suggests</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2">
            {freeTimes.map((t) => (
              <button key={t.start} type="button" aria-label={`Use ${t.start} to ${t.end}`} onClick={() => onUseTime(t)}
                className="press scroll-mb-24 min-h-11 rounded-xl border border-accent bg-accent-soft px-1 font-semibold tabular-nums hover:ring-1 hover:ring-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                {t.start} <span className="font-normal">to</span> {t.end}
              </button>
            ))}
          </div>
        </div>
      )}
      {studyMove && <div className={freeTimes.length ? "mt-3" : ""}>
        <p className="text-label-2 [overflow-wrap:anywhere]">Keep this time and reschedule &ldquo;{studyMove.title}&rdquo;?</p>
        <button type="button" className="press mt-2 scroll-mb-24 min-h-11 w-full rounded-xl border border-sep px-2 py-1.5 font-semibold hover:border-accent" onClick={() => {
          setError("");
          const r = applyUpdates([studyMove.fix]);
          if (!r.ok) setError(r.error);
        }}>Move study session <span className="block font-normal tabular-nums">{studyMove.to.start} to {studyMove.to.end}</span></button>
        {error && <p role="alert" className="mt-1 text-sm text-red">{error}</p>}
      </div>}
    </div>
  );
}
