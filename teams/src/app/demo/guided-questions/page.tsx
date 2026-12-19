"use client";

import { useState } from "react";
import { ArrowUp, Plus, RotateCcw, Mic } from "lucide-react";
import { GuidedQuestionCard } from "@/components/agent/GuidedQuestionCard";
import type { GuidedAnswer, GuidedQuestionFlow } from "@/lib/guided-questions";

const examples: Record<string, { request: string; intro: string; flow: GuidedQuestionFlow }> = {
  email: {
    request: "Help me ask for an assignment extension.",
    intro: "Sure. I need a few details to make your request clear.",
    flow: { id: "email", questions: [
      { id: "course", prompt: "Which assignment do you need an extension for?", options: ["SWE204 Assignment 1", "SWE306 Assignment 1"], placeholder: "Other assignment" },
      { id: "reason", prompt: "Why do you need an extension?", options: ["Overlapping deadlines", "Personal circumstances", "Health reasons"], required: false },
      { id: "date", prompt: "When would you like the new deadline to be?", options: ["Tomorrow", "In 3 days", "In 1 week"], inputType: "date", placeholder: "Choose a date" },
    ] },
  },
  aska: {
    request: "My air-conditioner is not working.",
    intro: "I can help you prepare an AskA maintenance ticket. Let's clarify the details first.",
    flow: { id: "aska", questions: [
      { id: "location", prompt: "Which block and room are you staying in?", placeholder: "Example: D3-512" },
      { id: "symptom", prompt: "What is happening with the air-conditioner?", options: ["Not cooling", "Water leaking", "Will not turn on"] },
      { id: "onset", prompt: "When did the problem start?", options: ["Today", "Yesterday", "More than a week ago"], required: false },
    ] },
  },
};

export default function Page() {
  const [scenario, setScenario] = useState("email");
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<GuidedAnswer[] | null>(null);
  const example = examples[scenario];
  const restart = () => { setAnswers(null); setAttempt(n => n + 1); };
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col bg-surface px-3 text-label sm:px-5">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-sep py-4">
        <div><h1 className="font-semibold">Compass</h1><p className="text-xs text-label-2">Guided questions preview</p></div>
        <div className="flex gap-1 rounded-full bg-surface-2 p-1">
          {[["email", "Email"], ["aska", "AskA"]].map(([id, label]) => <button type="button" key={id} aria-pressed={scenario === id} onClick={() => { setScenario(id); restart(); }} className={`min-h-10 rounded-full px-3 text-sm ${scenario === id ? "bg-surface font-semibold" : "text-label-2"}`}>{label}</button>)}
          <button type="button" onClick={restart} aria-label="Restart preview" className="grid size-10 place-items-center rounded-full text-label-2"><RotateCcw size={16}/></button>
        </div>
      </header>
      <div className="flex flex-1 flex-col gap-5 py-6">
        <p className="self-end rounded-2xl bg-surface-2 px-4 py-3 text-sm">{example.request}</p>
        <p className="max-w-prose text-sm leading-relaxed">{example.intro}</p>
        {answers && <div role="status" className="rounded-2xl border border-sep p-4 text-sm"><h2 className="font-semibold">Details collected</h2><dl className="mt-3 grid gap-3">{answers.map(a => <div key={a.questionId}><dt className="text-xs text-label-2">{a.prompt}</dt><dd>{a.answer || "Not provided"}</dd></div>)}</dl><p className="mt-4 text-label-2">Preview only. Nothing was submitted or sent.</p><button type="button" onClick={restart} className="btn btn-plain mt-2">Try again</button></div>}
      </div>
      <footer className="sticky bottom-0 bg-surface pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        {!answers && <GuidedQuestionCard key={scenario + attempt} flow={example.flow} onComplete={setAnswers} />}
        <div aria-label="Illustrative chat composer" className="rounded-[24px] border border-sep p-3">
          <p className="text-sm text-label-2">Ask Compass anything</p>
          <div className="mt-2 flex items-center gap-2 text-label-2"><Plus size={20}/><span className="flex-1"/><Mic size={20}/><span className="grid size-9 place-items-center rounded-full bg-accent text-white"><ArrowUp size={18}/></span></div>
        </div>
        <p className="mt-2 text-center text-xs text-label-2">Local interaction demo. No AI request or real university connection.</p>
      </footer>
    </div>
  );
}
