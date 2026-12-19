"use client";

import type { ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { BorderBeam } from "border-beam";
import { ThinkingOrb } from "thinking-orbs";
import type { AgentActivityPhase, AgentOrbState } from "@/lib/agent-status";

export function AgentOrb({
  state,
  inverted = false,
  tone = "default",
  size = 20,
}: {
  state: AgentOrbState;
  inverted?: boolean;
  tone?: "default" | "danger";
  size?: 20 | 32 | 64;
}) {
  const reduced = useReducedMotion();
  const color = tone === "danger" ? "#c4152b" : "#426b98";
  return (
    <ThinkingOrb
      state={state}
      size={size}
      speed={0.8}
      paused={Boolean(reduced)}
      color={color}
      theme={inverted ? "dark" : "light"}
      aria-hidden="true"
      className="shrink-0"
    />
  );
}

export function ActiveProcessingRegion({
  active,
  phase,
  children,
}: {
  active: boolean;
  phase: AgentActivityPhase;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();

  return (
    <BorderBeam
      active={active && !reduced}
      size="md"
      colorVariant="ocean"
      staticColors
      saturation={0.4}
      strength={0.38}
      borderRadius={14}
      theme="light"
      className="w-full min-w-0"
    >
      <div
        data-agent-processing={phase}
        data-border-beam={active && !reduced ? "on" : "off"}
        className={`min-w-0 rounded-[14px] px-2 py-0.5 ${active && !reduced ? "border border-sep/50 bg-surface-2/40" : "border border-transparent"}`}
      >
        {children}
      </div>
    </BorderBeam>
  );
}
