"use client";
import { demoFetch } from "@/lib/demo-fetch";
import { modelJSON } from "@/lib/security/external";


import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { GuidedQuestionCard } from "@/components/agent/GuidedQuestionCard";
import { reviewFailureMessage } from "@/lib/communication-review-access";
import { localCommunicationReview, type CommunicationReview as Review, type ReviewInput } from "@/lib/communication-review";

/** Keyed to the actual draft so stale suggestions cannot be applied to changed content. */
export function CommunicationReview({ input, onApply }: {
  input: Omit<ReviewInput, "answers">;
  onApply: (suggestion: { subject: string; body: string }) => void;
}) {
  const key = JSON.stringify(input);
  const [open, setOpen] = useState(false);
  return <section aria-label="Communication review" className="min-w-0 border-t border-sep">
    <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="press flex min-h-11 w-full items-center gap-2 text-left text-sm font-medium">
      <ShieldCheck size={17} aria-hidden className="shrink-0 text-accent" />
      <span className="flex-1">Check wording</span>
      <ChevronDown size={15} aria-hidden className={open ? "rotate-180 shrink-0" : "shrink-0"} />
    </button>
    {open && <ReviewPanel key={key} input={input} onApply={onApply} />}
  </section>;
}

/** Carries the already vetted message from reviewFailureMessage out of the request block. */
class ReviewFailure extends Error {}

function ReviewPanel({ input, onApply }: {
  input: Omit<ReviewInput, "answers">;
  onApply: (suggestion: { subject: string; body: string }) => void;
}) {
  const [result, setResult] = useState<Review | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [answers, setAnswers] = useState<ReviewInput["answers"]>([]);
  const [round, setRound] = useState(0);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const local = () => {
    pending.current?.abort();
    setBusy(false);
    setError("");
    setResult(localCommunicationReview({ ...input, answers: [] }));
  };
  const review = async (confirmed = answers) => {
    if (!consent || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await demoFetch("/api/communication-review", {
        method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
        body: modelJSON({ ...input, answers: confirmed, consent: true }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new ReviewFailure(reviewFailureMessage(body));
      }
      const data: Review = await response.json();
      if (!controller.signal.aborted) { setResult(data); setRound(n => n + 1); }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure instanceof ReviewFailure ? failure.message : reviewFailureMessage(null));
        setResult(localCommunicationReview({ ...input, answers: confirmed }));
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  };

  return (
    <div className="min-w-0 space-y-3 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={local} className="press btn btn-sm btn-plain min-h-11">Check wording locally</button>
        <button type="button" disabled={!consent || busy || !input.subject.trim() || !input.body.trim()} onClick={() => void review()} className="press btn btn-sm btn-tint min-h-11 disabled:opacity-40">
          {busy ? <RefreshCw size={15} className="animate-spin motion-reduce:animate-none" /> : <Sparkles size={15} />}
          {busy ? "Reviewing..." : "Review with AI"}
        </button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-2 text-xs text-label-2">
        <input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
        <span>Only fictional details. I agree to send this draft and my answers to the AI provider.</span>
      </label>
      {error && <p role="status" className="text-sm text-label-2">{error}</p>}
      {result && <div className="space-y-3" aria-live="polite">
        <div>
          <p className="text-xs font-semibold text-label-2">{result.source === "ai" ? "AI review" : "Local wording check"}</p>
          {result.issues.length ? <ul className="mt-1 space-y-1.5 text-sm">{result.issues.map((issue, i) => <li key={i} className="break-words">{issue.message}</li>)}</ul> : <p className="mt-1 text-sm">No obvious issues found. Verify the facts and recipient yourself.</p>}
        </div>
        {result.questions.length > 0 && <GuidedQuestionCard key={round} flow={{ id: "communication-" + round, questions: result.questions }} disabled={!consent || busy} onComplete={items => {
          const next = [...answers, ...items.flatMap(item => item.answer ? [{ question: item.prompt, answer: item.answer }] : [])].slice(-6);
          setAnswers(next);
          void review(next);
        }} />}
        {result.suggestion && <div className="space-y-2 rounded-xl bg-surface-2 p-3">
          <p className="text-sm font-semibold">Suggested wording</p>
          <p className="break-words text-sm font-medium">{result.suggestion.subject}</p>
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{result.suggestion.body}</p>
          <p className="t-caption">Compare with your original. AI can change meaning or miss details.</p>
          <button type="button" onClick={() => { if (result.suggestion) onApply(result.suggestion); }} className="press btn btn-sm btn-primary min-h-11"><Check size={15} /> Use suggested wording</button>
        </div>}
      </div>}
    </div>
  );
}
