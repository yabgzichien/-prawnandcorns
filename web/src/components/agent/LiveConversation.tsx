"use client";

import { createPortal } from "react-dom";
import { useEffectEvent, useEffect, useRef, useState } from "react";
import { VoiceRing } from "voice-ring";
import { useReducedMotion } from "motion/react";
import { CircleCheck, Captions, CaptionsOff, Maximize2, Mic, MicOff, Minimize2, Phone, PhoneOff, Settings2, X } from "lucide-react";
import { LiveTour, useLiveTour } from "./LiveTour";
import { LiveClient, type LiveStatus } from "@/lib/live-client";
import { playCallTone } from "@/lib/call-tones";
import type { RoomOption } from "@/lib/library/search";
import { SLOTS } from "@/lib/library/policy";
import { dateShort, dayShort } from "@/lib/time";
import type { LiveTurn } from "@/lib/live-protocol";
import Image from "next/image";
import { avatarSource, sanitizeAddressName, livePreferences, sanitizeAgentProfile, saveAgentProfile, type AgentProfile } from "@/lib/agent-profile";
import { AgentProfileEditor } from "./AgentProfileEditor";
import { GuidedQuestionCard } from "./GuidedQuestionCard";
import type { GuidedAnswer, GuidedQuestionFlow } from "@/lib/guided-questions";

const clockLabel = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

// Keep room codes, times and numbered classes on one line without changing the saved transcript.
function captionText(text: string) {
  return text.split(/(\b(?:[A-D]\d-[A-Z0-9]{2,5}|\d{1,2}(?::\d{2})?\s[AP]M|(?:Lab|Quiz|Block)\s[A-Z]?\d{1,3})\b)/gi).map((part, i) =>
    i % 2 ? <span className="whitespace-nowrap" key={i}>{part}</span> : part);
}

function BookingReceipt({ booking }: { booking: RoomOption }) {
  const date = new Date(booking.date + "T12:00:00+08:00");
  const slot = SLOTS[booking.slot];
  return (
    <div className="live-booking" role="status" aria-atomic="true">
      <CircleCheck size={24} strokeWidth={1.75} aria-hidden="true" />
      <div>
        <strong>Room {booking.roomId} booked</strong>
        <p><time dateTime={booking.date}>{dayShort(date)}, {dateShort(date)}</time> <span>{slot.start} to {slot.end}</span></p>
        <small>Demo booking saved in this browser only</small>
      </div>
    </div>
  );
}

