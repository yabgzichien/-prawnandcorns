"use client";

import { createPortal } from "react-dom";
import { useState } from "react";
import { Bell } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { useApp } from "@/lib/state";
import { type Assignment } from "@/lib/data/academics";
import { localMinute, submissionChoices, submissionRef } from "@/lib/submission-reminders";

export function SubmissionReminder({task}: {task:Assignment}) {
  const {reminders, saveEntry, deleteEntry} = useApp();
  const [now, setNow] = useState(0);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const ref = submissionRef(task.id);
  const saved = reminders.find(r => r.ref === ref);
  function schedule(time: string) {
    if (!time || !(Date.parse(time + ":00+08:00") > new Date().getTime())) {
      setError("Choose a future time in Malaysia."); return;
    }
    const [date,start] = time.split("T");
    const result = saveEntry({kind:"reminder", id:saved?.id, submissionId:task.id, title:("Submit " + task.title + " on Moodle").slice(0,120), date, start, place:"", end:""});
    if (!result.ok) { setError(result.error); return; }
    setNow(0);
  }
  return <>
    <button type="button" className="press inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-accent" onClick={() => {
      setValue(saved?.at.slice(0,16) ?? ""); setError(""); setNow(new Date().getTime());
    }}><Bell size={16} strokeWidth={1.75} aria-hidden="true" />{saved ? "Reminder: " + saved.at.slice(0,16).replace("T"," ") + " MYT" : "Remind me to submit"}</button>
    {typeof document !== "undefined" && createPortal(<Sheet fitContent open={!!now} onClose={() => setNow(0)} label="Submission reminder" modalOnDesktop>
      <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain px-5 pb-7 pt-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="t-headline">Remind me to submit</h2>
          <button type="button" className="press min-h-11 font-semibold text-accent" onClick={() => setNow(0)}>Close</button>
        </div>
        <p className="font-semibold">{task.title}</p>
        <p className="t-sub">Find this reminder in My plans and in Compass notifications when it’s due. Uses your current date and Malaysia time.</p>
        {Date.parse(task.due) <= now && <p className="text-sm text-label-2">The sample deadline has passed. You can still set a personal reminder.</p>}
        <div className="divide-y divide-sep">{submissionChoices(now,task.due).map(c => <button key={c.label} type="button" className="press-row block min-h-11 w-full text-left font-semibold text-accent" onClick={() => schedule(localMinute(c.at))}>{c.label}</button>)}</div>
        <label className="block text-sm font-semibold">Choose a time (MYT)
          <input type="datetime-local" className="mt-2 block min-h-11 w-full min-w-0 rounded-lg border border-sep bg-surface px-2 text-base" value={value} min={localMinute(now)} onChange={e => {setValue(e.target.value); setError("");}} />
        </label>
        {error && <p role="alert" className="text-red">{error}</p>}
        <button type="button" disabled={!value} className="press btn btn-primary w-full disabled:opacity-40" onClick={() => schedule(value)}>Save reminder</button>
        {saved && <button type="button" className="press btn btn-plain w-full" onClick={() => {deleteEntry("reminder",saved.id); setNow(0);}}>Remove reminder</button>}
      </div>
    </Sheet>, document.body)}
  </>;
}
