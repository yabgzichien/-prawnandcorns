"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { BorderBeam } from "border-beam";
import { ThinkingOrb } from "thinking-orbs";
import type { AgentActivityPhase, AgentOrbState } from "@/lib/agent-status";

function subscribeCompassTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", callback);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", callback);
  };
}

function readCompassTheme(): "light" | "dark" {
  const explicit = document.documentElement.getAttribute("data-theme");
  if (explicit === "dark" || explicit === "light") return explicit;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

const readServerTheme = (): "light" | "dark" => "light";

function useResolvedCompassTheme(): "light" | "dark" {
  return useSyncExternalStore(subscribeCompassTheme, readCompassTheme, readServerTheme);
}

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
  const theme = useResolvedCompassTheme();
  const reduced = useReducedMotion();
  const color = tone === "danger" ? (theme === "dark" ? "#ff7b89" : "#c4152b") : (theme === "dark" ? "#a7c3e3" : "#426b98");
  return (
    <ThinkingOrb
      state={state}
      size={size}
      speed={0.8}
      paused={Boolean(reduced)}
      color={color}
      theme={inverted ? (theme === "dark" ? "light" : "dark") : theme}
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
  const theme = useResolvedCompassTheme();
  const reduced = useReducedMotion();

  return (
    <BorderBeam
      active={active && !reduced}
      size="md"
      colorVariant="ocean"
      staticColors
      saturation={0.4}
      strength={theme === "light" ? 0.38 : 0.28}
      borderRadius={14}
      theme={theme}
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
