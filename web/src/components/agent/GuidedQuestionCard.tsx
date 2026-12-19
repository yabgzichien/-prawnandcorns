"use client";

import { useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Check, X } from "lucide-react";
import {
  canAnswer, collectGuidedAnswers, formatGuidedDate, nextGuidedQuestion, previousGuidedQuestion,
  setGuidedAnswer, startGuidedFlow, type GuidedAnswer, type GuidedQuestionFlow,
} from "@/lib/guided-questions";

type Props = {
  flow: GuidedQuestionFlow;
  onComplete: (answers: GuidedAnswer[]) => void;
  onCancel?: () => void;
  disabled?: boolean;
};

/** Key by conversation and flow id in the parent. Place directly above the composer, not inside a modal. */
export function GuidedQuestionCard({ flow, onComplete, onCancel, disabled = false }: Props) {
  const [state, setState] = useState(startGuidedFlow);
  const [direction, setDirection] = useState(1);
  const [collapsed, setCollapsed] = useState(false);
  const reduceMotion = useReducedMotion();
  const headingId = useId();
  const radioName = useId();
  const submitted = useRef(false);
  const question = flow.questions[state.index];
  if (!question) return null;
  const value = state.answers[question.id] ?? "";
  const options = question.options ?? [];
  const selectedOption = options.includes(value);
  const inputType = question.inputType === "date" || question.validation === "extension-date" ? "date"
    : question.inputType === "time" ? "time"
    : question.inputType === "number" ? "number" : "text";
  const picker = inputType === "date" || inputType === "time";
  const progress = state.reviewing ? flow.questions.length : state.index + 1;
  const advance = (skip = false) => {
    setDirection(1);
    setState((old) => nextGuidedQuestion(flow, old, skip));
  };
  const back = () => {
    setDirection(-1);
    setState(previousGuidedQuestion);
  };
  const variants = {
    enter: (d: number) => ({ x: reduceMotion ? 0 : d * 26, opacity: reduceMotion ? 1 : 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: reduceMotion ? 0 : d * -26, opacity: reduceMotion ? 1 : 0 }),
  };
  if (collapsed) return (
    <button type="button" onClick={() => setCollapsed(false)} disabled={disabled}
      className="press mb-2 flex min-h-11 w-full items-center justify-between rounded-xl border border-sep bg-surface px-3 text-sm text-label">
      Resume questions <span className="text-label-2">{progress} of {flow.questions.length}</span>
    </button>
  );
  return (
    <section aria-label="Guided questions" className="mb-2 overflow-hidden rounded-2xl border border-sep bg-surface text-label">
      <div className="flex items-center justify-between px-3 pt-2">
        <p className="text-xs font-medium text-label-2" role="status" aria-live="polite">
          {state.reviewing ? "Review answers" : `Question ${progress} of ${flow.questions.length}`}
        </p>
        {onCancel && <button type="button" className="press ml-auto min-h-11 px-2 text-sm font-medium text-accent" onClick={onCancel}>Cancel questions</button>}
        <button type="button" onClick={() => setCollapsed(true)} aria-label="Hide questions" className="press grid h-11 w-11 place-items-center rounded-full text-label-2 hover:bg-surface-2"><X size={17} /></button>
      </div>
      <div aria-hidden="true" className="mx-3 flex gap-1">
        {flow.questions.map((item, i) => <span key={item.id} className={`h-1 flex-1 rounded-full ${i < progress ? "bg-accent" : "bg-surface-2"}`} />)}
      </div>
      <div className="max-h-[min(42dvh,22rem)] overflow-x-hidden overflow-y-auto px-3 py-3">
        <AnimatePresence initial={false} mode="wait" custom={direction}>
          <motion.div key={state.reviewing ? "review" : question.id} custom={direction} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}>
            {state.reviewing ? (
              <dl className="grid gap-3 text-sm" aria-label="Review your answers">
                {flow.questions.map((item, i) => <div key={item.id} className="min-w-0">
                  <dt className="text-xs text-label-2">{item.prompt}</dt>
                  <dd className="flex items-start justify-between gap-2"><span className="min-w-0 break-words">{(item.inputType === "date" || item.validation === "extension-date" ? formatGuidedDate(state.answers[item.id] ?? "") : state.answers[item.id]?.trim()) || "Not provided"}</span><button type="button" disabled={disabled} className="press min-h-11 shrink-0 rounded-lg px-2 text-accent" aria-label={`Edit answer ${i + 1}`} onClick={() => { setDirection(-1); setState((old) => ({ ...old, index: i, reviewing: false })); }}>Edit</button></dd>
                </div>)}
              </dl>
            ) : (
              <div className="grid gap-2">
                <h3 id={headingId} className="text-sm font-semibold leading-relaxed">{question.prompt}</h3>
                {options.length > 0 && <fieldset aria-labelledby={headingId} className="grid min-w-0 gap-1.5">
                  {options.map((option) => <label key={option} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${value === option ? "border-accent bg-accent-soft" : "border-sep hover:bg-surface-2"}`}>
                    <input type="radio" name={radioName} value={option} checked={value === option} disabled={disabled} onChange={() => setState((old) => setGuidedAnswer(old, question, option))} className="size-4 shrink-0 accent-[var(--accent)]" />
                    <span className="min-w-0 break-words">{option}</span>
                  </label>)}
                </fieldset>}
                {question.allowCustom !== false && <input type={inputType}
                  aria-label={inputType === "date" ? "Choose a date" : inputType === "time" ? "Choose a time" : options.length ? "Other answer" : question.prompt}
                  min={inputType === "number" ? question.min : undefined} max={inputType === "number" ? question.max : undefined} step={question.validation === "party-size" ? 1 : inputType === "number" ? "any" : undefined}
                  aria-invalid={question.validation === "party-size" && !!value && !canAnswer(question, value)}
                  onClick={event => { if (picker) { try { event.currentTarget.showPicker?.(); } catch { /* native input remains usable */ } } }} value={selectedOption ? "" : value} maxLength={question.maxLength ?? 500} disabled={disabled} placeholder={question.placeholder ?? (options.length ? "Other answer" : "Type your answer")} onChange={(event) => setState((old) => setGuidedAnswer(old, question, event.target.value))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (canAnswer(question, value)) advance(); } }} className="min-h-11 w-full min-w-0 rounded-xl border border-sep bg-surface px-3 text-base focus:border-accent focus:outline-none" />}
                {question.validation === "party-size" && value && !canAnswer(question, value) && (
                  <p role="status" className="mt-1 text-sm text-red">Enter a whole number from {question.min} to {question.max}.</p>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="flex items-center justify-between gap-1 border-t border-sep px-3 py-2">
        <button type="button" disabled={disabled || (state.index === 0 && !state.reviewing)} onClick={back} className="press flex min-h-11 items-center gap-1 rounded-lg px-1 text-sm text-label-2 disabled:opacity-40"><ChevronLeft size={16} /> Back</button>
        <div className="flex min-w-0 items-center gap-2">
          {!state.reviewing && question.required === false && <button type="button" disabled={disabled} onClick={() => advance(true)} className="press min-h-11 rounded-lg px-2 text-sm text-label-2">Skip</button>}
          {state.reviewing ? <button type="button" disabled={disabled || !collectGuidedAnswers(flow, state)} className="press btn btn-primary min-h-11" onClick={() => { const answers = collectGuidedAnswers(flow, state); if (answers && !submitted.current) { submitted.current = true; onComplete(answers); } }}>Continue <Check size={16} /></button> : <button type="button" disabled={disabled || !canAnswer(question, value)} onClick={() => advance()} className="press btn btn-primary min-h-11 disabled:opacity-40">{state.index === flow.questions.length - 1 ? "Review" : "Next"} <ChevronRight size={16} /></button>}
        </div>
      </div>
    </section>
  );
}
