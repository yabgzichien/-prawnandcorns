"use client";

import { useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Copy, ExternalLink, LifeBuoy, Mail, RefreshCw, Search } from "lucide-react";
import { detectDormIssue, draftTicket } from "@/lib/aska";
import { DEPARTMENTS } from "@/lib/data/life";
import { composeEmail, extractNeed, mailtoHref, routeDepartment, type Tone } from "@/lib/email";
import { emailQuestions, addGuidedAnswers, reviewMessage } from "@/lib/communication";
import { CommunicationReview } from "@/components/communication/CommunicationReview";
import { useApp } from "@/lib/state";
import { PageHeader, Segmented } from "@/components/ui/kit";
import { MailTaskWorkspace } from "@/components/mail/MailTaskWorkspace";
import { SendEmailButton, useSentMail } from "@/components/mail/SendEmail";
import { motion, useReducedMotion } from "motion/react";

const EXAMPLES = [
  { label: "Moodle access", prompt: "I can't log in to Moodle" },
  { label: "Class clash", prompt: "I have a clash between two classes" },
  { label: "Hostel repair", prompt: "my hostel air-con is not working" },
  { label: "Fee receipt", prompt: "a receipt for my tuition payment" },
];
type Stage = "describe" | "questions" | "review";

export function MailView() {
  const params = useSearchParams();
  const taskId = params.get("task");
  return taskId ? <MailTaskWorkspace key={taskId} id={taskId} /> : <ManualMailView key={params.toString()} />;
}

