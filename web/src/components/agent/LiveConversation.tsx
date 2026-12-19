"use client";

import { useEffect, useRef, useState } from "react";
import { VoiceRing } from "voice-ring";
import { useReducedMotion } from "motion/react";
import { Captions, CaptionsOff, Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, Settings2, X } from "lucide-react";
import { LiveClient, type LiveStatus } from "@/lib/live-client";
import { playCallTone } from "@/lib/call-tones";
import type { LiveTurn } from "@/lib/live-protocol";
import Image from "next/image";
import { avatarSource, sanitizeAddressName, livePreferences, sanitizeAgentProfile, saveAgentProfile, type AgentProfile } from "@/lib/agent-profile";
import { AgentProfileEditor } from "./AgentProfileEditor";
import { GuidedQuestionCard } from "./GuidedQuestionCard";
import type { GuidedAnswer, GuidedQuestionFlow } from "@/lib/guided-questions";

const clockLabel = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export function LiveConversation({ temporary, initialProfile, studentFirst, readyCardCount = 0, activeQuestion = null, minimized = false, onMinimizedChange, onClose, onCampusTool, onTurnComplete, onAnswerQuestion }: { temporary: boolean; initialProfile: AgentProfile; studentFirst: string; readyCardCount?: number; activeQuestion?: { id: string; flow: GuidedQuestionFlow } | null; minimized?: boolean; onMinimizedChange?: (minimized: boolean) => void; onClose: (turns: LiveTurn[]) => void; onCampusTool: (name: string, args?: Record<string, unknown>, signal?: AbortSignal) => object | Promise<object>; onTurnComplete?: () => void; onAnswerQuestion?: (answers: GuidedAnswer[]) => Promise<string | null> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const levelRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const captionScroll = useRef<HTMLDivElement>(null);
  const followCaption = useRef(true);
  const client = useRef<LiveClient | null>(null);
  const turns = useRef<LiveTurn[]>([]);
  const connectedAt = useRef<number | null>(null);
  const hangupTonePlayed = useRef(false);
  const pendingTools = useRef(0);
  const [status, setStatus] = useState<LiveStatus | "idle">("idle");
  const [toolBusy, setToolBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [deploymentDisabled, setDeploymentDisabled] = useState(false);
  const [notice, setNotice] = useState("");
  const [muted, setMuted] = useState(false);
  const [profile, setProfile] = useState(initialProfile);
  const [editing, setEditing] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [captions, setCaptions] = useState(initialProfile.captions);
  const [transcript, setTranscript] = useState({ user: "", assistant: "" });
  const [completed, setCompleted] = useState<LiveTurn[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const busy = status === "connecting" || status === "listening" || status === "speaking";
  const connected = status === "listening" || status === "speaking";

  useEffect(() => {
    const el = dialog.current;
    const abort = new AbortController();
    void fetch("/api/live-token", { cache: "no-store", signal: abort.signal })
      .then(r => r.json()).then(r => { if (!abort.signal.aborted) { setConfigured(r.configured === true); setDeploymentDisabled(r.reason === "deployment_disabled"); } })
      .catch(() => { if (!abort.signal.aborted) setConfigured(false); });
    return () => { abort.abort(); client.current?.dispose(); client.current = null; if (el?.open) el.close(); };
  }, []);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (minimized) {
      if (el.open) el.close();
      el.show();
    } else {
      if (el.open) el.close();
      el.showModal();
    }
  }, [minimized]);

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

  const updateProfile = (next: AgentProfile) => {
    setProfile(next);
    if (!saveAgentProfile(next)) setProfileNotice("Could not save preferences in this browser.");
    else setProfileNotice("");
  };
  const start = () => {
    if (!configured || busy) return;
    setNotice("");
    setMuted(false);
    setElapsed(0);
    connectedAt.current = null;
    hangupTonePlayed.current = false;
    followCaption.current = true;
    setTranscript({ user: "", assistant: "" });
    playCallTone("start");
    const call = new LiveClient({
      onStatus: (next, message) => {
        if (next === "listening" && connectedAt.current === null) connectedAt.current = performance.now();
        if (next === "ended" && !hangupTonePlayed.current) {
          hangupTonePlayed.current = true;
          playCallTone("end");
        }
        setStatus(next);
        if (message) setNotice(message);
      },
      onTranscript: (user, assistant) => setTranscript({ user, assistant }),
      onTool: async (name, args, signal) => {
        pendingTools.current += 1;
        setToolBusy(true);
        try {
          return await onCampusTool(name, args, signal);
        } finally {
          pendingTools.current = Math.max(0, pendingTools.current - 1);
          if (pendingTools.current === 0) setToolBusy(false);
        }
      },
      onTurn: turn => { turns.current.push(turn); setCompleted([...turns.current]); onTurnComplete?.(); },
      onLevel: level => {
        levelRef.current = level;
        visual.current?.style.setProperty("--live-level", level.toFixed(3));
      },
    }, livePreferences({ ...profile, addressName: sanitizeAddressName(studentFirst), agentName: profile.name }));
    client.current = call;
    void call.start();
  };
  const close = () => {
    const shouldPlayEndTone = busy && !hangupTonePlayed.current;
    if (shouldPlayEndTone) {
      hangupTonePlayed.current = true;
    }
    client.current?.dispose();
    client.current = null;
    if (shouldPlayEndTone) {
      playCallTone("end");
    }
    onClose(turns.current.slice());
  };
  const toggleMute = () => {
    const next = !muted;
    client.current?.mute(next);
    setMuted(next);
  };
  const submitQuestion = async (answers: GuidedAnswer[]) => {
    if (!onAnswerQuestion) return;
    pendingTools.current += 1;
    setToolBusy(true);
    try {
      const followUp = await onAnswerQuestion(answers);
      if (followUp) client.current?.sendText(followUp);
    } finally {
      pendingTools.current = Math.max(0, pendingTools.current - 1);
      if (pendingTools.current === 0) setToolBusy(false);
    }
  };

  const phase = muted && status === "listening" ? "muted" : status;
  const label = toolBusy && busy ? "Checking Compass tools..." : phase === "connecting" ? "Connecting..." : phase === "speaking" ? sanitizeAgentProfile(profile).name + " is speaking" : phase === "muted" ? "Microphone muted" : phase === "listening" ? "Listening..." : phase === "error" ? "Call unavailable" : phase === "ended" ? "Call ended" : "Ready to talk";
  // A new partial turn must not be paired with the previous turn's answer.
  const hasPartial = Boolean(transcript.user || transcript.assistant);
  const visibleTurn = hasPartial ? transcript : completed.at(-1);

  return <dialog ref={dialog} aria-label="Compass Live" data-minimized={minimized ? "true" : undefined} onCancel={event => { event.preventDefault(); event.stopPropagation(); if (busy && onMinimizedChange) onMinimizedChange(true); else close(); }} className={minimized ? "live-call-pill" : "live-call-dialog"}>
    {minimized ? (
      <div className="live-call-pillInner">
        <span className={`live-call-dot ${connected ? "is-live" : status === "connecting" ? "is-connecting" : ""}`} aria-hidden="true" />
        <Image className="live-call-pillAvatar" src={avatarSource(profile)} unoptimized={profile.avatar === "custom"} alt="" width={34} height={34} />
        <div className="live-call-pillMeta">
          <span className="live-call-pillTitle">{sanitizeAgentProfile(profile).name}</span>
          <span className="live-call-pillSub" role="status">{label}</span>
        </div>
        {busy && <button type="button" aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} onClick={toggleMute} className="press live-call-pillBtn">{muted ? <MicOff size={17} strokeWidth={1.75} aria-hidden="true"/> : <Mic size={17} strokeWidth={1.75} aria-hidden="true"/>}</button>}
        <button type="button" aria-label="Expand voice call" onClick={() => onMinimizedChange?.(false)} className="press live-call-pillBtn"><Maximize2 size={17} strokeWidth={1.75} aria-hidden="true"/></button>
        <button type="button" aria-label="End call" onClick={close} className="press live-call-pillBtn live-call-pillBtnEnd"><PhoneOff size={17} strokeWidth={1.75} aria-hidden="true"/></button>
      </div>
    ) : (
    <div className="live-call-shell">
      <header className="live-call-header">
        <div className="live-call-headerIdentity">
          <span className={`live-call-dot ${connected ? "is-live" : status === "connecting" ? "is-connecting" : ""}`} aria-hidden="true" />
          <div>
            <h2 className="live-call-headerTitle">Voice call</h2>
            <p className="live-call-timer">{connected ? clockLabel(elapsed) : status === "connecting" ? "Calling..." : ""}</p>
          </div>
        </div>
        <div className="live-call-headerActions">{!busy && <button type="button" aria-label="Customize agent" aria-expanded={editing} onClick={() => setEditing(v => !v)} className="press live-call-iconButton"><Settings2 size={20} strokeWidth={1.75} aria-hidden="true"/></button>}{busy && onMinimizedChange && <button type="button" aria-label="Minimize voice call" onClick={() => onMinimizedChange(true)} className="press live-call-iconButton"><Minimize2 size={20} strokeWidth={1.75} aria-hidden="true"/></button>}<button type="button" aria-label="Close live conversation" onClick={close} className="press live-call-iconButton"><X size={20} strokeWidth={1.75} aria-hidden="true"/></button></div>
      </header>

      {editing && !busy ? <div className="live-call-profilePanel"><h3>Make it yours</h3><AgentProfileEditor profile={profile} onChange={updateProfile} onUploadBusy={setUploadingAvatar}/>{profileNotice && <p role="alert">{profileNotice}</p>}<button type="button" className="btn btn-primary" disabled={uploadingAvatar} onClick={() => { setProfile(sanitizeAgentProfile(profile)); setEditing(false); }}>Done</button></div> : <div className="live-call-stage" data-captions={captions}>
        <div ref={visual} data-phase={phase} data-live-orb className="live-call-visual" aria-hidden="true">
          <VoiceRing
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
          />
          <Image className="live-call-avatar" src={avatarSource(profile)} unoptimized={profile.avatar === "custom"} alt="" width={144} height={144} priority />
        </div>
        <div className="live-call-status">
          <div key={phase} className="live-call-statusChange">
            <h3>{sanitizeAgentProfile(profile).name}</h3><p role="status">{label}</p>{phase === "idle" && <p className="live-call-greeting">Ready when you are, {studentFirst}.</p>}
          </div>
        </div>
        <div className="live-call-captionRegion">
          {captions && visibleTurn && (visibleTurn.user || visibleTurn.assistant) ? (
            <div ref={captionScroll} className="live-call-captionScroll" aria-label="Live transcript" tabIndex={0} onScroll={event => {
              const el = event.currentTarget;
              followCaption.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
            }}>
              {visibleTurn.user && <p className="live-call-captionUser"><span className="live-call-captionName">{studentFirst} (you)</span>{visibleTurn.user}</p>}
              {visibleTurn.assistant && <p className="live-call-captionAnswer"><span className="live-call-captionName">{sanitizeAgentProfile(profile).name}</span>{visibleTurn.assistant}</p>}
            </div>
          ) : !captions ? <p className="live-call-emptyCaption sr-only">Captions are hidden.</p> : null}
        </div>
      </div>}

      <footer className="live-call-footer">
        {configured === false && <p className="live-call-notice" role="alert">{deploymentDisabled ? "Voice calling is not enabled on this deployment. You can still use text chat." : "Voice is unavailable. Check your setup."}</p>}
        {notice && <p className="live-call-notice" role="alert">{notice}</p>}
        {activeQuestion && !editing && <GuidedQuestionCard key={activeQuestion.id} flow={activeQuestion.flow} disabled={toolBusy} onComplete={answers => void submitQuestion(answers)} />}
        {readyCardCount > 0 && !activeQuestion && <button type="button" onClick={close} className="press btn btn-primary w-full">{readyCardCount === 1 ? "Review card in chat" : `Review ${readyCardCount} cards in chat`}</button>}
        {busy ? <div className="live-call-controls">
          <button type="button" aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} onClick={toggleMute} className="press live-call-control"><span className="live-call-controlCircle">{muted ? <MicOff size={22} strokeWidth={1.75} aria-hidden="true"/> : <Mic size={22} strokeWidth={1.75} aria-hidden="true"/>}</span><span>{muted ? "Unmute" : "Mute"}</span></button>
          <button type="button" aria-label="Toggle captions" aria-pressed={captions} data-captions-state={captions ? "on" : "off"} onClick={() => { followCaption.current = true; setCaptions(!captions); updateProfile({ ...profile, captions: !captions }); }} className="press live-call-control"><span className="live-call-controlCircle">{captions ? <Captions size={22} strokeWidth={1.75} aria-hidden="true"/> : <CaptionsOff size={22} strokeWidth={1.75} aria-hidden="true"/>}</span><span>{captions ? "Captions on" : "Captions off"}</span></button>
          <button type="button" aria-label="End call" onClick={close} className="press live-call-control live-call-controlEnd"><span className="live-call-controlCircle"><PhoneOff size={23} strokeWidth={1.75} aria-hidden="true"/></span><span>End call</span></button>
        </div> : <button type="button" disabled={!configured || editing} onClick={start} className="press btn btn-primary live-call-startBtn w-full disabled:opacity-40"><Phone size={20} strokeWidth={1.75} aria-hidden="true"/>{status === "idle" ? "Start call" : "Start another call"}</button>}
        {busy && temporary && <p className="live-call-footnote">Temporary chat</p>}
      </footer>
    </div>
    )}
  </dialog>;
}
