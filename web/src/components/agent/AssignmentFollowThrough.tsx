"use client";

import { useMemo, useState } from "react";
import { Bell, BellOff, CheckCircle2 } from "lucide-react";
import { useStored } from "@/components/portal/useScenario";
import { ASSIGNMENT_WATCH_KEY, assignmentOutcome, parseWatches } from "@/lib/assistant-intelligence/follow-through";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";

export function AssignmentFollowThrough({ assignmentId, compact = false }: { assignmentId: string; compact?: boolean }) {
  const raw = useStored(ASSIGNMENT_WATCH_KEY);
  const watches = useMemo(() => parseWatches(raw), [raw]);
  const { data, failed } = useCampus();
  const { studySessions, submitted } = useApp();
  const [error, setError] = useState("");
  const watched = watches.some(w => w.assignmentId === assignmentId);
  const task = data.live.includes("moodle") && !failed.some(f => f.system === "moodle") ? data.assignments.find(a => a.id === assignmentId) : undefined;
  const outcome = assignmentOutcome(task, studySessions, submitted);
  if (!task && !watched) return null;
  const changeWatch = () => {
    setError("");
    try {
      const current = parseWatches(localStorage.getItem(ASSIGNMENT_WATCH_KEY) ?? "[]");
      const existing = current.some(w => w.assignmentId === assignmentId);
      if (!existing && (!task || current.length >= 20)) { setError("Unable to follow this assignment. Check the source or stop following an existing assignment first."); return; }
      const next = existing ? current.filter(w => w.assignmentId !== assignmentId) : [...current, { assignmentId, startedAt: new Date().toISOString(), lastState: outcome.state, revision: 0 }];
      localStorage.setItem(ASSIGNMENT_WATCH_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event("compass:scenario-changed"));
    } catch { setError("Couldn't save this follow-up in your browser."); }
  };
  if (compact) {
    return <div className="space-y-1.5">
      <button type="button" className={`press btn min-h-11 w-full justify-center gap-1.5 ${watched ? "btn-plain" : "btn-tint"}`} aria-pressed={watched} onClick={changeWatch}>
        {watched ? <><BellOff size={15} aria-hidden/> Stop following</> : <><Bell size={15} aria-hidden/> Follow until done</>}
      </button>
      {error && <p role="alert" className="text-xs text-red">{error}</p>}
    </div>;
  }
  return <div className="flex flex-col gap-1.5 border-t border-sep py-3">
    <div className="flex items-center gap-2">
      {outcome.state === "submitted" ? <CheckCircle2 size={17} className="shrink-0 text-green" aria-hidden/> : <Bell size={17} className="shrink-0 text-accent" aria-hidden/>}
      <div className="min-w-0 flex-1">
        <p className="text-[0.85rem] font-semibold">{watched ? "Following through" : "Follow this assignment?"}</p>
        <p className="t-caption" role={watched ? "status" : undefined}>{task?.title ?? "Assignment"}{watched ? ": " + outcome.label : ""}</p>
      </div>
      <button type="button" className="press btn btn-sm btn-tint min-h-11 shrink-0" aria-pressed={watched} onClick={changeWatch}>
        {watched ? <><BellOff size={14} aria-hidden/> Stop</> : "Follow until done"}
      </button>
    </div>
    <p className="t-caption">{watched ? outcome.detail + " Checked while Compass is open." : "Checks study and submission status while Compass is open."}</p>
    {error && <p role="alert" className="text-xs text-red">{error}</p>}
  </div>;
}