function ManualMailView() {
  const params = useSearchParams();
  const { showToast, openAskaTicket } = useApp();
  const { sent } = useSentMail();
  const initialDept = DEPARTMENTS.find(d => d.id === params.get("dept"));
  const [need, setNeed] = useState(params.get("need") ?? "");
  const [deptId, setDeptId] = useState<string | null>(initialDept?.id ?? null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [tone, setTone] = useState<Tone>("formal");
  const [override, setOverride] = useState<{ subject?: string; body?: string } | null>(null);
  const [dirQ, setDirQ] = useState("");
  const [copied, setCopied] = useState(false);
  const [stage, setStage] = useState<Stage>("describe");
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [guidedDone, setGuidedDone] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const needInput = useRef<HTMLTextAreaElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();

  const clean = extractNeed(need);
  const repair = Boolean(detectDormIssue(clean));
  const routed = routeDepartment(need);
  const dept = repair ? undefined : DEPARTMENTS.find(d => d.id === (deptId ?? routed[0]?.dept.id));
  const questions = repair ? [] : emailQuestions(clean);
  const invalid = (id: string) => !answers[id]?.trim() || (id === "request" && /^(not sure|unknown|i don.t know)$/i.test(answers[id].trim()));
  const missing = questions.some(q => !q.optional && invalid(q.id));
  const uncertainRecipient = !deptId && routed.length > 1 && routed[0].score === routed[1].score;
  const canContinue = Boolean(clean.trim() && dept && !uncertainRecipient);
  const canReview = canContinue && !missing;
  const clarifiedNeed = addGuidedAnswers(clean, questions, answers);
  const auto = dept && clean.trim() ? composeEmail(dept, clarifiedNeed, tone) : null;
  const subject = override?.subject ?? auto?.subject ?? "";
  const body = override?.body ?? auto?.body ?? "";
  const draft = dept ? { to: dept, subject, body, tone } : null;
  const problems = reviewMessage(subject, body);
  const ready = canReview && !problems.length;
  const dir = DEPARTMENTS.filter(d => (d.name + d.handles + d.email).toLowerCase().includes(dirQ.toLowerCase()));
  const question = questions[index];

  function go(next: Stage) {
    setStage(next);
    requestAnimationFrame(() => {
      if (next === "describe") needInput.current?.focus({ preventScroll: true });
      else if (next === "questions") questionInput.current?.focus({ preventScroll: true });
      else heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  function changeNeed(value: string, example = false) {
    setNeed(value); setAnswers({}); setGuidedDone(false); setOverride(null); setIndex(0);
    if (example) setDeptId(null);
  }
  function proceed() {
    if (!canContinue) return;
    if (questions.length && (!guidedDone || missing)) {
      setIndex(0); setDirection(1); go("questions");
    } else go("review");
  }
  function advance(skip = false) {
    if (!question || (!skip && invalid(question.id)) || (skip && !question.optional)) return;
    if (skip) { setAnswers(a => ({ ...a, [question.id]: "" })); setOverride(null); }
    if (index + 1 < questions.length) {
      setDirection(1); setIndex(index + 1);
      requestAnimationFrame(() => questionInput.current?.focus({ preventScroll: true }));
    } else {
      setGuidedDone(true); go("review");
    }
  }
  const backQuestion = () => {
    if (index === 0) go("describe");
    else { setDirection(-1); setIndex(index - 1); requestAnimationFrame(() => questionInput.current?.focus({ preventScroll: true })); }
  };

  return (
    <div className="mail-page mx-auto w-full max-w-[760px]" data-stage={stage}>
      <div className="mail-page-heading mb-2">
        <PageHeader title="Mail assistant" />
      </div>

      {stage === "describe" && <div className="mail-compose min-w-0">
        <section className="card mail-section !p-4 sm:!p-6" aria-label="Describe your request">
          <label htmlFor="need" className="block text-lg font-semibold tracking-tight mb-3">What do you need?</label>
          <textarea ref={needInput} id="need" value={need} onChange={e => changeNeed(e.target.value)} rows={3} maxLength={1200} placeholder="Tell us what you need help with..." className="mail-field w-full resize-y" />
          {!need.trim() && <div className="mt-2 flex flex-wrap gap-2" aria-label="Common requests">
            {EXAMPLES.map(({ label, prompt }) => <button type="button" key={label} onClick={() => changeNeed(prompt, true)} className="press mail-example">{label}</button>)}
          </div>}

          {repair ? <div className="mt-4 border-t border-sep pt-4" role="region" aria-label="Hostel repairs go through AskA">
            <div className="flex items-start gap-3">
              <LifeBuoy size={21} className="mt-0.5 shrink-0 text-accent" aria-hidden />
              <div className="min-w-0"><h2 className="font-semibold">Report a hostel repair</h2><p className="t-caption mt-0.5">Use AskA instead of email.</p></div>
            </div>
            <button type="button" onClick={() => { const d = draftTicket(clean); if (d) openAskaTicket(d); }} className="press btn btn-primary mt-4 w-full min-h-11 sm:w-auto">Prepare AskA ticket <ArrowRight size={16} /></button>
          </div> : <>
            {need.trim() && <div className="mt-4 border-t border-sep pt-2">
              <button type="button" aria-expanded={directoryOpen} aria-label={dept ? "Change office" : "Choose an office"} aria-controls={directoryOpen ? "mail-offices" : undefined} onClick={() => setDirectoryOpen(v => !v)} className="press flex min-h-14 w-full items-center gap-3 text-left">
                <Mail size={18} className="shrink-0 text-accent" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-label-2">{dept ? deptId ? "Selected office" : "Suggested office" : "Recipient"}</span>
                  <span className="block font-semibold break-words">{dept?.name ?? "Choose an office"}</span>
                </span>
                <ChevronDown size={16} className={directoryOpen ? "rotate-180 shrink-0" : "shrink-0"} aria-hidden />
              </button>
              {uncertainRecipient && <p className="t-caption" role="status">Choose the right office before continuing.</p>}
              {directoryOpen && <div id="mail-offices" className="mt-2">
                <label className="mail-field flex items-center gap-2"><Search size={16} className="shrink-0 text-label-2" aria-hidden /><input value={dirQ} onChange={e => setDirQ(e.target.value)} placeholder="Search offices" aria-label="Search offices" className="min-w-0 flex-1 bg-transparent outline-none" /></label>
                <ul className="mt-2 max-h-60 divide-y divide-sep overflow-y-auto">
                  {dir.map(d => <li key={d.id}><button type="button" onClick={() => { setDeptId(d.id); setOverride(null); setDirectoryOpen(false); setDirQ(""); }} aria-pressed={dept?.id === d.id} className="press-row flex min-h-12 w-full items-center gap-2 rounded-lg py-2 text-left">
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold break-words">{d.name}</span><span className="t-caption block break-words">{d.handles}</span></span>{dept?.id === d.id && <Check size={17} className="shrink-0 text-accent" />}
                  </button></li>)}
                </ul>
                {!dir.length && <p className="t-caption py-3">No matching offices.</p>}
              </div>}
            </div>}
            <div className="mt-4 flex justify-end">
              <button type="button" disabled={!canContinue} onClick={proceed} className="press btn btn-primary min-h-11 w-full sm:w-auto disabled:opacity-40">{questions.length && (!guidedDone || missing) ? "Continue" : "Review draft"} <ArrowRight size={17} aria-hidden /></button>
            </div>
          </>}
        </section>
        <p className="t-caption mt-3 px-1">Demo only. Use fictional details.</p>
      </div>}

      {stage === "questions" && question && <section className="card mail-section !p-4 sm:!p-6" aria-label="Guided questions">
        <div className="mb-4 flex items-center justify-between gap-2 text-xs text-label-2"><span>Question {index + 1} of {questions.length}</span>{question.optional && <span>Optional</span>}</div>
        <motion.div key={question.id} initial={reduced ? false : { x: 12 * direction, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.16 }} className="min-w-0">
          <label htmlFor="mail-question" className="block text-lg font-semibold mb-3">{question.label}</label>
          <input ref={questionInput} id="mail-question" value={answers[question.id] ?? ""} maxLength={300} placeholder={question.example} onChange={e => { setAnswers(a => ({ ...a, [question.id]: e.target.value })); setOverride(null); }} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); advance(); } }} className="mail-field w-full" />
        </motion.div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <button type="button" onClick={backQuestion} className="press btn btn-plain min-h-11"><ArrowLeft size={16} /> Back</button>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {question.optional && <button type="button" onClick={() => advance(true)} className="press btn btn-plain min-h-11">Skip</button>}
            <button type="button" disabled={invalid(question.id)} onClick={() => advance()} className="press btn btn-primary min-h-11 disabled:opacity-40">{index + 1 === questions.length ? "Review draft" : "Next"} <ArrowRight size={16} /></button>
          </div>
        </div>
      </section>}

      {stage === "review" && draft && <section className="card mail-section mail-draft min-w-0 !p-4 sm:!p-6" aria-label="Email draft">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 ref={heading} tabIndex={-1} className="text-lg font-semibold outline-none">Review draft</h2>
          <button type="button" onClick={() => go("describe")} className="press btn btn-plain min-h-11"><ArrowLeft size={16} /> Edit request</button>
        </div>
        <div className="mail-draft-to"><span className="text-xs text-label-2 pt-1">To</span><div className="min-w-0"><p className="font-semibold">{draft.to.name}</p><p className="t-caption [overflow-wrap:anywhere]">{draft.to.email}</p></div></div>
        <label className="mail-field-label" htmlFor="subj">Subject</label>
        <input id="subj" value={subject} onChange={e => setOverride(o => ({ subject: e.target.value, body: o?.body ?? body }))} className="mail-field w-full font-medium" />
        <label className="mail-field-label" htmlFor="body">Message</label>
        <textarea id="body" value={body} onChange={e => setOverride(o => ({ subject: o?.subject ?? subject, body: e.target.value }))} rows={Math.min(14, Math.max(8, body.split("\n").length + 1))} className="mail-field w-full resize-y text-[0.95rem] leading-relaxed" />
        <div className="mt-3">
          <CommunicationReview input={{ kind: "email", recipient: draft.to.name, subject, body, context: clarifiedNeed }} onApply={setOverride} />
        </div>
        {!ready && <p className="mt-3 text-sm text-label-2" role="status">{problems[0] ?? "Complete the request details before sending."}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-2 justify-between">
          <SendEmailButton mail={{ to: draft.to, subject, body }} blocked={!ready} />
          <details className="min-w-0">
            <summary className="press flex cursor-pointer min-h-11 items-center gap-1 text-sm font-medium text-label-2 list-none">More options <ChevronDown size={15} /></summary>
            <div className="mt-2 space-y-2">
              <Segmented label="Tone" value={tone} onChange={t => { setTone(t); setOverride(null); }} options={[{ value: "formal", label: "Formal" }, { value: "brief", label: "Brief" }]} />
              <div className="flex flex-wrap gap-2">
                {ready && <a href={mailtoHref(draft)} className="press btn btn-plain"><ExternalLink size={16} /> Open in mail app</a>}
                <button type="button" disabled={!ready} onClick={async () => { try { await navigator.clipboard.writeText(`To: ${draft.to.email}\nSubject: ${subject}\n\n${body}`); setCopied(true); setTimeout(() => setCopied(false), 1500); showToast("Draft copied"); } catch { showToast("Couldn't copy. Select the text instead."); } }} className="press btn btn-plain">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}</button>
                {override !== null && <button type="button" onClick={() => setOverride(null)} className="press btn btn-plain"><RefreshCw size={16} /> Regenerate</button>}
              </div>
            </div>
          </details>
        </div>
        <p className="t-caption mt-3">Demo only. Send saves locally; no email is delivered. Verify the recipient before using your mail app.</p>
      </section>}

      {sent.length > 0 && stage === "describe" && <details className="mt-5 border-t border-sep px-1 pt-2">
        <summary className="press cursor-pointer py-2 text-sm font-medium text-label-2">Sent in the demo ({sent.length})</summary>
        <ul className="divide-y divide-sep">{sent.slice(0, 5).map(m => <li key={m.id} className="py-2"><p className="font-medium text-sm break-words">{m.subject}</p><p className="t-caption">{m.to.name}</p></li>)}</ul>
      </details>}
    </div>
  );
}
