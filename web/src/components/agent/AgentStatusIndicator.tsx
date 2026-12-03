"use client";

import { useSyncExternalStore, type ReactNode } from "react";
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
  const color = tone === "danger" ? (theme === "dark" ? "#ff7b89" : "#c4152b") : undefined;
  return (
    <ThinkingOrb
      state={state}
      size={size}
      color={color}
      theme={inverted ? (theme === "dark" ? "light" : "dark") : "auto"}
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

  return (
    <BorderBeam
      active={active}
      size="md"
      colorVariant="ocean"
      staticColors
      saturation={0.68}
      strength={theme === "light" ? 0.9 : 0.65}
      borderRadius={14}
      theme={theme}
      className="w-full min-w-0"
    >
      <div
        data-agent-processing={phase}
        data-border-beam={active ? "on" : "off"}
        className="min-w-0 rounded-[14px] border border-sep bg-surface-2 px-3 py-1.5"
      >
        {children}
      </div>
    </BorderBeam>
  );
}