export function LiveConversation({ callTranscript, callBar, callAudio, temporary, initialProfile, studentFirst, activeQuestion = null, toolOverlay = false, minimized = false, onMinimizedChange, onClose, onCampusTool, onDiscard, onTurnComplete, onAnswerQuestion }: { callTranscript: HTMLDivElement | null; callBar: HTMLDivElement | null; callAudio: AudioContext | null; temporary: boolean; initialProfile: AgentProfile; studentFirst: string; activeQuestion?: { id: string; flow: GuidedQuestionFlow } | null; toolOverlay?: boolean; minimized?: boolean; onMinimizedChange?: (minimized: boolean) => void; onClose: (turns: LiveTurn[]) => void; onDiscard: (id: string) => void; onCampusTool: (name: string, args?: Record<string, unknown>, signal?: AbortSignal, heard?: string[]) => object | Promise<object>; onTurnComplete?: (turn: LiveTurn) => void; onAnswerQuestion?: (answers: GuidedAnswer[]) => Promise<string | { pendingAction: { actionId: string; summary: string } } | null> }) {
  const { tour, control, dismiss } = useLiveTour(onMinimizedChange);
  const dialog = useRef<HTMLDialogElement>(null);
  const visual = useRef<HTMLDivElement>(null);
  const levelRef = useRef(0);
  const reduceMotion = useReducedMotion();
  const captionScroll = useRef<HTMLDivElement>(null);
  const followCaption = useRef(true);
  const campusTool = useRef(onCampusTool);
  useEffect(() => { campusTool.current = onCampusTool; }, [onCampusTool]);
  const [booking, setBooking] = useState<RoomOption>();
  const [proposal, setProposal] = useState("");
  const [receipt, setReceipt] = useState("");
  const client = useRef<LiveClient | null>(null);
  const turns = useRef<LiveTurn[]>([]);
  const spoken = useRef("");
  const connectedAt = useRef<number | null>(null);
  const hangupTonePlayed = useRef(false);
  const pendingTools = useRef(0);
  const [status, setStatus] = useState<LiveStatus | "idle">("idle");
  const [toolBusy, setToolBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [checkAttempt, setCheckAttempt] = useState(0);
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
  const checking = configured === null;
  const busy = checking || status === "connecting" || status === "listening" || status === "speaking";
  const connected = status === "listening" || status === "speaking";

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
    // A newly opened campus dialog takes the top layer on narrow screens.
    return () => { if (el.open) el.close(); };
  }, [minimized, toolOverlay, callBar]);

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
  }, [transcript, completed, captions, minimized, proposal, booking]);

  const updateProfile = (next: AgentProfile) => {
    setProfile(next);
    if (!saveAgentProfile(next)) setProfileNotice("Could not save preferences in this browser.");
    else setProfileNotice("");
  };
  const start = (audio?: AudioContext | null) => {
    setNotice("");
    setCompleted([]);
    setMuted(false);
    setElapsed(0);
    connectedAt.current = null;
    hangupTonePlayed.current = false;
    followCaption.current = true;
    setTranscript({ user: "", assistant: "" });
    setBooking(undefined);
    setReceipt("");
    playCallTone("start");
    const call = new LiveClient({
      onStatus: (next, message) => {
        if (next === "listening" && connectedAt.current === null) connectedAt.current = performance.now();
        if (next === "ended" && !hangupTonePlayed.current) {
          hangupTonePlayed.current = true;
          playCallTone("end");
        }
        if (next === "ended" || next === "error") dismiss();
        if (next === "ended" && !message) { onClose(turns.current.slice()); return; }
        setStatus(next);
        if (message) setNotice(message);
      },
      onDiscard,
      onTranscript: (user, assistant) => {
        spoken.current = user;
        setTranscript({ user, assistant });
      },
      onTool: async (name, args, signal) => {
        if (signal?.aborted) return { ok: false, error: "Voice request cancelled." };
        if (name === "control_screen") {
          const result = control(args?.action, args?.roomId);
          if (result) return result;
          if (args?.action !== "inspect") dismiss();
        } else if (name === "run_campus_agent" || name === "confirm_campus_action") dismiss();
        pendingTools.current += 1;
        setToolBusy(true);
        try {
          return await campusTool.current(name, args, signal, [...turns.current.map(t => t.user), spoken.current]);
        } finally {
          pendingTools.current = Math.max(0, pendingTools.current - 1);
          if (pendingTools.current === 0) setToolBusy(false);
        }
      },
      onOffer: setProposal,
      onResult: (message, room) => {
        setBooking(room);
        setReceipt(message);
      },
      onTurn: turn => { followCaption.current = true; turns.current.push(turn); setCompleted([...turns.current]); onTurnComplete?.(turn); },
      onLevel: level => {
        levelRef.current = level;
        visual.current?.style.setProperty("--live-level", level.toFixed(3));
      },
    }, livePreferences({ ...profile, addressName: sanitizeAddressName(studentFirst), agentName: profile.name }));
    client.current = call;
    void call.start(audio);
  };
  const dial = useEffectEvent(() => start(callAudio));
  useEffect(() => {
    const abort = new AbortController();
    void fetch("/api/live-token", { cache: "no-store", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]) })
      .then(response => {
        if (!response.ok) throw new Error("Live check failed");
        return response.json();
      })
      .then(result => {
        if (abort.signal.aborted) return;
        setConfigured(result.configured === true);
        setDeploymentDisabled(result.reason === "deployment_disabled");
        if (result.configured === true) dial();
      })
      .catch(() => {
        if (abort.signal.aborted) return;
        setConfigured(false);
        setNotice("Could not check voice availability. Please try again.");
      });
    return () => {
      abort.abort();
      client.current?.dispose();
      client.current = null;
    };
  }, [checkAttempt]);

  const retryCheck = () => {
    setNotice("");
    setConfigured(null);
    setCheckAttempt(attempt => attempt + 1);
  };

  const close = () => {
    const shouldPlayEndTone = !checking && busy && !hangupTonePlayed.current;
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
      if (typeof followUp === "string") client.current?.sendText(followUp);
      else if (followUp) client.current?.sendProposal(followUp.pendingAction);
    } finally {
      pendingTools.current = Math.max(0, pendingTools.current - 1);
      if (pendingTools.current === 0) setToolBusy(false);
    }
  };

  const phase = muted && status === "listening" ? "muted" : status;
  const label = checking ? "Calling..." : configured === false ? "Call unavailable" : toolBusy && busy ? "Checking…" : phase === "connecting" ? "Connecting..." : phase === "speaking" ? sanitizeAgentProfile(profile).name + " is speaking" : phase === "muted" ? "Microphone muted" : phase === "listening" ? "Listening…" : phase === "error" ? "Call unavailable" : phase === "ended" ? "Call ended" : "Calling...";
  // A new partial turn must not be paired with the previous turn's answer.
  const hasPartial = Boolean(transcript.user || transcript.assistant);
  const visibleTurn = hasPartial ? transcript : completed.at(-1);

  const showLevel = phase === "listening" || phase === "speaking";
  const hasCaption = captions && Boolean(visibleTurn?.user || visibleTurn?.assistant);

  const surface = <dialog ref={dialog} aria-label="Compass Live" data-minimized={minimized ? "true" : undefined} onCancel={event => { event.preventDefault(); event.stopPropagation(); if (tour) dismiss(); else if (busy && onMinimizedChange) onMinimizedChange(true); else close(); }} style={tour ? { width: "100%", height: "100dvh", borderRadius: 0 } : undefined} className={minimized ? "live-call-pill" : "live-call-dialog"}>
    {tour ? <LiveTour key={tour.scene} tour={tour} control={control} muted={muted} toggleMute={toggleMute} close={close}
      caption={captions ? visibleTurn?.assistant || visibleTurn?.user : undefined} /> : minimized ? (
      <div ref={visual} data-phase={phase} className="live-call-pillInner">
        <span className={`live-call-dot ${connected ? "is-live" : status === "connecting" ? "is-connecting" : ""}`} aria-hidden="true" />
        <Image className="live-call-pillAvatar" src={avatarSource(profile)} unoptimized={profile.avatar === "custom"} alt="" width={34} height={34} />
        <div className="live-call-pillMeta">
          <span className="live-call-pillTitle">{connected ? clockLabel(elapsed) : sanitizeAgentProfile(profile).name}</span>
          <span className="live-call-pillSub" role="status">{label}</span>
        </div>
        {busy && <button type="button" aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} disabled={checking} onClick={toggleMute} className="press live-call-pillBtn">{muted ? <MicOff size={20} strokeWidth={1.75} aria-hidden="true"/> : <Mic size={20} strokeWidth={1.75} aria-hidden="true"/>}</button>}
        <button type="button" aria-label="Expand voice call" onClick={() => onMinimizedChange?.(false)} className="press live-call-pillBtn"><Maximize2 size={20} strokeWidth={1.75} aria-hidden="true"/></button>
        <button type="button" aria-label="End call" onClick={close} className="press live-call-pillBtn live-call-pillBtnEnd"><PhoneOff size={20} strokeWidth={1.75} aria-hidden="true"/></button>
      </div>
    ) : (
    <div className="live-call-shell" data-booked={booking ? "true" : undefined}>
      <header className="live-call-header">
        <div className="live-call-headerIdentity">
          <span className={`live-call-dot ${connected ? "is-live" : status === "connecting" ? "is-connecting" : ""}`} aria-hidden="true" />
          <div>
            <h2 className="live-call-headerTitle">Voice call</h2>
            <p className="live-call-timer">{connected ? clockLabel(elapsed) : status === "connecting" ? "Calling..." : ""}</p>
          </div>
        </div>
        <div className="live-call-headerActions">{!busy && <button type="button" aria-label="Customize agent" aria-expanded={editing} onClick={() => setEditing(v => !v)} className="press live-call-iconButton"><Settings2 size={20} strokeWidth={1.75} aria-hidden="true"/></button>}{busy && onMinimizedChange && <button type="button" aria-label="Minimize voice call" title="Minimize voice call" onClick={() => onMinimizedChange(true)} className="press live-call-minimize"><Minimize2 size={20} strokeWidth={1.75} aria-hidden="true"/>Chat</button>}{!busy && <button type="button" aria-label="Close live conversation" onClick={close} className="press live-call-iconButton"><X size={20} strokeWidth={1.75} aria-hidden="true"/></button>}</div>
      </header>

      {editing && !busy ? <div className="live-call-profilePanel"><h3>Make it yours</h3><AgentProfileEditor profile={profile} onChange={updateProfile} onUploadBusy={setUploadingAvatar}/>{profileNotice && <p role="alert">{profileNotice}</p>}<button type="button" className="btn btn-primary" disabled={uploadingAvatar} onClick={() => { setProfile(sanitizeAgentProfile(profile)); setEditing(false); }}>Done</button></div> : <div className="live-call-stage" data-captions={captions} data-transcript={hasCaption || undefined}>
        <div className="live-call-identity">
          <div ref={visual} data-phase={phase} data-live-orb className="live-call-visual" aria-hidden="true">
            <VoiceRing
              size={280}
              type="ring"
              state={phase === "speaking" ? "speaking" : phase === "listening" ? "listening" : "idle"}
              level={() => showLevel ? levelRef.current : 0}
              // Omit direction entirely: even direction=0 enables padded, viewport-aware lean.
              hoverBend={false}
              accent="blue"
              saturation={0.65}
              idle={0.01}
              speed={0.85}
              sensitivity={1}
              paused={phase === "muted" || phase === "ended" || phase === "error" || Boolean(reduceMotion)}
              className="live-call-voiceRing"
            />
            <Image className="live-call-avatar" src={avatarSource(profile)} unoptimized={profile.avatar === "custom"} alt="" width={144} height={144} priority />
          </div>
          <div className="live-call-status">
            <div key={phase} className="live-call-statusChange">
              <h3>{sanitizeAgentProfile(profile).name}</h3><p role="status">{label}</p>
            </div>
          </div>
        </div>
        <div className="live-call-captionRegion">
          {captions && visibleTurn && (visibleTurn.user || visibleTurn.assistant) ? (
            <div ref={captionScroll} className="live-call-captionScroll" aria-label="Live transcript" tabIndex={0} onScroll={event => {
              const el = event.currentTarget;
              followCaption.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
            }}>
              {visibleTurn.user && <p className="live-call-captionUser"><span className="live-call-captionName">{studentFirst} (you)</span>{captionText(visibleTurn.user)}</p>}
              {visibleTurn.assistant && <p className="live-call-captionAnswer"><span className="live-call-captionName">{sanitizeAgentProfile(profile).name}</span>{captionText(visibleTurn.assistant)}</p>}
            </div>
          ) : !captions ? <p className="live-call-emptyCaption sr-only">Captions are hidden.</p> : null}
        </div>
      </div>}

      <footer className="live-call-footer">
        {configured === false && !notice && <p className="live-call-notice" role="alert">{deploymentDisabled ? "Voice calling is not enabled on this deployment. You can still use text chat." : "Voice is unavailable. Close this window to continue in text chat."}</p>}
        {proposal && busy ? <div className="live-call-proposal" role="status" aria-atomic="true">
          <strong>{proposal}</strong>
        </div> : booking ? <BookingReceipt booking={booking} /> : receipt && <p className="live-call-notice" role="status">{receipt}</p>}
        {notice && <p className="live-call-notice" role="alert">{notice}</p>}
        {activeQuestion && !editing && <GuidedQuestionCard key={activeQuestion.id} flow={activeQuestion.flow} disabled={toolBusy} onComplete={answers => void submitQuestion(answers)} />}
        {busy ? <div className="live-call-controls">
          <button type="button" aria-label={muted ? "Unmute microphone" : "Mute microphone"} aria-pressed={muted} disabled={checking} onClick={toggleMute} className="press live-call-control"><span className="live-call-controlCircle">{muted ? <MicOff size={22} strokeWidth={1.75} aria-hidden="true"/> : <Mic size={22} strokeWidth={1.75} aria-hidden="true"/>}</span><span>{muted ? "Unmute" : "Mute"}</span></button>
          <button type="button" aria-label="Toggle captions" aria-pressed={captions} data-captions-state={captions ? "on" : "off"} onClick={() => { followCaption.current = true; setCaptions(!captions); updateProfile({ ...profile, captions: !captions }); }} className="press live-call-control"><span className="live-call-controlCircle">{captions ? <Captions size={22} strokeWidth={1.75} aria-hidden="true"/> : <CaptionsOff size={22} strokeWidth={1.75} aria-hidden="true"/>}</span><span>{captions ? "Captions on" : "Captions off"}</span></button>
          <button type="button" aria-label="End call" onClick={close} className="press live-call-control live-call-controlEnd"><span className="live-call-controlCircle"><PhoneOff size={23} strokeWidth={1.75} aria-hidden="true"/></span><span>End call</span></button>
        </div> : <button type="button" disabled={editing} onClick={configured ? () => start() : notice ? retryCheck : close} className="press btn btn-primary live-call-startBtn w-full disabled:opacity-40">{configured && <Phone size={20} strokeWidth={1.75} aria-hidden="true"/>}{!configured ? (notice ? "Retry call" : "Back to chat") : status === "ended" ? "Start another call" : "Retry call"}</button>}
        {busy && temporary && <p className="live-call-footnote">Temporary chat</p>}
      </footer>
    </div>
    )}
  </dialog>;
  if (!minimized || !callBar) return surface;
  return <>
    {createPortal(surface, callBar)}
    {callTranscript && createPortal(
      <section aria-label="Voice call transcript" className="space-y-4 py-4">
        <h3 className="text-sm font-semibold text-label-2">Voice call</h3>
        {captions ? <>
          {!completed.length && !hasPartial && <p className="text-label-2">{label}</p>}
          {(hasPartial ? [...completed, transcript] : completed).map((turn, index) =>
            <div key={index} className="space-y-3 whitespace-pre-wrap wrap-anywhere">
              {turn.user && <p className="ml-auto w-fit max-w-[90%] rounded-2xl bg-accent-soft px-4 py-2">{captionText(turn.user)}</p>}
              {turn.assistant && <p>{captionText(turn.assistant)}</p>}
            </div>
          )}
        </> : <p className="text-label-2">Captions are hidden.</p>}
        {booking ? <BookingReceipt booking={booking} /> : receipt && <p role="status">{receipt}</p>}
      </section>, callTranscript)}
  </>;
}
