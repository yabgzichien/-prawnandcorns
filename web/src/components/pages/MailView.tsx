"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, ExternalLink, LifeBuoy, Mail, RefreshCw, Search, Shield } from "lucide-react";
import { detectDormIssue, draftTicket } from "@/lib/aska";
import { DEPARTMENTS, type Department } from "@/lib/data/life";
import { composeEmail, extractNeed, mailtoHref, routeDepartment, type Tone } from "@/lib/email";
import { useApp } from "@/lib/state";
import { PageHeader, Segmented } from "@/components/ui/kit";
import { SEND_NOTE, SendEmailButton, useSentMail } from "@/components/mail/SendEmail";

const EXAMPLES = [
  {label:"Moodle access", prompt:"I can't log in to Moodle"},
  {label:"Class clash", prompt:"I have a clash between two classes"},
  {label:"Hostel repair", prompt:"my hostel air-con is not working"},
  {label:"Fee receipt", prompt:"a receipt for my tuition payment"},
];

export function MailView() {
  const params = useSearchParams();
  const { showToast, openAskaTicket } = useApp();
  const { sent } = useSentMail();
  const initialDept = DEPARTMENTS.find((d) => d.id === params.get("dept"));
  const [need, setNeed] = useState(params.get("need") ?? "");
  const [deptId, setDeptId] = useState<string | null>(initialDept?.id ?? null);
  const [tone, setTone] = useState<Tone>("formal");
  const [override, setOverride] = useState<{ subject?: string; body?: string } | null>(null); // set once the student edits by hand
  const [dirQ, setDirQ] = useState("");
  const [copied, setCopied] = useState(false);
  const [review, setReview] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const needInput = useRef<HTMLTextAreaElement>(null);
  const canReview = Boolean(deptId || routeDepartment(need).length) && Boolean(extractNeed(need).trim());
  const openReview = () => {
    setReview(true);
    requestAnimationFrame(() => { reviewHeading.current?.focus(); reviewHeading.current?.scrollIntoView({block:"start"}); });
  };
  const closeReview = () => {
    setReview(false);
    requestAnimationFrame(() => { needInput.current?.focus({preventScroll:true}); window.scrollTo({top:0,behavior:"instant"}); });
  };

  const routed = useMemo(() => routeDepartment(need), [need]);
  const dept: Department | undefined = DEPARTMENTS.find((d) => d.id === (deptId ?? routed[0]?.dept.id));
  const clean = extractNeed(need);

  // the draft is derived from the inputs; hand edits sit on top until the inputs change or "Regenerate" is pressed
  const auto = dept && clean.trim() ? composeEmail(dept, clean, tone) : null;
  const edited = override !== null;
  const subject = override?.subject ?? auto?.subject ?? "";
  const body = override?.body ?? auto?.body ?? "";
  const setEdited = (v: boolean) => { if (!v) setOverride(null); };
  const draft = dept ? { to: dept, subject, body, tone } : null;
  const dir = DEPARTMENTS.filter((d) => (d.name + d.handles + d.email).toLowerCase().includes(dirQ.toLowerCase()));

  return (
    <div className="mail-page" data-review={review}>
      <div className="mail-page-heading">
        <PageHeader title="Mail assistant" sub="Draft an email to a campus office." />
      </div>
      <div className="mail-workflow" aria-label="Email drafting steps">
        <span className={review ? "" : "is-current"}>1. Describe</span><span aria-hidden="true" className="mail-step-line"/><span className={review ? "is-current" : ""}>2. Review</span>
      </div>
      <div className="mail-layout mail-adaptive-layout">
        <div className="mail-compose min-w-0 space-y-3">
          <section className="card mail-section min-w-0">
            <label htmlFor="need" className="shared-card-title mb-3 block">What do you need?</label>
            <textarea ref={needInput} id="need" value={need} onChange={(e) => { setNeed(e.target.value); setEdited(false); }} rows={3} placeholder="Describe your request..." className="mail-field w-full resize-y" />
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Common requests">
              {EXAMPLES.map(({label,prompt}) => <button type="button" key={label} onClick={() => { setNeed(prompt); setDeptId(null); setEdited(false); }} className="press mail-example">{label}</button>)}
            </div>
          </section>

          {detectDormIssue(need) && (
            <section className="card mail-section min-w-0 border-l-4 border-l-accent" aria-label="Hostel repairs go through AskA">
              <h2 className="shared-card-title mb-2 flex items-center gap-2"><LifeBuoy size={18} className="shrink-0 text-accent" /> Hostel repairs go through AskA</h2>
              <p className="t-sub mb-3">Report a room fault with a help desk ticket. For a room change, continue with an email draft.</p>
              <button type="button" onClick={() => { const d = draftTicket(need); if (d) openAskaTicket(d); }} className="press btn btn-primary"><LifeBuoy size={16} /> Prepare AskA ticket</button>
            </section>
          )}

          <section className="card mail-section min-w-0">
            <h2 className="shared-card-title mb-3">Recipient</h2>
            {dept ? <div className="mail-recipient">
              <Mail size={21} className="shrink-0 text-accent" aria-hidden />
              <div className="min-w-0 flex-1"><p className="text-xs text-label-2">{deptId ? "Selected office" : "Suggested office"}</p><p className="font-semibold [overflow-wrap:anywhere]">{dept.name}</p><p className="t-caption [overflow-wrap:anywhere]">{dept.email}</p></div>
            </div> : <p className="text-sm text-label-2">Describe your request or select an office.</p>}
            <button type="button" aria-expanded={directoryOpen} aria-controls="mail-offices" onClick={() => setDirectoryOpen(v => !v)} className="press mail-directory-trigger"><span>{dept ? "Change office" : "Choose an office"}</span><ChevronDown size={16} className={directoryOpen ? "rotate-180" : ""} aria-hidden /></button>
            {directoryOpen && <div id="mail-offices">
              <label className="mail-field flex items-center gap-2"><Search size={16} className="shrink-0 text-label-2" aria-hidden /><input value={dirQ} onChange={(e) => setDirQ(e.target.value)} placeholder="Search offices" aria-label="Search offices" className="min-w-0 flex-1 bg-transparent outline-none" /></label>
              <ul className="mt-2 max-h-[260px] divide-y divide-sep overflow-y-auto">
                {dir.map(d => <li key={d.id}><button type="button" onClick={() => { setDeptId(d.id); setEdited(false); setDirectoryOpen(false); setDirQ(""); }} aria-pressed={dept?.id === d.id} className="press-row flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-2 text-left">
                  <span className="min-w-0 flex-1"><span className="block text-sm font-semibold [overflow-wrap:anywhere]">{d.name}</span><span className="t-caption block [overflow-wrap:anywhere]">{d.handles}</span></span>{dept?.id === d.id && <Check size={17} className="shrink-0 text-accent" />}
                </button></li>)}
              </ul>
              {dir.length === 0 && <p className="t-caption py-3">No matching offices.</p>}
            </div>}
          </section>
          <button type="button" disabled={!canReview} onClick={openReview} className="mail-review-button press btn btn-primary w-full"><span>Review draft</span><ArrowRight size={17} aria-hidden /></button>
          <p className="mail-safety flex items-start gap-2 text-xs text-label-2"><Shield size={15} className="shrink-0 text-green" aria-hidden /> Fictional demo details. Review and verify the recipient before sending in your mail app.</p>
        </div>

        <section className="card mail-section mail-draft min-w-0" aria-label="Email draft">
          <button type="button" onClick={closeReview} className="mail-back press btn btn-plain mb-2"><ArrowLeft size={17} /> Edit request</button>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 ref={reviewHeading} tabIndex={-1} className="shared-card-title">Review draft</h2>
            {draft && need.trim() && <Segmented label="Tone" value={tone} onChange={(t) => { setTone(t); setEdited(false); }} options={[{ value: "formal", label: "Formal" }, { value: "brief", label: "Brief" }]} />}
          </div>
          {!draft || !need.trim() ? (
            <div className="mail-empty"><Mail size={25} className="text-label-2" aria-hidden /><p className="font-medium">Your draft appears here</p><p className="t-caption">Describe a request and select an office.</p></div>
          ) : (
            <>
              <div className="mail-draft-to"><span className="text-xs text-label-2">To</span><div className="min-w-0"><p className="font-semibold">{draft.to.name}</p><p className="t-caption [overflow-wrap:anywhere]">{draft.to.email}</p></div></div>
              <label className="mail-field-label" htmlFor="subj">Subject</label>
              <input id="subj" value={subject} onChange={(e) => setOverride((o) => ({ subject: e.target.value, body: o?.body ?? body }))} className="mail-field w-full font-semibold" />
              <label className="mail-field-label" htmlFor="body">Message</label>
              <textarea id="body" value={body} onChange={(e) => setOverride((o) => ({ subject: o?.subject ?? subject, body: e.target.value }))} rows={12} className="mail-field w-full resize-y text-[0.93rem] leading-relaxed" />
              <div className="mt-3 flex flex-wrap gap-2">
                <SendEmailButton mail={{ to: draft.to, subject, body }} />
                <a href={mailtoHref(draft)} className="press btn btn-plain mail-open"><ExternalLink size={16} /> Open in mail app</a>
                <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(`To: ${draft.to.email}
Subject: ${subject}

${body}`); setCopied(true); setTimeout(() => setCopied(false), 1500); showToast("Draft copied"); } catch { showToast("Couldn't copy. Select the text instead."); } }} className="press btn btn-plain">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}</button>
                {edited && <button type="button" onClick={() => setEdited(false)} className="press btn btn-plain"><RefreshCw size={16} /> Regenerate</button>}
              </div>
              <p className="mail-safety mt-3 flex items-start gap-2 text-xs text-label-2"><Shield size={15} className="shrink-0 text-green" aria-hidden /> {SEND_NOTE} Verify the demo recipient and student details.</p>
            </>
          )}
        </section>
      </div>
      {sent.length > 0 && (
        <section className="card mail-section mt-3 min-w-0" aria-label="Sent emails">
          <h2 className="shared-card-title mb-2">Sent in the demo</h2>
          <ul className="divide-y divide-sep">
            {sent.slice(0, 5).map((m) => (
              <li key={m.id} className="py-2">
                <p className="flex items-baseline justify-between gap-2 text-[0.88rem]"><span className="min-w-0 truncate font-semibold">{m.to.name}</span><span className="t-caption shrink-0">{new Date(m.sentAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></p>
                <p className="t-caption truncate">{m.subject}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
