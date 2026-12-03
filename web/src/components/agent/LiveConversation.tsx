"use client";

import { useEffect, useRef, useState } from "react";
import { VoiceRing } from "voice-ring";
import { useReducedMotion } from "motion/react";
import { AudioLines, Captions, Mic, MicOff, PhoneOff, X } from "lucide-react";
import { LiveClient, type LiveStatus } from "@/lib/live-client";
import type { LiveTurn } from "@/lib/live-protocol";
import { AgentOrb } from "./AgentStatusIndicator";

const clockLabel = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export function LiveConversation({ temporary, onClose }: { temporary: boolean; onClose: (turns: LiveTurn[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const levelRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const captionScroll = useRef<HTMLDivElement>(null);
  const followCaption = useRef(true);
  const client = useRef<LiveClient | null>(null);
  const turns = useRef<LiveTurn[]>([]);
  const connectedAt = useRef<number | null>(null);
  const [status, setStatus] = useState<LiveStatus | "idle">("idle");
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [notice, setNotice] = useState("");
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [transcript, setTranscript] = useState({ user: "", assistant: "" });
  const [completed, setCompleted] = useState<LiveTurn[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const busy = status === "connecting" || status === "listening" || status === "speaking";
  const connected = status === "listening" || status === "speaking";

  useEffect(() => {
    const el = dialog.current;
    if (!el?.open) el?.showModal();
    const abort = new AbortController();
    void fetch("/api/live-token", { cache: "no-store", signal: abort.signal })
      .then(r => r.json()).then(r => { if (!abort.signal.aborted) setConfigured(r.configured === true); })
      .catch(() => { if (!abort.signal.aborted) setConfigured(false); });
    return () => { abort.abort(); client.current?.dispose(); client.current = null; if (el?.open) el.close(); };
  }, []);

  useEffect(() => {
    if (!connected) return;
    const interval = setInterval(() => {
      if (connectedAt.current !== null) setElapsed(Math.floor((performance.now() - connectedAt.current) / 1000));
    }, 250);
    return () => clearInterval(interval);
  }, [connected]);

  useEffect(() => {
    const el = captionScroll.current;
    if (el && followCaption.current) el.scrollTop = el.scrollHeight;
  }, [transcript, completed, captions]);

  const start = () => {
    if (!configured || busy) return;
    setNotice("");
    setMuted(false);
    setElapsed(0);
    connectedAt.current = null;
    followCaption.current = true;
    setTranscript({ user: "", assistant: "" });
    const call = new LiveClient({
      onStatus: (next, message) => {
        if (next === "listening" && connectedAt.current === null) connectedAt.current = performance.now();
        setStatus(next);
        if (message) setNotice(message);
      },
      onTranscript: (user, assistant) => setTranscript({ user, assistant }),
      onTurn: turn => { turns.current.push(turn); setCompleted([...turns.current]); },
      onLevel: level => {
        levelRef.current = level;
        visual.current?.style.setProperty("--live-level", level.toFixed(3));
      },
    });
    client.current = call;
    void call.start();
  };
  const close = () => {
    client.current?.dispose();
    client.current = null;
    onClose(turns.current.slice());
  };
  const toggleMute = () => {
    const next = !muted;
    client.current?.mute(next);
    setMuted(next);
  };

  const phase = muted && status === "listening" ? "muted" : status;
  const label = phase === "connecting" ? "Connecting..." : phase === "speaking" ? "Compass is speaking" : phase === "muted" ? "Microphone muted" : phase === "listening" ? "Listening..." : phase === "error" ? "Call unavailable" : phase === "ended" ? "Call ended" : "Ready to talk";
  // A new partial turn must not be paired with the previous turn's answer.
  const hasPartial = Boolean(transcript.user || transcript.assistant);
  const visibleTurn = hasPartial ? transcript : completed.at(-1);

  return <dialog ref={dialog} aria-label="Compass Live" onCancel={event => { event.preventDefault(); event.stopPropagation(); close(); }} className="live-call-dialog">
    <div className="live-call-shell">
      <header className="live-call-header">
        <div>
          <h2 className="live-call-headerTitle">Compass Live</h2>
          <p className="live-call-timer">{connected ? clockLabel(elapsed) : ""}</p>
        </div>
        <button type="button" aria-label="Close live conversation" onClick={close} className="press live-call-iconButton"><X size={20}/></button>
      </header>

      <div className="live-call-stage">
        <div ref={visual} data-phase={phase} data-live-orb className="live-call-visual" aria-hidden="true">
          {phase === "connecting" ? <AgentOrb state="connecting" size={64} /> : <VoiceRing
            size={280}
            type="ring"
            state={phase === "speaking" ? "speaking" : phase === "listening" ? "listening" : "idle"}
            level={() => phase === "listening" || phase === "speaking" ? levelRef.current : 0}
            // Omit direction entirely: even direction=0 enables padded, viewport-aware lean.
            hoverBend={false}
            accent="blue"
            saturation={0.65}
            idle={0.04}
            speed={0.85}
            sensitivity={1}
            paused={phase === "muted" || phase === "ended" || phase === "error" || Boolean(reduceMotion)}
            className="live-call-voiceRing"
          />}
          {phase === "muted" && <MicOff className="live-call-orbIcon" size={30}/>}
          {phase === "idle" && <AudioLines className="live-call-orbIcon" size={34} strokeWidth={1.5}/>}
        </div>
        <div className="live-call-status">
          <div key={phase} className="live-call-statusChange">
            <h3 role="status">{label}</h3>
          </div>
        </div>
        <div className="live-call-captionRegion">
          {captions && visibleTurn && (visibleTurn.user || visibleTurn.assistant) ? (
            <div ref={captionScroll} className="live-call-captionScroll" aria-label="Live transcript" tabIndex={0} onScroll={event => {
              const el = event.currentTarget;
              followCaption.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
            }}>
              {visibleTurn.user && <p className="live-call-captionUser"><span className="live-call-captionName">You</span>{visibleTurn.user}</p>}
              {visibleTurn.assistant && <p className="live-call-captionAnswer"><span className="live-call-captionName">Compass</span>{visibleTurn.assistant}</p>}
            </div>
          ) : !captions ? <p className="live-call-emptyCaption sr-only">Captions are hidden.</p> : null}
        </div>
      </div>

      <footer className="live-call-footer">
        {configured === false && <p className="live-call-notice" role="alert">Voice is unavailable. Check your setup.</p>}
        {notice && <p className="live-call-notice" role="alert">{notice}</p>}
        {busy ? <div className="live-call-controls">
          <button type="button" aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} onClick={toggleMute} className="press live-call-control"><span className="live-call-controlCircle">{muted ? <MicOff size={22}/> : <Mic size={22}/>}</span><span>{muted ? "Unmute" : "Mute"}</span></button>
          <button type="button" aria-label="Toggle captions" aria-pressed={captions} onClick={() => { followCaption.current = true; setCaptions(v => !v); }} className="press live-call-control"><span className="live-call-controlCircle"><Captions size={22}/></span><span>Captions</span></button>
          <button type="button" aria-label="End call" onClick={close} className="press live-call-control live-call-controlEnd"><span className="live-call-controlCircle"><PhoneOff size={23}/></span><span>End call</span></button>
        </div> : <button type="button" disabled={!configured} onClick={start} className="press btn btn-primary w-full disabled:opacity-40"><AudioLines size={20}/>{status === "idle" ? "Start call" : "Start another call"}</button>}
        {!busy && <details className="live-call-privacy">
          <summary>Voice &amp; privacy</summary>
          <p>Audio is sent to Google Gemini. Compass does not save raw audio. {temporary ? "Temporary chat is not saved locally." : "Completed transcripts return to chat."} Calls last up to five minutes. Use fictional details only, and use text chat for campus information and actions.</p>
        </details>}
        {status === "idle" && <p className="live-call-footnote">Audio is sent to an AI service. Use fictional details only.</p>}
        {busy && temporary && <p className="live-call-footnote">Temporary chat</p>}
      </footer>
    </div>
  </dialog>;
}
