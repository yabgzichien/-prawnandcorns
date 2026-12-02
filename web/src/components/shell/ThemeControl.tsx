"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

const KEY = "compass:theme:v1";
const CHANGE = "compass:theme-change";
type Theme = "system" | "light" | "dark";
function read(): Theme {
  try { const value = localStorage.getItem(KEY); return value === "light" || value === "dark" ? value : "system"; }
  catch { return "system"; }
}
function apply(value: Theme) {
  if (value === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = value;
}
function subscribe(fn: () => void) {
  window.addEventListener(CHANGE, fn);
  const storage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) fn(); };
  window.addEventListener("storage", storage);
  return () => { window.removeEventListener(CHANGE, fn); window.removeEventListener("storage", storage); };
}
const server = (): Theme => "system";

export function ThemeSync() {
  const theme = useSyncExternalStore(subscribe, read, server);
  useEffect(() => apply(theme), [theme]);
  return null;
}

function chooseTheme(value: Theme) {
  try { localStorage.setItem(KEY, value); } catch { /* Apply for this visit even if storage is unavailable. */ }
  apply(value);
  window.dispatchEvent(new Event(CHANGE));
}

export function ThemeChoices() {
  const theme = useSyncExternalStore(subscribe, read, server);
  return <div role="group" aria-label="Appearance" className="today-theme-choices">
    {([{ value: "system", label: "System", Icon: Monitor }, { value: "light", label: "Light", Icon: Sun }, { value: "dark", label: "Dark", Icon: Moon }] as const).map(({value,label,Icon}) =>
      <button key={value} type="button" aria-pressed={theme === value} onClick={() => chooseTheme(value)} className="press today-theme-choice"><Icon size={18} aria-hidden /><span>{label}</span></button>
    )}
  </div>;
}

export function ThemeControl() {
  const theme = useSyncExternalStore(subscribe, read, server);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;
  return <label className="theme-control relative inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-sep bg-surface px-3 text-sm text-label-2">
    <Icon size={17} aria-hidden />
    <select aria-label="Appearance" value={theme} className="min-w-0 bg-transparent text-sm font-medium text-label outline-none" onChange={(e) => {
      const value = e.target.value as Theme;
      chooseTheme(value);
    }}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select>
  </label>;
}
