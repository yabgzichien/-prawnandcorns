"use client";

import { useMemo, useRef, useState } from "react";
import { BedDouble, Check, CheckCircle2, Paperclip, TriangleAlert, Undo2, X } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { LEAVE_REASON_INFO, checkLeave, proofProblem, type LeaveProof } from "@/lib/leave";
import { DEMO_NOW, dateShort, dayShort, timeOf } from "@/lib/time";
import { useApp } from "@/lib/state";
import { Pill } from "@/components/ui/kit";

type Card = Extract<AgentCard, { kind: "day-off" }>;
const when = (iso: string) => { const d = new Date(iso); return `${dayShort(d)} ${dateShort(d)}, ${timeOf(d)}`; };
const kb = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function Row({ checked, disabled, onChange, label, children }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 py-2">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)] disabled:opacity-40" />
      <div className="min-w-0 flex-1 text-[0.86rem]">{children}</div>
    </li>
  );
}

/**
 * A sick day as one card: the leave slip, an email to each lecturer, study sessions moved and library bookings
 * cancelled. The student unticks what they do not want, attaches proof and approves once. One Undo puts it all back.
 * Nothing is sent to a real office or lecturer: the emails are saved as sent in this browser only.
 */
export function DayOffCard({ card, historical, cardState, onCardStateChange }: { card: Card; historical?: boolean; cardState?: CardResolutionState; onCardStateChange?: (state: CardResolutionState | null) => void }) {
  const { plan } = card;
  const { studySessions, applyDayOff, undoLastApply, lastApply } = useApp();
  const [keep, setKeep] = useState<Set<string>>(() => new Set(["leave", ...plan.mails.map((m) => m.id), ...plan.moves.map((f) => f.id), ...plan.bookings.filter((b) => b.canCancel).map((b) => `booking-${b.id}`)]));
  const [proof, setProof] = useState<LeaveProof | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ applyId: number; summary: string } | null>(() => (cardState?.status === "saved" ? { applyId: -1, summary: cardState.summary } : null));
  const [declined, setDeclined] = useState(cardState?.status === "rejected");
  const fileRef = useRef<HTMLInputElement>(null);

  const toggle = (id: string) => (on: boolean) => { setError(""); setKeep((prev) => { const next = new Set(prev); if (on) next.add(id); else next.delete(id); return next; }); };
  const sessionById = useMemo(() => new Map(studySessions.map((s) => [s.id, s])), [studySessions]);
  const leave = keep.has("leave") ? { ...plan.leave, proof } : null;
  const leaveProblem = leave ? checkLeave(leave, DEMO_NOW)[0]?.message : undefined;
  const count = keep.size;

  if (saved) {
    const canUndo = saved.applyId > 0 && lastApply?.id === saved.applyId;
    return (
      <section className="rounded-2xl border border-sep bg-surface p-4" aria-label="Sick day saved">
        <div className="flex flex-wrap items-center gap-3" role="status">
          <CheckCircle2 size={18} className="shrink-0 text-green" aria-hidden />
          <p className="min-w-0 flex-1 text-[0.9rem] font-medium">{saved.applyId < 0 ? `Previously approved: ${saved.summary}` : saved.summary}</p>
          {canUndo && <button type="button" onClick={() => { if (undoLastApply()) { setSaved(null); onCardStateChange?.(null); } }} className="press btn btn-sm btn-tint"><Undo2 size={14} aria-hidden /> Undo all</button>}
        </div>
        <p className="t-caption mt-2">Demo only: saved in this browser. Nothing went to a real office or lecturer.</p>
      </section>
    );
  }
  if (declined) {
    return <div className="rounded-2xl border border-sep bg-surface p-4"><p className="text-[0.9rem] font-medium" role="status">Not now. Nothing was saved or sent.</p></div>;
  }

  const pick = (file: File | undefined) => {
    setError("");
    if (!file) return;
    const problem = proofProblem(file);
    if (problem) { setProof(null); setError(problem); if (fileRef.current) fileRef.current.value = ""; return; }
    setProof({ name: file.name, size: file.size });
  };

  const approve = () => {
    if (historical) return;
    const result = applyDayOff({
      leave,
      mails: plan.mails.filter((m) => keep.has(m.id)),
      fixes: plan.moves.filter((f) => keep.has(f.id)),
      cancelBookingIds: plan.bookings.filter((b) => keep.has(`booking-${b.id}`)).map((b) => b.id),
    });
    if (!result.ok) { setError(result.error); return; }
    setSaved({ applyId: result.applyId, summary: result.summary });
    onCardStateChange?.({ status: "saved", summary: result.summary, at: new Date().toISOString() });
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-sep bg-surface shadow-[var(--shadow-sm)]" aria-label="Sick day plan, not approved">
      <header className="flex items-start gap-3 border-b border-sep p-3.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><BedDouble size={18} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[0.95rem] font-semibold tracking-[-0.01em]">Sick day, {plan.days}</h3>
          <p className="t-caption">One approval does everything you leave ticked. One Undo puts it all back.</p>
        </div>
        <Pill tone="orange">Not approved</Pill>
      </header>

      <div className="divide-y divide-sep px-3.5">
        <div className="py-2.5">
          <p className="t-caption font-semibold text-label">Leave slip</p>
          <ul>
            <Row checked={keep.has("leave")} onChange={toggle("leave")} label="File the leave slip">
              <p className="font-semibold">File a sick leave slip for {plan.days}</p>
              <p className="t-caption">Covers {plan.classCount} {plan.classCount === 1 ? "class" : "classes"}. Needs your {LEAVE_REASON_INFO.sick.proof.toLowerCase()}. The file stays on this device.</p>
              {keep.has("leave") && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="sr-only" id={`dayoff-proof-${plan.days}`} aria-label="Attach medical certificate" onChange={(e) => pick(e.target.files?.[0])} />
                  <button type="button" onClick={() => fileRef.current?.click()} className="press btn btn-sm btn-tint"><Paperclip size={14} aria-hidden /> {proof ? "Replace file" : "Attach MC"}</button>
                  {proof && <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-3 pr-1 text-[0.82rem]"><span className="truncate">{proof.name}, {kb(proof.size)}</span><button type="button" aria-label="Remove file" onClick={() => { setProof(null); if (fileRef.current) fileRef.current.value = ""; }} className="press grid h-7 w-7 place-items-center rounded-full"><X size={14} aria-hidden /></button></span>}
                </div>
              )}
            </Row>
          </ul>
        </div>

        {plan.mails.length > 0 && (
          <div className="py-2.5">
            <p className="t-caption font-semibold text-label">Emails to lecturers</p>
            <ul>
              {plan.mails.map((m) => (
                <Row key={m.id} checked={keep.has(m.id)} onChange={toggle(m.id)} label={`Email ${m.to.name}`}>
                  <p><span className="font-semibold">{m.to.name}</span> <span className="t-caption">{m.to.email}</span></p>
                  <details>
                    <summary className="t-caption min-h-8 cursor-pointer text-accent">{m.subject}</summary>
                    <p className="mt-1 whitespace-pre-line rounded-lg bg-surface-2 p-2.5 text-[0.82rem]">{m.body}</p>
                  </details>
                </Row>
              ))}
            </ul>
          </div>
        )}

        {plan.moves.length > 0 && (
          <div className="py-2.5">
            <p className="t-caption font-semibold text-label">Study sessions</p>
            <ul>
              {plan.moves.map((f) => {
                const s = "sessionId" in f ? sessionById.get(f.sessionId) : undefined;
                return (
                  <Row key={f.id} checked={keep.has(f.id)} onChange={toggle(f.id)} label={`Change ${s?.title ?? "study session"}`}>
                    <p className="font-semibold">{s?.title ?? "Study session"}</p>
                    <p className="t-caption">{s ? when(s.start) : ""}{f.type === "move_study_session" ? ` moves to ${when(f.start)}` : " is dropped"}</p>
                  </Row>
                );
              })}
            </ul>
          </div>
        )}

        {plan.bookings.length > 0 && (
          <div className="py-2.5">
            <p className="t-caption font-semibold text-label">Library bookings</p>
            <ul>
              {plan.bookings.map((b) => (
                <Row key={b.id} checked={keep.has(`booking-${b.id}`)} disabled={!b.canCancel} onChange={toggle(`booking-${b.id}`)} label={`Cancel ${b.label}`}>
                  <p className="font-semibold">Cancel {b.label}</p>
                  <p className="t-caption">{b.canCancel ? "The slot is freed for others." : b.note}</p>
                </Row>
              ))}
            </ul>
          </div>
        )}

        {plan.warnings.map((w) => <p key={w} className="my-2.5 flex items-start gap-2 rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />{w}</p>)}
      </div>

      <div className="border-t border-sep p-3">
        {error && <p className="mb-2 text-[0.8rem] text-red" role="alert">{error}</p>}
        {!error && leaveProblem && <p className="t-caption mb-2">{leaveProblem}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={approve} disabled={historical || count === 0 || Boolean(leaveProblem)} className="press btn btn-primary min-h-11 flex-1 justify-center disabled:cursor-not-allowed disabled:opacity-40"><Check size={16} aria-hidden /> Approve all ({count})</button>
          <button type="button" onClick={() => { setDeclined(true); onCardStateChange?.({ status: "rejected", summary: "Not now. Nothing was saved or sent.", at: new Date().toISOString() }); }} className="press btn btn-plain min-h-11 flex-1 justify-center">Not now</button>
        </div>
        <p className="t-caption mt-2">Demo only: approving saves in this browser. Nothing goes to a real office or lecturer.</p>
      </div>
    </section>
  );
}
