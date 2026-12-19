"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, AlertTriangle, Check, Copy, X } from "lucide-react";
import { DORM_KINDS, DORM_KIND_LABEL, type AskaDraft, type DormIssueKind } from "@/lib/aska";
import { resolveTicketLocation, reviewTicketMessage, needsSymptom, needsOnset } from "@/lib/communication";
import { CommunicationReview } from "@/components/communication/CommunicationReview";
import { useApp } from "@/lib/state";
import { Sheet } from "@/components/ui/Sheet";

const BLOCKS = ["D1", "D2", "D3", "D4", "D5", "LY1", "LY2", "LY3", "LY4", "LY5", "LY6", "LY7", "LY8", "LY9"];
const lab = "text-sm font-medium";
const input = "min-h-11 w-full min-w-0 rounded-xl bg-surface px-3 text-[0.95rem] outline-none ring-1 ring-sep focus:ring-2 focus:ring-accent";

export function AskaTicketSheet({ draft, onClose }: { draft: AskaDraft | null; onClose: () => void }) {
  return <Sheet open={draft !== null} onClose={onClose} label="Submit an AskA ticket" modalOnDesktop>
    {draft && <TicketForm key={draft.title + draft.description} draft={draft} onClose={onClose} />}
  </Sheet>;
}

function TicketForm({ draft, onClose }: { draft: AskaDraft; onClose: () => void }) {
  const { submitAskaTicket } = useApp();
  const [kind, setKind] = useState<DormIssueKind>(draft.kind);
  const [block, setBlock] = useState(draft.block);
  const [room, setRoom] = useState(draft.room);
  const [urgent, setUrgent] = useState(draft.urgent);
  const [title, setTitle] = useState(draft.title);
  const [description, setDescription] = useState<string | null>(null);
  const [symptom, setSymptom] = useState("");
  const [since, setSince] = useState("");
  const [availability, setAvailability] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const titleInput = useRef<HTMLInputElement>(null);
  const blockInput = useRef<HTMLSelectElement>(null);
  const path = `Operation and Maintenance Office > Hostel maintenance > ${DORM_KIND_LABEL[kind]}`;
  const assembled = [resolveTicketLocation(draft.description, block, room), symptom.trim() && `Observed issue: ${symptom.trim()}`, since.trim() && `Started: ${since.trim()}`, availability.trim() && `Availability: ${availability.trim()}`].filter(Boolean).join("\n");
  const finalDescription = description ?? assembled;

  // Keep a manually edited report when navigating back. Changed details invalidate that draft.
  const changeDetails = (change: () => void) => { change(); setDescription(null); setError(""); };
  const go = (next: boolean) => {
    setReviewing(next); setError("");
    requestAnimationFrame(() => {
      content.current?.scrollTo({ top: 0, behavior: "instant" });
      (next ? titleInput.current : blockInput.current)?.focus({ preventScroll: true });
    });
  };
  const validate = () => {
    if (!block || !room.trim()) return "Add your block and room number.";
    if (!/^(?:\d{2,4}[A-Za-z]?)$/.test(room.trim())) return "Enter a valid room number.";
    return "";
  };
  const issue = () => validate() || reviewTicketMessage(title, finalDescription, block, room)[0] || (finalDescription.length > 900 ? "Keep the ticket under 900 characters." : "");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewing) {
      const problem = validate();
      if (problem) { setError(problem); return; }
      go(true); return;
    }
    const problem = issue();
    if (problem) { setError(problem); return; }
    const r = submitAskaTicket({ kind, path, urgent, block, room, title, description: finalDescription });
    if (r.ok) onClose(); else setError(r.error);
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <header className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-4 lg:pt-5">
        <div className="min-w-0 flex-1"><p className="t-caption">AskA, {reviewing ? "2 of 2" : "1 of 2"}</p><h2 className="t-title !text-[1.5rem]">{reviewing ? "Review ticket" : "Report a repair"}</h2></div>
        <button type="button" onClick={onClose} aria-label="Close" className="press grid h-11 w-11 shrink-0 place-items-center rounded-full text-label-2 hover:bg-surface-3"><X size={18} /></button>
      </header>
      <div ref={content} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pb-4">
        {!reviewing ? <>
          <div className="grid gap-2">
            <label htmlFor="aska-kind" className={lab}>Type of problem</label>
            <select id="aska-kind" value={kind} onChange={e => changeDetails(() => setKind(e.target.value as DormIssueKind))} className={input}>{DORM_KINDS.map(k => <option key={k} value={k}>{DORM_KIND_LABEL[k]}</option>)}</select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid min-w-0 gap-1"><label htmlFor="aska-block" className={lab}>Block</label><select ref={blockInput} id="aska-block" value={block} onChange={e => changeDetails(() => setBlock(e.target.value))} className={input}><option value="">Choose</option>{BLOCKS.map(b => <option key={b} value={b}>{b}</option>)}</select></div>
            <div className="grid min-w-0 gap-1"><label htmlFor="aska-room" className={lab}>Room number</label><input id="aska-room" value={room} onChange={e => changeDetails(() => setRoom(e.target.value))} maxLength={6} placeholder="512" className={input} /></div>
          </div>
          {needsSymptom(draft.description) && <div className="grid gap-1"><label htmlFor="aska-symptom" className={lab}>What exactly happens? <span className="font-normal text-label-2">(optional)</span></label><input id="aska-symptom" className={input} value={symptom} onChange={e => changeDetails(() => setSymptom(e.target.value))} maxLength={200} placeholder={kind === "aircon" ? "Not cooling, cannot turn on..." : "Describe what you observed"} /></div>}
          {needsOnset(draft.description) && <div className="grid gap-1"><label htmlFor="aska-since" className={lab}>When did it start? <span className="font-normal text-label-2">(optional)</span></label><input id="aska-since" className={input} value={since} onChange={e => changeDetails(() => setSince(e.target.value))} maxLength={100} placeholder="Approximate date or time" /></div>}
          <details>
            <summary className="press cursor-pointer min-h-11 flex items-center text-sm font-medium text-label-2">Add availability (optional)</summary>
            <label htmlFor="aska-availability" className="sr-only">When are you available? (optional)</label><input id="aska-availability" className={input} value={availability} onChange={e => changeDetails(() => setAvailability(e.target.value))} maxLength={150} placeholder="Only times you can confirm" />
          </details>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={urgent} onChange={e => changeDetails(() => setUrgent(e.target.checked))} className="size-5 shrink-0 accent-[var(--accent)]" /> Urgent or unsafe</label>
          {urgent && <p className="flex items-start gap-2 text-sm text-orange"><AlertTriangle size={16} className="shrink-0 mt-0.5" /> If anyone is at risk, contact the hostel office now.</p>}
        </> : <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sep pb-3">
            <div className="min-w-0"><p className="font-medium">{block}-{room.toUpperCase()}, {DORM_KIND_LABEL[kind]}</p><p className="t-caption">Operation and Maintenance Office{urgent ? ", urgent" : ""}</p></div>
            <button type="button" onClick={() => go(false)} className="press btn btn-plain min-h-11"><ArrowLeft size={15} /> Edit details</button>
          </div>
          <div className="grid gap-1"><label htmlFor="aska-title" className={lab}>Title</label><input ref={titleInput} id="aska-title" value={title} onChange={e => setTitle(e.target.value)} maxLength={100} className={input} /></div>
          <div className="grid gap-1"><label htmlFor="aska-description" className={lab}>Description</label><textarea id="aska-description" value={finalDescription} onChange={e => setDescription(e.target.value)} maxLength={900} rows={Math.min(12, Math.max(7, finalDescription.split("\n").length + 5))} className={`${input} resize-y py-2.5 leading-relaxed`} /></div>
          <CommunicationReview input={{ kind: "aska", recipient: path, subject: title, body: finalDescription, context: `Confirmed location: ${block}-${room}. Category: ${DORM_KIND_LABEL[kind]}. Urgency: ${urgent ? "urgent" : "normal"}.` }} onApply={suggestion => { setTitle(suggestion.subject); setDescription(suggestion.body); setError(""); }} />
          <p className="t-caption">Nothing is sent to the real help desk. This ticket is saved locally.</p>
        </>}
        {error && <p className="text-sm text-red" role="alert">{error}</p>}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t border-sep p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row">
        <button type="submit" className="press btn btn-primary min-h-11 flex-1 justify-center">{reviewing ? <><Check size={16} /> Submit ticket</> : <>Review ticket <ArrowRight size={16} /></>}</button>
        {reviewing && <button type="button" onClick={async () => { const problem = issue(); if (problem) { setError(problem); return; } try { await navigator.clipboard.writeText(`${path}\n${title}\n\n${finalDescription}`); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setError("Could not copy. Select the text instead."); } }} className="press btn btn-plain min-h-11 justify-center">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy text"}</button>}
      </div>
    </form>
  );
}
