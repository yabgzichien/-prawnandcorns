"use client";

import { useMemo, useRef, useState } from "react";
import { CalendarOff, Check, Paperclip, TriangleAlert, X } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import { COURSE_BY_ID } from "@/lib/data/academics";
import { LEAVE_REASONS, LEAVE_REASON_INFO, MAX_LEAVE_DAYS, checkLeave, classesMissed, leaveWarnings, proofProblem, rangeLabel, ymdLabel, type LeaveProof, type LeaveReason, type LeaveSlip } from "@/lib/leave";
import { DEMO_NOW } from "@/lib/time";
import { useApp } from "@/lib/state";
import { Pill } from "@/components/ui/kit";

type Card = Extract<AgentCard, { kind: "leave" }>;
const input = "mt-1 block min-h-[44px] w-full min-w-0 rounded-lg border border-sep bg-surface px-2 text-[16px] outline-none focus-visible:ring-2 focus-visible:ring-accent";
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/**
 * The leave slip form. The student gives a reason and the dates, attaches proof, sees which classes they will miss and
 * confirms. The file never leaves this device: only its name and size are kept, and nothing is sent to a real office.
 */
export function LeaveCard({ card }: { card: Card }) {
  const { submitLeaveSlip } = useApp();
  const [reason, setReason] = useState<LeaveReason>(card.draft.reason);
  const [start, setStart] = useState(card.draft.start);
  const [end, setEnd] = useState(card.draft.end);
  const [note, setNote] = useState(card.draft.note);
  const [proof, setProof] = useState<LeaveProof | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<LeaveSlip | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const missed = useMemo(() => classesMissed(start, end), [start, end]);
  const counted = missed.filter((m) => !m.cancelled);
  const warnings = useMemo(() => (start && end && end >= start ? leaveWarnings(start, end) : []), [start, end]);
  const info = LEAVE_REASON_INFO[reason];
  const touch = () => setError("");

  if (saved) {
    return (
      <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Leave slip confirmed">
        <p role="status" className="flex items-start gap-2 px-3.5 py-3 text-[0.9rem] font-medium"><Check size={17} className="mt-0.5 shrink-0 text-green" strokeWidth={3} aria-hidden />Leave slip {saved.id} saved in this browser for {rangeLabel(saved.start, saved.end)}. This demo sends nothing to a real office.</p>
        <p className="t-caption border-t border-sep px-3.5 py-2.5">{info.label}. Proof: {saved.proof.name}. {saved.missed.length} class{saved.missed.length === 1 ? "" : "es"} covered. Tell your lecturers if you miss a quiz, a lab or a presentation.</p>
      </section>
    );
  }

  const pick = (file: File | undefined) => {
    touch();
    if (!file) return;
    const problem = proofProblem(file);
    if (problem) { setProof(null); setError(problem); if (fileRef.current) fileRef.current.value = ""; return; }
    setProof({ name: file.name, size: file.size });
  };

  const confirm = () => {
    const r = submitLeaveSlip({ reason, start, end, note, proof });
    if (r.ok) setSaved(r.slip); else setError(r.error);
  };
  const problems = checkLeave({ reason, start, end, note, proof }, DEMO_NOW);

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Leave slip, not confirmed">
      <header className="flex items-start gap-3 border-b border-sep p-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><CalendarOff size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1"><h3 className="text-[0.95rem] font-semibold tracking-[-0.01em]">Leave slip</h3><p className="t-caption">Filed on the leave page, no email needed. Not booked until you confirm.</p></div>
        <Pill tone="orange">Not confirmed</Pill>
      </header>

      <div className="space-y-3 px-3.5 py-3">
        {card.datesAssumed && <p className="rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange">I did not see a date, so I used today. Change it below if you need another day.</p>}

        <div>
          <p id="leave-reason" className="t-caption mb-1.5 font-semibold text-label">Why are you absent?</p>
          <div role="radiogroup" aria-labelledby="leave-reason" className="flex flex-wrap gap-2">
            {LEAVE_REASONS.map((r) => <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => { touch(); setReason(r); }} className={`press min-h-11 rounded-full px-3.5 text-[0.85rem] font-semibold ${reason === r ? "bg-accent text-accent-fg" : "bg-surface-2 text-label"}`}>{LEAVE_REASON_INFO[r].label}</button>)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="t-caption font-semibold text-label">First day<input type="date" value={start} onChange={(e) => { touch(); setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value); }} className={input} /></label>
          <label className="t-caption font-semibold text-label">Last day<input type="date" value={end} min={start} onChange={(e) => { touch(); setEnd(e.target.value); }} className={input} /></label>
        </div>

        <label className="t-caption block font-semibold text-label">Reason for absence
          <textarea value={note} maxLength={300} rows={3} onChange={(e) => { touch(); setNote(e.target.value); }} className={`${input} py-2 leading-snug`} />
        </label>

        <div>
          <p className="t-caption font-semibold text-label">Proof: {info.proof}</p>
          <p className="t-caption mb-1.5">{info.hint} PDF, JPG or PNG, up to 5 MB. The file stays on this device; Compass keeps only its name.</p>
          <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="sr-only" id="leave-proof" aria-label={`Attach ${info.proof.toLowerCase()}`} onChange={(e) => pick(e.target.files?.[0])} />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="press btn btn-sm btn-tint"><Paperclip size={14} aria-hidden /> {proof ? "Replace file" : "Attach proof"}</button>
            {proof && <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-3 pr-1 text-[0.82rem]"><span className="truncate">{proof.name}, {kb(proof.size)}</span><button type="button" aria-label="Remove file" onClick={() => { setProof(null); if (fileRef.current) fileRef.current.value = ""; }} className="press grid h-7 w-7 place-items-center rounded-full"><X size={14} aria-hidden /></button></span>}
          </div>
        </div>
      </div>

      <div className="border-t border-sep px-3.5 py-3" aria-live="polite">
        <p className="mb-1.5 text-[0.88rem] font-semibold">{start && end && end >= start ? `Classes you will miss, ${rangeLabel(start, end)}` : "Classes you will miss"}</p>
        {end >= start && missed.length === 0 && <p className="t-caption">No timetable classes fall on those days.</p>}
        {end < start && <p className="t-caption">Choose a last day that is the same as or after the first day.</p>}
        {end >= start && (
          <ul className="space-y-1.5">
            {missed.map((m) => {
              const c = COURSE_BY_ID[m.session.courseId];
              return (
                <li key={`${m.date}-${m.session.id}`} className="flex items-baseline justify-between gap-3 text-[0.86rem]">
                  <span className={`min-w-0 ${m.cancelled ? "text-label-2 line-through" : ""}`}><span className="font-semibold">{c.code}</span> {m.session.kind}, {m.session.room}</span>
                  <span className="t-caption shrink-0">{m.cancelled ? "Already cancelled" : `${ymdLabel(m.date)}, ${m.session.start} to ${m.session.end}`}</span>
                </li>
              );
            })}
          </ul>
        )}
        {end >= start && counted.length > 0 && <p className="t-caption mt-2">{counted.length} class{counted.length === 1 ? "" : "es"} covered by this slip. It repeats the weekly demo timetable for each day.</p>}
        {warnings.map((w) => <p key={w.text} className="mt-2 flex items-start gap-2 rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />{w.text}</p>)}
      </div>

      <div className="border-t border-sep p-3">
        {error && <p className="mb-2 text-[0.8rem] text-red" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={confirm} className="press btn btn-sm btn-primary"><Check size={14} aria-hidden /> Confirm leave slip</button>
          {problems.length > 0 && <span className="t-caption min-w-0 flex-1">{problems[0].message}</span>}
        </div>
        <p className="t-caption mt-2">One slip covers up to {MAX_LEAVE_DAYS} days. Saved in this browser only, nothing is sent to a real office.</p>
      </div>
    </section>
  );
}
