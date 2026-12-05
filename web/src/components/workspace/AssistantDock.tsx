"use client";

import { useState } from "react";
import { ArrowUp, ChevronUp, Sparkles } from "lucide-react";
import { useApp } from "@/lib/state";

export function AssistantDock({ label, placeholder, inputLabel, sendLabel }: { label: string; placeholder: string; inputLabel: string; sendLabel: string }) {
  const { openAgent, agentOpen } = useApp();
  const [prompt, setPrompt] = useState("");
  if (agentOpen) return null;
  return <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3" style={{ bottom: "var(--mobile-nav-clearance, 0px)" }}>
    <form aria-label={label} className="glass-thick mx-auto flex w-full max-w-[680px] items-center gap-1 rounded-[26px] border border-sep p-2 shadow-lg" onSubmit={e => { e.preventDefault(); if (!prompt.trim()) return; openAgent(prompt.trim()); setPrompt(""); }}>
      <button type="button" onClick={() => openAgent()} className="press flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-accent" aria-label="Expand Compass conversation"><Sparkles size={18} /><ChevronUp size={14}/></button>
      <input aria-label={inputLabel} placeholder={placeholder} value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={500} className="min-h-11 min-w-0 flex-1 bg-transparent text-[0.95rem] outline-none" />
      <button type="submit" disabled={!prompt.trim()} className="press grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent text-accent-fg disabled:opacity-40" aria-label={sendLabel}><ArrowUp size={20} /></button>
    </form>
  </div>;
}
