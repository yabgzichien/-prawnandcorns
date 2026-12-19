"use client";

import { useEffect, useState } from "react";
import { Download, Share, Check } from "lucide-react";

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

export function PwaInstall() {
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(standalone.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const available = (e: Event) => { e.preventDefault(); setPrompt(e as InstallEvent); };
    const done = () => { setPrompt(null); setInstalled(true); setGuide(false); };
    update();
    standalone.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", available);
    window.addEventListener("appinstalled", done);
    return () => {
      standalone.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", available);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return <div className="pwa-install min-w-0">
    <button type="button" aria-expanded={guide} disabled={installed} className="press flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm font-medium text-label-2" onClick={async () => {
      if (!prompt) { setGuide(v => !v); return; }
      try { await prompt.prompt(); await prompt.userChoice; } catch { setGuide(true); } finally { setPrompt(null); }
    }}>
      {installed ? <Check size={17} aria-hidden /> : <Download size={17} aria-hidden />}
      <span>{installed ? "App installed" : "Install Compass"}</span>
    </button>
    {guide && <div className="rounded-xl bg-surface-2 p-3 text-xs leading-relaxed text-label-2">
      <p className="font-semibold text-label">Add to your Home Screen</p>
      <p className="mt-1 flex items-start gap-1.5"><Share size={14} className="mt-0.5 shrink-0" aria-hidden /><span>iPhone or iPad: open in Safari, tap Share, then Add to Home Screen.</span></p>
      <p className="mt-2">Android or desktop: use Install app in your browser menu, if available.</p>
    </div>}
  </div>;
}

export function PwaRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* Web app remains usable without offline fallback. */ });
  }, []);
  return null;
}
