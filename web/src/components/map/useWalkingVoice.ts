import { useCallback, useEffect, useRef, useState } from "react";
import type { WalkRoute, walkingProgress } from "@/lib/navigation/route";

type Progress = ReturnType<typeof walkingProgress>;

/** Opt-in English speech, using a locally installed voice only. No background queue. */
export function useWalkingVoice(route: WalkRoute | null, progress: Progress, arrived: boolean, active: boolean) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  const lastRoute = useRef<WalkRoute | null>(null);
  const spoken = useRef(new Set<string>());
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis?.cancel();
    }
  }, []);

  const announce = useCallback((text: string) => {
    if (!voice.current || document.hidden || !window.speechSynthesis) return;
    stop();
    const next = new SpeechSynthesisUtterance(text);
    next.voice = voice.current;
    next.lang = voice.current.lang;
    next.rate = 0.95;
    utterance.current = next;
    next.onend = next.onerror = () => { if (utterance.current === next) utterance.current = null; };
    window.speechSynthesis.speak(next);
  }, [stop]);

  function toggle() {
    if (enabled) { stop(); setEnabled(false); return; }
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") { setMessage("Voice guidance is not supported by this browser."); return; }
    const local = window.speechSynthesis.getVoices().find(item => item.localService && /^en(?:-|_)/i.test(item.lang));
    if (!local) { setMessage("No local English voice available. Walking instructions are still on screen."); return; }
    voice.current = local;
    lastRoute.current = route;
    spoken.current.clear();
    setMessage("");
    setEnabled(true);
    // Safari needs a user gesture to unlock speech.
    announce("Voice guidance on.");
  }

  useEffect(() => {
    if (!enabled || !active || !route || route.roadPreview) { stop(); return; }
    if (lastRoute.current !== route) { stop(); lastRoute.current = route; spoken.current.clear(); }
    if (document.hidden) return;
    if (!arrived && !progress) { stop(); return; }
    const key = arrived ? "arrival" : `${progress!.maneuverIndex}:${progress!.instruction}`;
    if (spoken.current.has(key)) return;
    // Avoid announcements for distant turns and every GPS tick.
    if (!arrived && progress!.nextDistance > 35) return;
    spoken.current.add(key);
    announce(arrived ? "You have reached the mapped outdoor stop." : `${progress!.instruction}${progress!.nextDistance > 5 ? ` in ${progress!.nextDistance} metres` : " now"}.`);
  }, [enabled, active, route, progress, arrived, announce, stop]);

  useEffect(() => {
    const pause = () => { if (document.hidden) stop(); };
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("pagehide", stop);
    return () => { document.removeEventListener("visibilitychange", pause); window.removeEventListener("pagehide", stop); stop(); };
  }, [stop]);

  return { enabled, message, toggle };
}
