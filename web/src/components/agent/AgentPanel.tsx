"use client";

import { AnimatePresence, motion } from "motion/react";
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle, ArrowDown, ArrowUp, Check, ChevronRight,
  Copy, Eraser, EyeOff, Plus, Loader2, Maximize2, Mic, MicOff,
  PanelLeft, PanelRight, Pencil, RotateCcw, Shield, Sparkles, Square, X,
} from "lucide-react";
import { runPictureCheck } from "@/lib/eventfit/picture-client";
import { runAgent, type AgentCard, type AgentContext, type AgentEvent } from "@/lib/agent";
import {
  formatFollowUpAction, getEmptyStateSubtitle, selectQuickActions,
  type QuickActionContext,
} from "@/lib/agent-actions";
import { computeScheduleStamp, createSessionMemory, resolveContextualTurn, updateMemoryFromTurn, type AgentSessionMemory } from "@/lib/agent-memory";
import {
  createConversation, deriveFollowUpSuggestions, generateConversationTitle,
  pruneConversations, rebuildMemoryForMessages,
} from "@/lib/chat-history/helpers";
import { chatHistoryStore, type AssistantLayoutMode } from "@/lib/chat-history/storage";
import {
  MAX_CONVERSATIONS_PER_PROFILE,
  type CardResolutionState, type ChatToolRow, type ConversationRecord,
  type PersistedAgentMessage, type PersistedChatMessage,
} from "@/lib/chat-history/types";
import { runGeminiAgent } from "@/lib/gemini-client";
import type { SimulationParams } from "@/lib/simulation";
import { useApp, type WidgetPref } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { DEMO_NOW } from "@/lib/time";
import { getTriggeredEvents } from "@/lib/world/storage";
import { Sheet } from "@/components/ui/Sheet";
import { SPRING, SPRING_FAST, useMediaQuery } from "@/lib/hooks";
import { useDecisions } from "@/components/events/useEventData";
import { AgentCardView } from "./Cards";
import { ConversationHistoryPanel } from "./ConversationHistoryPanel";
import { ActionIcon, ExploreToolsPopover } from "./ExploreToolsPopover";
import { AbilityIntro, RoutineEditor } from "./AbilityCards";
import { STUDENT } from "@/lib/data/academics";
import { parseAgentText } from "@/lib/agent-presentation";
import { GEMINI_MODEL_CHOICES, isSelectableGeminiModel, type SelectableGeminiModel } from "@/lib/gemini-model-selection";
import { sanitizeJoinedClubs } from "@/lib/clubs";
import { sanitizeBookings, sanitizeCancelledBookings } from "@/lib/library/policy";
import {
  appendTranscript, checkOnDeviceSpeech, createDictationSession, installOnDeviceSpeech,
  speechRecognitionConstructor, supportsOnDeviceSpeech, type DictationSession,
} from "@/lib/voice-dictation";

type DictationState = "idle" | "starting" | "listening" | "stopping";
type LocalSpeechStatus = "hidden" | "checking" | "downloadable" | "installing" | "ready" | "unavailable";
const LOCAL_SPEECH_LANGUAGE = "en-US";

const noSpeechSubscription = () => () => {};
const browserHasSpeechRecognition = () => Boolean(speechRecognitionConstructor(window));
const browserHasOnDeviceSpeech = () => supportsOnDeviceSpeech(speechRecognitionConstructor(window));
const serverHasSpeechRecognition = () => false;
const subscribeLocationSearch = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
};
const readLocationSearch = () => window.location.search;
const serverLocationSearch = () => "";

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function legacyCopyText(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

/** Inline emphasis only. Content is always React text, never injected HTML. */
function rich(text: string): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((p, i) =>
    p.startsWith("**") ? <strong key={i} className="font-semibold">{p.slice(2, -2)}</strong> : p.startsWith("*") && p.length > 2 ? <em key={i}>{p.slice(1, -1)}</em> : <Fragment key={i}>{p}</Fragment>,
  );
}

function AgentText({ value }: { value: string }) {
  return <div className="max-w-[66ch] space-y-3 break-words text-[0.97rem] leading-relaxed">
    {parseAgentText(value).map((block, i) => {
      if (block.kind === "heading") return <h3 key={i} className="pt-2 text-base font-semibold first:pt-0">{rich(block.text)}</h3>;
      if (block.kind === "list") return <ul key={i} className="list-outside list-disc space-y-1.5 pl-5">
        {block.items.map((item, j) => <li key={j}>{rich(item)}</li>)}
      </ul>;
      return <p key={i} className="whitespace-pre-line">{rich(block.text)}</p>;
    })}
  </div>;
}

export function AgentPanel() {
  const {
    agentOpen, closeAgent, agentSeed, widgets, joined, submitted, studySessions, reminders,
    personalEvents, bookings, cancelledBookings, eventApplications, goals, preferences, setWidgets, showToast,
  } = useApp();
  const eventDecisions = useDecisions();
  const campus = useCampus();
  const desktop = useMediaQuery("(min-width: 1024px)");

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConv, setActiveConv] = useState<ConversationRecord>(() => createConversation(STUDENT.id));
  const [restoredIds, setRestoredIds] = useState<Set<string>>(() => new Set());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<AssistantLayoutMode>("side");
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const toolsPopoverId = useId();
  const pathname = usePathname() ?? "/";
  const searchStr = useSyncExternalStore(subscribeLocationSearch, readLocationSearch, serverLocationSearch);
  const hubSection = pathname === "/hub" ? new URLSearchParams(searchStr).get("section") : null;
  const [toolsOpen, setToolsOpen] = useState(false);
  const [prefillHint, setPrefillHint] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [input, setInput] = useState("");
  // An attached poster or screenshot. Held in memory only, never saved.
  const [picture, setPicture] = useState<{ file: File; url: string } | null>(null);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [running, setRunning] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [copiedMsgId, setCopiedMsgId] = useState<number | null>(null);
  const [copyStatusText, setCopyStatusText] = useState("");
  const lastCopyAnnounce = useRef("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [dictationState, setDictation] = useState<DictationState>("idle");
  const supportsDictation = useSyncExternalStore(noSpeechSubscription, browserHasSpeechRecognition, serverHasSpeechRecognition);
  const supportsLocalSpeech = useSyncExternalStore(noSpeechSubscription, browserHasOnDeviceSpeech, serverHasSpeechRecognition);
  const dictation = supportsDictation ? dictationState : "unsupported";
  const [speechMode, setSpeechMode] = useState<"browser" | "on-device">("browser");
  const [localSpeechStatus, setLocalSpeechStatus] = useState<LocalSpeechStatus>("hidden");
  const [dictationErrorCode, setDictationErrorCode] = useState<string | null>(null);
  const [dictationInterim, setDictationInterim] = useState("");
  const [dictationMessage, setDictationMessage] = useState<string | null>(null);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<"checking" | "ready" | "missing">("checking");
  const [serverModel, setServerModel] = useState<string | null>(null);
  const [model, setModel] = useState<SelectableGeminiModel | "">("gemini-2.5-flash");
  const [mode, setMode] = useState<"gemini" | "demo">("demo");

  const abort = useRef<AbortController | null>(null);
  const speech = useRef<DictationSession | null>(null);
  const speechHasFinal = useRef(false);
  const speechHadError = useRef(false);
  const speechStopWatchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDeviceRequest = useRef(0);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const idRef = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const handled = useRef<number>(0);

  const activeConvRef = useRef<ConversationRecord>(activeConv);
  useEffect(() => { activeConvRef.current = activeConv; }, [activeConv]);
  const memoryRef = useRef<AgentSessionMemory>(activeConv.memory);
  const [memoryView, setMemoryView] = useState<AgentSessionMemory>(activeConv.memory);

  const ctxRef = useRef<AgentContext>({ widgets, submitted, studySessions });
  useEffect(() => {
    ctxRef.current = {
      widgets, joined, submitted, studySessions, goals, preferences,
      library: { events: getTriggeredEvents(), bookings, cancelledBookings },
      events: { applications: eventApplications, decisions: eventDecisions },
      timetable: { classes: campus.data.classes, notices: campus.data.notices },
      personalEvents, assignments: campus.data.assignments,
      campus: campus.snapshot ? {
        data: campus.data, items: campus.snapshot.items, changes: campus.changes,
        failed: campus.failed.map((f) => ({ system: f.system, message: f.error.message })),
        plan: { studySessions, reminders, personalEvents }, submitted, now: DEMO_NOW, asOf: campus.snapshot.asOf, goals, preferences,
      } : undefined,
    };
  });

  const msgs = activeConv.messages;
  const currentScheduleStamp = useMemo(
    () =>
      computeScheduleStamp({
        classes: campus.data.classes,
        submitted,
        studySessions,
        personalEvents,
        bookings,
        cancelledBookings,
        asOf: campus.snapshot?.asOf,
      }),
    [campus.data.classes, campus.snapshot?.asOf, submitted, studySessions, personalEvents, bookings, cancelledBookings],
  );

  // Hydrate persisted conversation history and layout mode once on mount
  useEffect(() => {
    let active = true;
    chatHistoryStore.loadAll(STUDENT.id).then((res) => {
      if (!active) return;
      const savedMode = chatHistoryStore.getLayoutMode(STUDENT.id);
      if (savedMode === "fullscreen") {
        setLayoutMode("fullscreen");
        if (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches) {
          setHistoryOpen(true);
        }
      }
      if (res.warning) setStorageNotice(res.warning);
      if (res.conversations.length === 0) return;

      const restoredKeys = new Set<string>();
      for (const conv of res.conversations) {
        for (const msg of conv.messages) restoredKeys.add(`${conv.id}:${msg.id}`);
      }
      setRestoredIds((prev) => new Set([...prev, ...restoredKeys]));

      // Avoid clobbering a prompt already started via agentSeed before hydration completed
      if (activeConvRef.current.messages.length > 0) {
        setConversations((prev) => pruneConversations([...prev, ...res.conversations], MAX_CONVERSATIONS_PER_PROFILE));
        return;
      }

      setConversations(res.conversations);
      const selected = res.conversations.find((c) => c.id === res.activeId) ?? res.conversations[0];
      if (selected) {
        setActiveConv(selected);
        activeConvRef.current = selected;
        memoryRef.current = selected.memory;
        setMemoryView(selected.memory);
        idRef.current = selected.messages.reduce((max, m) => Math.max(max, m.id), 0);
      }
    });
    return () => { active = false; };
  }, []);

  const commitConversation = useCallback((conv: ConversationRecord, persistToStorage: boolean) => {
    activeConvRef.current = conv;
    setActiveConv(conv);
    memoryRef.current = conv.memory;
    setMemoryView(conv.memory);
    if (!conv.temporary && conv.messages.length > 0) {
      setConversations((prev) => pruneConversations([conv, ...prev.filter((c) => c.id !== conv.id)], MAX_CONVERSATIONS_PER_PROFILE));
      if (persistToStorage) {
        chatHistoryStore.setActiveId(STUDENT.id, conv.id);
        void chatHistoryStore.saveConversation(conv).then((res) => {
          if (!res.ok && res.warning) setStorageNotice(res.warning);
        });
      }
    }
  }, []);

  useEffect(() => {
    const onReset = () => {
      abort.current?.abort();
      setRunning(false);
      setEditingMsgId(null);
      setLayoutMode("side");
      setHistoryOpen(false);
      setSessionNotice(null);
      setStorageNotice(null);
      setConversations([]);
      const fresh = createConversation(STUDENT.id);
      activeConvRef.current = fresh;
      setActiveConv(fresh);
      memoryRef.current = fresh.memory;
      setMemoryView(fresh.memory);
      idRef.current = 0;
      void chatHistoryStore.clearProfile(STUDENT.id);
    };
    window.addEventListener("compass:reset", onReset);
    return () => window.removeEventListener("compass:reset", onReset);
  }, []);

  useEffect(() => {
    return () => {
      speech.current?.cancel();
      if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const cancelDictation = useCallback(() => {
    speech.current?.cancel();
    speech.current = null;
    if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
    speechStopWatchdog.current = null;
    setDictationInterim("");
    setDictation("idle");
  }, []);

  // Release mic when panel closes
  useEffect(() => {
    if (!agentOpen) {
      onDeviceRequest.current++;
      speech.current?.cancel();
      speech.current = null;
      if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
      speechStopWatchdog.current = null;
      let active = true;
      queueMicrotask(() => {
        if (!active) return;
        setDictation("idle");
        setDictationInterim("");
        setDictationError(null);
        setDictationErrorCode(null);
        setDictationMessage(null);
      });
      return () => { active = false; };
    }
  }, [agentOpen]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = messageInput.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input, agentOpen]);

  const tryOnDeviceSpeech = async () => {
    const id = ++onDeviceRequest.current;
    setLocalSpeechStatus("checking");
    const result = await checkOnDeviceSpeech(speechRecognitionConstructor(window), LOCAL_SPEECH_LANGUAGE);
    if (onDeviceRequest.current !== id) return;
    if (result === "available") {
      setSpeechMode("on-device");
      setLocalSpeechStatus("ready");
      setDictationError(null);
      setDictationErrorCode(null);
      setDictationMessage("On-device English recognition is ready. Tap the microphone again. Your audio will be processed on this device.");
    } else if (result === "downloadable" || result === "downloading") {
      setLocalSpeechStatus("downloadable");
    } else {
      setLocalSpeechStatus("unavailable");
    }
  };

  const installLocalSpeech = async () => {
    const id = ++onDeviceRequest.current;
    setLocalSpeechStatus("installing");
    const installed = await installOnDeviceSpeech(speechRecognitionConstructor(window), LOCAL_SPEECH_LANGUAGE);
    if (onDeviceRequest.current !== id) return;
    if (installed) {
      setSpeechMode("on-device");
      setLocalSpeechStatus("ready");
      setDictationError(null);
      setDictationErrorCode(null);
      setDictationMessage("English language pack is ready. Tap the microphone again to dictate on this device.");
    } else {
      setLocalSpeechStatus("unavailable");
      setDictationMessage("The browser could not install an on-device speech language pack. You can use your keyboard's dictation or try another browser.");
    }
  };

  const toggleDictation = () => {
    if (dictation === "starting" || dictation === "listening") {
      const session = speech.current;
      if (!session) return;
      setDictation("stopping");
      speechStopWatchdog.current = setTimeout(() => {
        if (speech.current !== session) return;
        cancelDictation();
        setDictationError("Speech recognition did not finish. Try again or type your question.");
        messageInput.current?.focus();
      }, 5_000);
      session.stop();
      return;
    }
    if (dictation !== "idle" || running) return;
    const Recognition = speechRecognitionConstructor(window);
    if (!Recognition) {
      setDictationError("Voice recognition is unavailable in this browser. You can still type your message.");
      return;
    }

    setDictationMessage(null);
    setDictationError(null);
    setDictationErrorCode(null);
    setDictationInterim("");
    speechHasFinal.current = false;
    speechHadError.current = false;
    setDictation("starting");
    let session: DictationSession;
    try {
      session = createDictationSession(Recognition, speechMode === "on-device" ? LOCAL_SPEECH_LANGUAGE : navigator.language || "en-MY", {
        onStart: () => setDictation((current) => current === "stopping" ? current : "listening"),
        onInterim: setDictationInterim,
        onFinal: (spoken) => {
          speechHasFinal.current = true;
          setInput((current) => appendTranscript(current, spoken));
          setDictationMessage("Transcript added. Check the wording before sending.");
        },
        onError: (message, code) => {
          speechHadError.current = true;
          setDictationError(code === "network" && speechMode === "on-device"
            ? "On-device recognition could not start. Try the browser service or type instead."
            : message);
          setDictationErrorCode(code ?? null);
        },
        onEnd: () => {
          if (speech.current !== session) return;
          speech.current = null;
          if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
          speechStopWatchdog.current = null;
          setDictation("idle");
          setDictationInterim("");
          if (!speechHasFinal.current && !speechHadError.current) {
            setDictationMessage("No words were recognized. You can try again or type your message.");
          }
          messageInput.current?.focus();
        },
      }, { processLocally: speechMode === "on-device" });
    } catch {
      setDictation("idle");
      setDictationError("This browser could not open its speech recognition service. You can retry or type instead.");
      return;
    }
    speech.current = session;
    session.start();
  };

  useEffect(() => {
    let active = true;
    fetch("/api/agent", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data: { configured?: boolean; model?: string }) => {
        if (!active) return;
        const ready = data.configured === true;
        setGeminiConfigured(ready ? "ready" : "missing");
        setMode(ready ? "gemini" : "demo");
        const configured = typeof data.model === "string" && data.model.trim() ? data.model.trim() : null;
        setServerModel(configured);
        if (isSelectableGeminiModel(configured)) setModel(configured);
        else if (configured) setModel("");
      })
      .catch(() => { if (active) { setGeminiConfigured("missing"); setMode("demo"); } });
    return () => { active = false; };
  }, []);

  const executePromptOnConv = useCallback(async (
    targetConv: ConversationRecord,
    rawPrompt: string,
    attachFile?: File,
    forcedMode?: "gemini" | "demo",
  ) => {
    const text = rawPrompt.trim();
    if (!text) return;

    cancelDictation();
    setDictationMessage(null);
    setDictationError(null);
    setEditingMsgId(null);
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    nearBottomRef.current = true;
    setShowJumpLatest(false);

    const attachmentMeta = attachFile
      ? { kind: "image" as const, name: attachFile.name.slice(0, 60) || "picture", sizeBytes: attachFile.size }
      : undefined;
    const attachment = attachmentMeta ? { kind: "image" as const, name: attachmentMeta.name } : undefined;

    const uid = ++idRef.current;
    const aid = ++idRef.current;
    const nowIso = new Date().toISOString();
    const effectiveMode = forcedMode ?? (mode === "gemini" && geminiConfigured === "ready" ? "gemini" : "demo");

    let liveBookings = ctxRef.current.library?.bookings ?? [];
    let liveCancelledBookings = ctxRef.current.library?.cancelledBookings ?? [];
    let liveJoined = ctxRef.current.joined ?? [];
    try {
      const savedRaw = typeof localStorage !== "undefined" ? localStorage.getItem("xmum-compass:v1") : null;
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw) as { bookings?: unknown; cancelledBookings?: unknown; joined?: unknown };
        if (Array.isArray(parsed.bookings)) liveBookings = sanitizeBookings(parsed.bookings);
        if (Array.isArray(parsed.cancelledBookings)) liveCancelledBookings = sanitizeCancelledBookings(parsed.cancelledBookings);
        if (Array.isArray(parsed.joined)) liveJoined = sanitizeJoinedClubs(parsed.joined);
      }
    } catch {}

    const baseCtx: AgentContext = { ...ctxRef.current, joined: liveJoined, library: { bookings: liveBookings, cancelledBookings: liveCancelledBookings, events: getTriggeredEvents() } };
    const currentStamp = computeScheduleStamp({
      classes: baseCtx.timetable?.classes ?? [],
      submitted: baseCtx.submitted,
      studySessions: baseCtx.studySessions,
      personalEvents: baseCtx.personalEvents ?? [],
      bookings: baseCtx.library?.bookings ?? [],
      cancelledBookings: baseCtx.library?.cancelledBookings ?? [],
      asOf: baseCtx.campus?.asOf,
    });

    const resolution = resolveContextualTurn(text, targetConv.memory, {
      classes: baseCtx.timetable?.classes ?? [],
      assignments: baseCtx.assignments ?? [],
      studySessions: baseCtx.studySessions,
      personalEvents: baseCtx.personalEvents ?? [],
      bookings: baseCtx.library?.bookings ?? [],
      submitted: baseCtx.submitted,
      now: DEMO_NOW,
      profileId: STUDENT.id,
      scheduleStamp: currentStamp,
    });

    const userMsg: PersistedChatMessage = {
      id: uid,
      role: "user",
      text: attachmentMeta ? `${text}\n\nPicture: ${attachmentMeta.name}` : text,
      createdAt: nowIso,
      ...(attachmentMeta ? { attachmentMeta } : {}),
    };
    const pendingAgent: PersistedAgentMessage = {
      id: aid,
      role: "agent",
      plan: [],
      step: -1,
      tools: [],
      text: "",
      cards: [],
      done: false,
      mode: effectiveMode,
      model: effectiveMode === "gemini" ? (model || serverModel || "gemini-2.5-flash") : "demo",
      createdAt: nowIso,
      snapshotStamp: currentStamp,
    };

    const nextTitle =
      targetConv.titleSource === "auto" && targetConv.messages.length === 0 && !targetConv.branchedFromId
        ? generateConversationTitle(text)
        : targetConv.title;

    let currentAgent: PersistedAgentMessage = { ...pendingAgent };
    const workingConv: ConversationRecord = {
      ...targetConv,
      title: nextTitle,
      updatedAt: nowIso,
      messages: [...targetConv.messages, userMsg, currentAgent],
      memory: resolution.nextMemory,
    };
    commitConversation(workingConv, true);
    setRunning(true);

    const patchCurrentAgent = (fn: (m: PersistedAgentMessage) => PersistedAgentMessage) => {
      currentAgent = fn(currentAgent);
      const snapshotAgent = currentAgent;
      if (activeConvRef.current.id !== workingConv.id) return;
      const next: ConversationRecord = {
        ...workingConv,
        ...activeConvRef.current,
        updatedAt: new Date().toISOString(),
        messages: [...targetConv.messages, userMsg, snapshotAgent],
      };
      activeConvRef.current = next;
      setActiveConv(next);
    };

    const startedAt = performance.now();
    let streamedText = "";
    const streamedCards: AgentCard[] = [];

    const consume = async (generator: AsyncGenerator<AgentEvent>, prefix = "") => {
      for await (const ev of generator) {
        if (ac.signal.aborted) break;
        switch (ev.type) {
          case "plan":
            patchCurrentAgent((m) => ({ ...m, plan: ev.steps }));
            break;
          case "step":
            patchCurrentAgent((m) => ({ ...m, step: ev.index }));
            break;
          case "tool": {
            const row: ChatToolRow = {
              id: ev.id, tool: ev.tool, input: ev.input, status: ev.status,
              output: ev.output, elapsedMs: ev.elapsedMs,
            };
            patchCurrentAgent((m) => ({
              ...m,
              tools: m.tools.some((t) => t.id === ev.id)
                ? m.tools.map((t) => (t.id === ev.id ? { ...t, status: ev.status, output: ev.output, elapsedMs: ev.elapsedMs } : t))
                : [...m.tools, row],
            }));
            break;
          }
          case "text":
            streamedText = prefix + ev.text;
            patchCurrentAgent((m) => ({ ...m, text: streamedText }));
            break;
          case "card":
            streamedCards.push(ev.card);
            if (ev.card.kind === "layout") setWidgets(ev.card.after);
            patchCurrentAgent((m) => ({ ...m, cards: [...m.cards, ev.card] }));
            break;
          case "done":
            patchCurrentAgent((m) => ({ ...m, done: true, step: m.plan.length }));
            break;
        }
      }
    };

    const contextualPrompt = resolution.resolvedPrompt || text;
    const ctx: AgentContext = {
      ...baseCtx,
      memory: resolution.nextMemory,
      intentOverride: resolution.intentOverride,
      gapOverrides: resolution.gapOverrides,
      simulationParams: resolution.simulationParams,
      clarification: resolution.clarification,
      selectedGapOption: resolution.selectedGapOption,
      contextNotes: resolution.contextNotes,
    };

    let finalStatus: "complete" | "stopped" | "error" = "complete";
    let finalError: string | undefined;

    try {
      try {
        if (resolution.intentOverride === "clarify") {
          await consume(runAgent(contextualPrompt, { ...ctx, attachment }, ac.signal));
        } else {
          const selectedModel = model === "" ? undefined : model;
          const useGem = effectiveMode === "gemini";
          await consume(
            attachFile && useGem
              ? runPictureCheck(attachFile, ctx, ac.signal, selectedModel)
              : useGem
                ? runGeminiAgent(contextualPrompt, ctx, ac.signal, selectedModel)
                : runAgent(contextualPrompt, { ...ctx, attachment }, ac.signal),
          );
        }
      } catch (error) {
        if (ac.signal.aborted) {
          finalStatus = "stopped";
        } else if (effectiveMode === "gemini") {
          const why = error instanceof Error ? error.message.replace(/\s+/g, " ").slice(0, 140) : "no answer";
          streamedText = "";
          streamedCards.length = 0;
          patchCurrentAgent((m) => ({ ...m, plan: [], step: -1, tools: [], text: "", cards: [], done: false }));
          await consume(
            runAgent(contextualPrompt, { ...ctx, attachment }, ac.signal),
            `**Offline demo mode:** Gemini was unavailable (${why}). This answer comes from the built-in demo agent.\n\n`,
          );
        } else {
          throw error;
        }
      }

      if (ac.signal.aborted) {
        finalStatus = "stopped";
      }
    } catch (error) {
      if (ac.signal.aborted) {
        finalStatus = "stopped";
      } else {
        finalStatus = "error";
        finalError = error instanceof Error ? error.message : "Unable to complete this request.";
      }
    } finally {
      if (abort.current === ac) {
        setRunning(false);
        abort.current = null;
      }
      const elapsedMs = Math.round(performance.now() - startedAt);
      const currConv = activeConvRef.current;
      if (currConv.id === workingConv.id) {
        let nextMemory = currConv.memory;
        if (finalStatus === "complete") {
          nextMemory = updateMemoryFromTurn(resolution.nextMemory, {
            userText: text,
            assistantText: streamedText,
            intent: resolution.intentOverride,
            cards: streamedCards,
            scheduleStamp: currentStamp,
            assignments: baseCtx.assignments,
          });
        }
        const finalizedAgent: PersistedAgentMessage = {
          ...currentAgent,
          done: true,
          status: finalStatus,
          errorMessage: finalError,
          elapsedMs,
          tools: currentAgent.tools.map((t) => (t.status === "running" ? { ...t, status: "stopped" as const } : t)),
          text:
            finalStatus === "error"
              ? currentAgent.text || `Unable to complete this request: ${finalError ?? "Unknown error"} Nothing was saved.`
              : currentAgent.text,
        };
        const updatedConv: ConversationRecord = {
          ...currConv,
          title:
            currConv.titleSource === "auto" && workingConv.messages.length === 2 && !currConv.branchedFromId
              ? generateConversationTitle(text, streamedCards.find((c) => c.kind !== "suggest")?.kind)
              : currConv.title,
          updatedAt: new Date().toISOString(),
          memory: nextMemory,
          messages: [...targetConv.messages, userMsg, finalizedAgent],
        };
        commitConversation(updatedConv, true);
      }
    }
  }, [cancelDictation, commitConversation, geminiConfigured, mode, model, serverModel, setWidgets]);

  const run = useCallback(async (prompt: string) => {
    const pic = picture;
    const text = prompt.trim() || (pic ? "Can I go to the event in this picture?" : "");
    if (!text) return;
    setHelpOpen(false);
    if (pic) { URL.revokeObjectURL(pic.url); setPicture(null); setPictureError(null); }
    setInput("");
    setPrefillHint(null);
    setSessionNotice(null);
    await executePromptOnConv(activeConvRef.current, text, pic?.file);
  }, [executePromptOnConv, picture]);

  const attachPicture = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { setPictureError("Attach a PNG, JPEG or WebP picture."); return; }
    if (file.size > 15_000_000) { setPictureError("That picture is over 15 MB. Crop it to the event details."); return; }
    setPictureError(null);
    setPicture((old) => { if (old) URL.revokeObjectURL(old.url); return { file, url: URL.createObjectURL(file) }; });
    messageInput.current?.focus();
  }, []);

  // Prompts handed over from elsewhere (Home ask bar, chips, Cmd/Ctrl+K)
  useEffect(() => {
    if (agentOpen && agentSeed && agentSeed.nonce !== handled.current) {
      handled.current = agentSeed.nonce;
      void run(agentSeed.prompt);
    }
  }, [agentOpen, agentSeed, run]);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !nearBottomRef.current) return;
    const last = msgs.at(-1);
    const response = last?.role === "agent" && last.cards.some(c => c.kind !== "suggest")
      ? el.querySelector<HTMLElement>(`[data-agent-response="${last.id}"]`) : null;
    if (response) {
      el.scrollTo({ top: el.scrollTop + response.getBoundingClientRect().top - el.getBoundingClientRect().top - 8, behavior: "instant" });
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: "instant" });
    }
  }, [msgs]);

  const stop = useCallback(() => {
    abort.current?.abort();
    setRunning(false);
  }, []);

  const newChat = useCallback((options?: { temporary?: boolean }) => {
    stop();
    setEditingMsgId(null);
    setPrefillHint(null);
    setSessionNotice(null);
    const fresh = createConversation(STUDENT.id, {
      temporary: options?.temporary ?? false,
      scheduleStamp: currentScheduleStamp,
    });
    activeConvRef.current = fresh;
    setActiveConv(fresh);
    memoryRef.current = fresh.memory;
    setMemoryView(fresh.memory);
    idRef.current = 0;
    if (!fresh.temporary) {
      chatHistoryStore.setActiveId(STUDENT.id, null);
    }
    messageInput.current?.focus();
  }, [currentScheduleStamp, stop]);

  const selectConversation = useCallback((id: string) => {
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    stop();
    setEditingMsgId(null);
    setPrefillHint(null);
    setSessionNotice(null);
    setRestoredIds((prev) => {
      const next = new Set(prev);
      for (const m of target.messages) next.add(`${target.id}:${m.id}`);
      return next;
    });
    activeConvRef.current = target;
    setActiveConv(target);
    memoryRef.current = target.memory;
    setMemoryView(target.memory);
    idRef.current = target.messages.reduce((max, m) => Math.max(max, m.id), 0);
    chatHistoryStore.setActiveId(STUDENT.id, target.id);
    nearBottomRef.current = true;
    setShowJumpLatest(false);
  }, [conversations, stop]);

  const renameConversation = useCallback((id: string, title: string) => {
    const clean = title.trim().slice(0, 80);
    if (!clean) return;
    const existing = conversations.find((c) => c.id === id) ?? (activeConvRef.current.id === id ? activeConvRef.current : null);
    if (!existing) return;
    const updated: ConversationRecord = { ...existing, title: clean, titleSource: "user", updatedAt: new Date().toISOString() };
    if (activeConvRef.current.id === id) {
      commitConversation(updated, true);
    } else {
      setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
      void chatHistoryStore.saveConversation(updated);
    }
  }, [commitConversation, conversations]);

  const togglePinConversation = useCallback((id: string) => {
    const existing = conversations.find((c) => c.id === id);
    if (!existing) return;
    const updated: ConversationRecord = { ...existing, pinned: !existing.pinned };
    if (activeConvRef.current.id === id) {
      commitConversation(updated, true);
    } else {
      setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
      void chatHistoryStore.saveConversation(updated);
    }
  }, [commitConversation, conversations]);

  const toggleArchiveConversation = useCallback((id: string) => {
    const existing = conversations.find((c) => c.id === id);
    if (!existing) return;
    const updated: ConversationRecord = { ...existing, archived: !existing.archived, pinned: existing.archived ? existing.pinned : false };
    setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    void chatHistoryStore.saveConversation(updated);
    if (activeConvRef.current.id === id && updated.archived) {
      newChat();
      setSessionNotice(`Archived "${updated.title}".`);
    }
  }, [conversations, newChat]);

  const deleteConversationById = useCallback((id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    void chatHistoryStore.deleteConversation(STUDENT.id, id);
    if (activeConvRef.current.id === id) {
      newChat();
    }
    showToast("Chat deleted. Saved campus plans are unchanged.");
  }, [newChat, showToast]);

  const clearMemoryOnly = useCallback(() => {
    const curr = activeConvRef.current;
    const clearedMem = createSessionMemory(STUDENT.id, currentScheduleStamp);
    const updated: ConversationRecord = {
      ...curr,
      updatedAt: new Date().toISOString(),
      memory: clearedMem,
    };
    commitConversation(updated, !curr.temporary);
    setSessionNotice("Session memory cleared. Previous messages stay visible.");
  }, [commitConversation, currentScheduleStamp]);

  const handleCardStateChange = useCallback((msgId: number, cardIndex: number, nextState: CardResolutionState | null) => {
    const curr = activeConvRef.current;
    const nextConv: ConversationRecord = {
      ...curr,
      updatedAt: new Date().toISOString(),
      messages: curr.messages.map((m) => {
        if (m.id !== msgId || m.role !== "agent") return m;
        const nextMap = { ...(m.cardStates ?? {}) };
        if (nextState) nextMap[cardIndex] = nextState;
        else delete nextMap[cardIndex];
        return { ...m, cardStates: Object.keys(nextMap).length > 0 ? nextMap : undefined };
      }),
    };
    commitConversation(nextConv, !curr.temporary);
  }, [commitConversation]);

  const copyResponse = useCallback(async (msgId: number, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean);
        ok = true;
      } else {
        ok = legacyCopyText(clean);
      }
    } catch {
      ok = legacyCopyText(clean);
    }

    let msg = ok ? "Copied" : "Copy failed";
    if (msg === lastCopyAnnounce.current) msg += "\u00A0";
    lastCopyAnnounce.current = msg;
    setCopyStatusText(msg);
    setCopiedMsgId(ok ? msgId : null);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => {
      setCopiedMsgId(null);
      setCopyStatusText("");
    }, 2000);
  }, []);

  const regenerateAgentMsg = useCallback((agentMsgId: number, forcedMode?: "gemini" | "demo") => {
    if (running) return;
    const curr = activeConvRef.current;
    const idx = curr.messages.findIndex((m) => m.id === agentMsgId && m.role === "agent");
    if (idx <= 0) return;
    const userMsg = curr.messages[idx - 1];
    const agentMsg = curr.messages[idx];
    if (!userMsg || userMsg.role !== "user" || agentMsg.role !== "agent") return;

    const hadSavedCard = Object.values(agentMsg.cardStates ?? {}).some((s) => s.status === "saved" || s.status === "applied");
    setSessionNotice(
      hadSavedCard
        ? "Saved plan kept in your browser. Generating a fresh response without repeating the save."
        : null,
    );

    const cleanPrompt = userMsg.text.replace(/\n\nPicture:\s*.*$/i, "").trim();
    const prefix = curr.messages.slice(0, idx - 1);
    const rebuiltMem = rebuildMemoryForMessages(prefix, STUDENT.id, currentScheduleStamp, ctxRef.current.assignments);
    const baseConv: ConversationRecord = {
      ...curr,
      messages: prefix,
      memory: rebuiltMem,
    };
    void executePromptOnConv(baseConv, cleanPrompt, undefined, forcedMode);
  }, [currentScheduleStamp, executePromptOnConv, running]);

  const branchFromEdit = useCallback((userMsgId: number, editedText: string) => {
    const clean = editedText.trim();
    if (!clean || running) return;
    const curr = activeConvRef.current;
    const idx = curr.messages.findIndex((m) => m.id === userMsgId && m.role === "user");
    if (idx < 0) return;

    const prefix = curr.messages.slice(0, idx);
    const tail = curr.messages.slice(idx);
    const tailHadSaved = tail.some(
      (m) => m.role === "agent" && Object.values(m.cardStates ?? {}).some((s) => s.status === "saved" || s.status === "applied"),
    );

    const rebuiltMem = rebuildMemoryForMessages(prefix, STUDENT.id, currentScheduleStamp, ctxRef.current.assignments);
    const branchTitle = `Branch: ${generateConversationTitle(clean)}`.slice(0, 64);
    const branchConv: ConversationRecord = {
      ...createConversation(STUDENT.id, {
        temporary: curr.temporary,
        title: branchTitle,
        titleSource: "auto",
        branchedFromId: curr.temporary ? undefined : curr.id,
        scheduleStamp: currentScheduleStamp,
      }),
      messages: prefix,
      memory: rebuiltMem,
    };

    const nextRestored = new Set<string>();
    for (const m of prefix) nextRestored.add(`${branchConv.id}:${m.id}`);
    setRestoredIds((prev) => new Set([...prev, ...nextRestored]));
    idRef.current = prefix.reduce((max, m) => Math.max(max, m.id), 0);
    setEditingMsgId(null);
    setSessionNotice(
      tailHadSaved
        ? "Original chat and saved actions were kept. Continuing in a new branch."
        : "Created a branched chat from your edited message.",
    );
    void executePromptOnConv(branchConv, clean);
  }, [currentScheduleStamp, executePromptOnConv, running]);

  const syncSimulationParams = useCallback((nextParams: SimulationParams) => {
    const updatedMem: AgentSessionMemory = {
      ...memoryRef.current,
      activeIntent: "what-if",
      activeTopic: nextParams.title,
      entities: { ...memoryRef.current.entities, lastSimulation: nextParams },
    };
    memoryRef.current = updatedMem;
    setMemoryView(updatedMem);
    const curr = activeConvRef.current;
    commitConversation({ ...curr, memory: updatedMem }, !curr.temporary);
  }, [commitConversation]);

  // Keyboard shortcuts when assistant dialog is open
  useEffect(() => {
    if (!agentOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        newChat();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setHistoryOpen((v) => !v);
      } else if (e.key === "Escape" && editingMsgId !== null) {
        e.preventDefault();
        setEditingMsgId(null);
      } else if (e.key === "Escape" && historyOpen && !desktop) {
        e.preventDefault();
        setHistoryOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [agentOpen, desktop, editingMsgId, historyOpen, newChat]);

  const dismiss = () => {
    cancelDictation();
    setDictationError(null);
    setDictationMessage(null);
    closeAgent();
  };

  const switchLayoutMode = useCallback((nextMode: AssistantLayoutMode) => {
    setLayoutMode(nextMode);
    chatHistoryStore.setLayoutMode(STUDENT.id, nextMode);
    if (desktop) {
      setHistoryOpen(nextMode === "fullscreen");
    }
  }, [desktop]);

  const handleSelectAction = useCallback((action: { mode: "run" | "prefill"; prompt: string; prefillHint?: string }) => {
    if (action.mode === "run") {
      setPrefillHint(null);
      void run(action.prompt);
      return;
    }
    setInput(action.prompt);
    setPrefillHint(action.prefillHint ?? "Add your details below, then press Enter.");
    requestAnimationFrame(() => {
      const el = messageInput.current;
      if (!el) return;
      el.focus();
      const end = action.prompt.length;
      el.setSelectionRange(end, end);
    });
  }, [run]);

  const urgentDeadlinesCount = useMemo(
    () =>
      campus.data.assignments.filter(
        (a) =>
          a.status !== "submitted" &&
          !submitted.includes(a.id) &&
          new Date(a.due).getTime() - DEMO_NOW.getTime() <= 4 * 86_400_000,
      ).length,
    [campus.data.assignments, submitted],
  );

  const quickActionContext: QuickActionContext = useMemo(
    () => ({
      pathname,
      hubSection,
      bookingsCount: bookings.length,
      joinedClubsCount: joined.length,
      urgentDeadlinesCount,
      hasScheduleChanges: campus.changes.length > 0,
    }),
    [pathname, hubSection, bookings.length, joined.length, urgentDeadlinesCount, campus.changes.length],
  );

  const quickActions = useMemo(() => selectQuickActions(quickActionContext), [quickActionContext]);
  const emptySubtitle = useMemo(() => getEmptyStateSubtitle(quickActionContext), [quickActionContext]);

  const undoLayout = (before: WidgetPref[]) => { setWidgets(before); showToast("Dashboard restored"); };

  const contextChips = [
    memoryView.confirmed.origin
      ? `From ${memoryView.confirmed.origin}`
      : memoryView.assumed.origin
        ? `From ${memoryView.assumed.origin} (assumed)`
        : "",
    memoryView.confirmed.destination ? `To ${memoryView.confirmed.destination}` : "",
    memoryView.confirmed.timeBudgetMinutes ? `${memoryView.confirmed.timeBudgetMinutes} min` : "",
    memoryView.confirmed.courseCode ? `Course ${memoryView.confirmed.courseCode}` : "",
    memoryView.entities.lastSimulation ? `Simulating: ${memoryView.entities.lastSimulation.title}` : "",
  ].filter(Boolean);

  const hasClearableMemory =
    memoryView.recentTurns.length > 0 ||
    contextChips.length > 0 ||
    Boolean(memoryView.pendingAbsenceClarification);

  const lastAgentIndex = (() => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "agent") return i;
    }
    return -1;
  })();

  const lastAgentMsg = lastAgentIndex >= 0 ? (msgs[lastAgentIndex] as PersistedAgentMessage) : undefined;
  const derivedSuggestions = deriveFollowUpSuggestions(lastAgentMsg, memoryView);

  const isFullscreenDesktop = desktop && layoutMode === "fullscreen";
  const panelWidthClass = isFullscreenDesktop
    ? undefined
    : historyOpen
      ? "w-[min(840px,calc(100vw-24px))]"
      : "w-[560px]";

  return (
    <Sheet
      open={agentOpen}
      onClose={dismiss}
      label="Compass assistant"
      wide
      expanded={isFullscreenDesktop}
      edgeToEdgeOnMobile
      panelWidthClass={panelWidthClass}
      surfaceClassName="compass-assistant-surface"
    >
      <div
        data-assistant-mode={desktop ? layoutMode : "mobile-fullscreen"}
        className="relative flex min-h-0 flex-1 overflow-hidden"
      >
        {historyOpen && (
          <ConversationHistoryPanel
            conversations={conversations}
            activeId={activeConv.id}
            isTemporary={Boolean(activeConv.temporary)}
            mobileOverlay={!desktop}
            wide={isFullscreenDesktop}
            onSelect={selectConversation}
            onRename={renameConversation}
            onTogglePin={togglePinConversation}
            onToggleArchive={toggleArchiveConversation}
            onDelete={deleteConversationById}
            onClose={() => setHistoryOpen(false)}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <header className="chat-header flex shrink-0 items-center gap-1 px-3 pb-1 pt-[max(0.75rem,env(safe-area-inset-top))] sm:gap-2 sm:px-5 lg:pt-4">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle conversation history"
              aria-expanded={historyOpen}
              title="Toggle conversation history (Ctrl/Cmd+Shift+H)"
              className="chat-icon press relative grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2"
            >
              <PanelLeft size={17} />
              {!historyOpen && conversations.filter((c) => !c.archived).length > 0 && (
                <span className="sr-only"> ({conversations.filter((c) => !c.archived).length} saved)</span>
              )}
            </button>
            <span className="hidden h-8 w-6 shrink-0 place-items-center text-accent lg:grid" aria-hidden="true">
              <Sparkles size={17} strokeWidth={2.4} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-base font-semibold">
                  {activeConv.temporary ? "Temporary chat" : msgs.length > 0 ? activeConv.title : "Compass"}
                </h2>
                {activeConv.temporary && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-[0.7rem] font-medium text-orange">
                    <EyeOff size={10} aria-hidden="true" /> Not saved
                  </span>
                )}
              </div>
              <p className="t-caption flex items-center gap-1 truncate">
                <Shield size={12} className="shrink-0" />
                <span className="truncate">
                  {mode === "gemini" && geminiConfigured === "ready"
                    ? "Gemini"
                    : "Demo mode"}
                </span>
              </p>
            </div>
            {(msgs.length > 0 || activeConv.temporary) && (
              <button
                type="button"
                onClick={() => newChat({ temporary: false })}
                title="New chat (Ctrl/Cmd+Shift+O)"
                className="chat-icon press inline-flex h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-label-2" aria-label="New chat"
              >
                <Plus size={19} aria-hidden="true" /> <span className="hidden xl:inline">New chat</span>
              </button>
            )}
            <button type="button" onClick={() => { newChat({ temporary: !activeConv.temporary }); if (!desktop) setHistoryOpen(false); }} aria-label="Temporary chat" aria-pressed={Boolean(activeConv.temporary)} title={activeConv.temporary ? "Exit temporary chat and start a new chat" : "Start a temporary chat (not saved in history)"} className={`chat-icon press grid h-11 w-11 shrink-0 place-items-center rounded-lg ${activeConv.temporary ? "bg-orange-soft text-orange" : "text-label-2"}`}>
              <EyeOff size={18} aria-hidden="true" />
            </button>
            {desktop && (
              layoutMode === "fullscreen" ? (
                <button
                  type="button"
                  onClick={() => switchLayoutMode("side")}
                  aria-label="Return to side panel"
                  aria-pressed={true}
                  title="Return to side panel mode"
                  className="chat-icon press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2"
                >
                  <PanelRight size={14} aria-hidden="true" />
                  <span className="sr-only">Side panel</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchLayoutMode("fullscreen")}
                  aria-label="Full screen"
                  aria-pressed={false}
                  title="Open full-screen workspace"
                  className="chat-icon press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2"
                >
                  <Maximize2 size={14} aria-hidden="true" />
                  <span className="sr-only">Full screen</span>
                </button>
              )
            )}
            <button onClick={dismiss} aria-label="Close assistant" className="chat-icon press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2">
              <X size={17} />
            </button>
          </header>

          <details className="shrink-0 border-b border-sep bg-surface px-4 pb-1.5 text-xs sm:px-5">
            <summary className="w-fit cursor-pointer rounded-md px-1 py-1 font-medium text-label-2 hover:bg-surface-2">Assistant settings</summary>
            <div className="flex flex-wrap items-center gap-2 pt-2 text-[0.8rem]" role="group" aria-label="Assistant model mode">
              <button type="button" onClick={(event) => { setMode("gemini"); event.currentTarget.closest("details")?.removeAttribute("open"); }} disabled={geminiConfigured !== "ready" || running} aria-pressed={mode === "gemini"} className={`press rounded-full px-3 py-1.5 font-semibold ${mode === "gemini" ? "bg-accent text-accent-fg" : "bg-surface-2 text-label-2"} disabled:cursor-not-allowed disabled:opacity-40`}>Gemini API</button>
              <button type="button" onClick={(event) => { setMode("demo"); event.currentTarget.closest("details")?.removeAttribute("open"); }} disabled={running} aria-pressed={mode === "demo"} className={`press rounded-full px-3 py-1.5 font-semibold ${mode === "demo" ? "bg-accent text-accent-fg" : "bg-surface-2 text-label-2"}`}>Demo</button>
              {geminiConfigured === "missing" && <span className="t-caption">Gemini unavailable</span>}
              {geminiConfigured === "checking" && <span className="t-caption">Checking model...</span>}
              <button type="button" onClick={(event) => { setHelpOpen((v) => !v); event.currentTarget.closest("details")?.removeAttribute("open"); }} aria-expanded={helpOpen} className="chat-icon press ml-auto rounded-lg px-2 py-1.5 text-xs font-medium text-label-2">What can Compass do?</button>
            </div>
            {geminiConfigured === "ready" && mode === "gemini" && (
              <div className="flex min-w-0 flex-wrap items-center gap-2 pt-2 text-[0.8rem]">
                <label htmlFor="compass-gemini-model" className="font-medium text-label-2">Gemini model</label>
                <select
                  id="compass-gemini-model"
                  aria-label="Gemini model"
                  value={model}
                  disabled={running}
                  onChange={(event) => {
                    if (event.target.value === "" && serverModel) setModel("");
                    else if (isSelectableGeminiModel(event.target.value)) setModel(event.target.value);
                  }}
                  className="min-w-0 max-w-full rounded-xl bg-surface-2 px-3 py-1.5 text-[0.8rem] font-semibold text-label ring-1 ring-sep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  {serverModel && !isSelectableGeminiModel(serverModel) && (
                    <option value="">Configured ({serverModel})</option>
                  )}
                  {GEMINI_MODEL_CHOICES.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
                </select>
              </div>
            )}

            {msgs.length > 0 && hasClearableMemory && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={clearMemoryOnly}
                  disabled={running}
                  aria-label="Clear memory"
                  title="Clear session memory while keeping messages visible"
                  className="press inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-0.5 font-semibold text-label-2 ring-1 ring-sep hover:text-label disabled:opacity-40"
                >
                  <Eraser size={11} aria-hidden="true" /> Clear memory
                </button>
              </div>
            )}
          {msgs.length > 0 && contextChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-sep px-4 pb-2.5 text-[0.74rem] sm:px-5" aria-label="Active conversation context">
              {contextChips.length > 0 && <span className="font-semibold text-label-2">Context:</span>}
              {contextChips.map((chip) => (
                <span key={chip} className="rounded-full bg-surface-2 px-2.5 py-0.5 font-medium text-label ring-1 ring-sep">{chip}</span>
              ))}
            </div>
          )}

          </details>

          {storageNotice && (
            <div role="status" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-orange-soft px-3 py-2 text-[0.76rem] text-orange sm:mx-5">
              <span>{storageNotice}</span>
              <button type="button" onClick={() => setStorageNotice(null)} aria-label="Dismiss storage notice" className="press shrink-0 font-semibold underline">Dismiss</button>
            </div>
          )}

          {sessionNotice && (
            <div role="status" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-1.5 text-[0.76rem] font-medium text-label sm:mx-5">
              <span>{sessionNotice}</span>
              <button type="button" onClick={() => setSessionNotice(null)} aria-label="Dismiss notice" className="press shrink-0 text-accent underline">Dismiss</button>
            </div>
          )}

          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              ref={scroller}
              onScroll={() => {
                const el = scroller.current;
                if (!el) return;
                const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                const near = dist < 96;
                nearBottomRef.current = near;
                setShowJumpLatest(!near && el.scrollHeight > el.clientHeight + 120);
              }}
              className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 sm:px-5"
              aria-live="polite"
            >
              {helpOpen && <div className="mx-auto mb-4 max-w-lg space-y-3 rounded-2xl bg-surface-2 p-3.5">
                <AbilityIntro heading={false} onRun={(prompt) => { setHelpOpen(false); setInput(prompt); }} />
                <RoutineEditor />
              </div>}
              {msgs.length === 0 ? (
                <div className={`mx-auto w-full pt-8 sm:pt-14 ${isFullscreenDesktop ? "max-w-2xl" : "max-w-lg"}`}>
                  <h3 className="t-title !text-[1.75rem]">What&apos;s next, {STUDENT.first}?</h3>
                  <p className="t-sub mt-1.5 text-[0.9rem]">
                    {activeConv.temporary
                      ? "Temporary chat: messages and memory stay in this window only and will not appear in History."
                      : emptySubtitle}
                  </p>
                  <div role="group" aria-label="Quick tasks" className="mt-6 flex flex-wrap gap-2">
                    {quickActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        title={action.mode === "prefill" ? action.description : action.prompt}
                        onClick={() => handleSelectAction(action)}
                        className="press inline-flex min-h-10 items-center gap-2 rounded-full border border-sep/80 bg-surface px-3.5 py-2 text-[0.84rem] font-medium text-label transition-colors hover:border-accent/40 hover:bg-surface-2"
                      >
                        <ActionIcon name={action.icon} size={16} className="shrink-0 text-accent" />
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>

                </div>
              ) : (
                <div className={`mx-auto flex w-full flex-col gap-4 pt-2 ${isFullscreenDesktop ? "max-w-4xl" : "max-w-3xl"}`}>
                  {msgs.map((m, msgIdx) => m.role === "user" ? (
                    <div key={`${activeConv.id}-${m.id}`} className="flex flex-col items-end gap-1">
                      {editingMsgId === m.id ? (
                        <div className="w-full max-w-md space-y-2 rounded-2xl border border-accent/40 bg-surface p-3 shadow-xs">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                e.preventDefault();
                                e.stopPropagation();
                                setEditingMsgId(null);
                              }
                            }}
                            aria-label="Edit prompt text"
                            rows={2}
                            autoFocus
                            className="w-full resize-none rounded-xl border border-sep bg-surface-2 px-3 py-2 text-[0.9rem] text-label outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[0.72rem] text-label-2">Starts a branched chat; keeps this original thread.</span>
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => setEditingMsgId(null)} className="press btn btn-sm btn-plain">Cancel</button>
                              <button
                                type="button"
                                disabled={!editDraft.trim() || running}
                                onClick={() => branchFromEdit(m.id, editDraft)}
                                className="press btn btn-sm btn-primary disabled:opacity-40"
                              >
                                Save & branch
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <motion.div
                            initial={{ opacity: 0, y: 12, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={SPRING_FAST}
                            className="ml-10 whitespace-pre-wrap rounded-[20px] rounded-br-md bg-accent px-4 py-2.5 text-[0.95rem] text-accent-fg"
                          >
                            {m.text}
                          </motion.div>
                          {!running && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(m.id);
                                setEditDraft(m.text.replace(/\n\nPicture:\s*.*$/i, ""));
                              }}
                              aria-label="Edit prompt"
                              className="press inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] font-medium text-label-3 hover:text-label"
                            >
                              <Pencil size={11} aria-hidden="true" /> Edit
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    <AgentBubble
                      key={`${activeConv.id}-${m.id}`}
                      m={m}
                      isLatest={msgIdx === lastAgentIndex}
                      historical={restoredIds.has(`${activeConv.id}:${m.id}`)}
                      scheduleChanged={Boolean(m.snapshotStamp && currentScheduleStamp && m.snapshotStamp !== currentScheduleStamp)}
                      copied={copiedMsgId === m.id}
                      extraSuggestions={msgIdx === lastAgentIndex ? derivedSuggestions : []}
                      running={running}
                      geminiReady={geminiConfigured === "ready"}
                      onNavigate={dismiss}
                      onUndo={undoLayout}
                      onSuggest={(p) => handleSelectAction(formatFollowUpAction(p))}
                      onSimulationChange={syncSimulationParams}
                      onCardStateChange={(cardIdx, nextState) => handleCardStateChange(m.id, cardIdx, nextState)}
                      onCopy={() => void copyResponse(m.id, m.text)}
                      onRegenerate={() => regenerateAgentMsg(m.id)}
                      onRetryDemo={() => regenerateAgentMsg(m.id, "demo")}
                    />
                  ))}
                </div>
              )}
            </div>

          </div>

          {showJumpLatest && (
            <div className="flex shrink-0 justify-end border-t border-sep px-4 py-1">
              <button
                type="button"
                onClick={() => {
                  const el = scroller.current;
                  if (!el) return;
                  nearBottomRef.current = true;
                  setShowJumpLatest(false);
                  el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
                }}
                aria-label="Jump to latest message"
                className="press inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-label-2 hover:bg-surface-2"
              >
                <ArrowDown size={13} /> Latest
              </button>
            </div>
          )}

          <span role="status" className="sr-only">{copyStatusText}</span>

          <form onSubmit={(e) => { e.preventDefault(); void run(input); }} className="chat-footer shrink-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className={isFullscreenDesktop ? "mx-auto w-full max-w-4xl" : "w-full"}>
            {picture && (
              <div className="mb-2 flex items-center gap-3 rounded-2xl bg-surface px-2.5 py-2 ring-1 ring-sep" aria-label="Attached picture">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never uploaded */}
                <img src={picture.url} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.85rem] font-semibold">
                    {picture.file.name || "Picture"}
                    {picture.file.size ? <span className="ml-1.5 font-normal text-label-3">({formatBytes(picture.file.size)})</span> : null}
                  </p>
                  <p className="text-[0.74rem] leading-snug text-label-2">{mode === "gemini" && geminiConfigured === "ready" ? "Sent to Gemini only to read the event's date and time. Not saved. Raw image is never saved." : "Stays in this browser. Demo mode cannot read pictures, so you will type the date and time. Raw image is never saved."}</p>
                </div>
                <button type="button" onClick={() => { URL.revokeObjectURL(picture.url); setPicture(null); }} aria-label="Remove picture" className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-label-2"><X size={15} /></button>
              </div>
            )}
            {pictureError && <p role="alert" className="mb-2 px-2 text-[0.77rem] text-red">{pictureError}</p>}
            {prefillHint && (
              <div aria-label="Prompt completion tip" className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-1.5 text-[0.76rem] font-medium text-label">
                <span>{prefillHint}</span>
                <button
                  type="button"
                  onClick={() => { setInput(""); setPrefillHint(null); messageInput.current?.focus(); }}
                  className="press shrink-0 text-accent underline"
                >
                  Clear
                </button>
              </div>
            )}
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { attachPicture(e.target.files?.[0]); e.target.value = ""; }} />
            <div className="chat-composer rounded-[24px] bg-surface px-3 pb-1.5 pt-2 ring-1 ring-sep">
              <textarea
                ref={messageInput}
                rows={1}
                value={input}
                onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); attachPicture(f); } }}
                onChange={(e) => {
                  const val = e.target.value;
                  setInput(val);
                  if (!val.trim()) setPrefillHint(null);
                  setDictationMessage(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!running && (input.trim() || picture) && dictation === "idle") {
                      void run(input);
                    }
                  }
                }}
                readOnly={dictation === "starting" || dictation === "listening" || dictation === "stopping"}
                placeholder="Ask Compass a question…"
                aria-label="Message Compass"
                aria-describedby="voice-dictation-hint"
                autoFocus={desktop}
                className="chat-input block max-h-36 w-full min-w-0 resize-none bg-transparent px-1 py-2 text-[1rem] leading-snug placeholder:text-label-3"
              />
              <div className="flex items-center gap-1">
                <button type="button" popoverTarget={toolsPopoverId} disabled={running} aria-label="Explore tools" title="Add a picture or explore tools" aria-expanded={toolsOpen} aria-controls={toolsPopoverId} className="chat-icon press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-2 text-label-2 disabled:opacity-40">
                  <Plus size={21} strokeWidth={1.8} aria-hidden="true" /><span className="text-xs font-medium">Tools</span>
                </button>
                <span className="flex-1" />
              <button
                type="button"
                onClick={toggleDictation}
                disabled={running || dictation === "unsupported" || dictation === "stopping"}
                aria-label={dictation === "listening" || dictation === "starting" || dictation === "stopping" ? "Stop voice dictation" : dictation === "unsupported" ? "Voice dictation unavailable" : "Start voice dictation"}
                aria-pressed={dictation === "starting" || dictation === "listening" || dictation === "stopping"}
                title={dictation === "unsupported" ? "Voice recognition isn't supported in this browser" : dictation === "listening" || dictation === "starting" ? "Stop listening" : "Dictate a message"}
                className={`chat-icon press grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-40 ${dictation === "listening" || dictation === "starting" || dictation === "stopping" ? "bg-red-soft text-red" : "text-label-2"}`}
              >
                {dictation === "unsupported" ? <MicOff size={19} /> : dictation === "stopping" ? <Loader2 size={18} className="animate-spin" /> : dictation === "starting" || dictation === "listening" ? <Square size={15} fill="currentColor" /> : <Mic size={19} />}
              </button>
              {running ? (
                <button type="button" onClick={stop} aria-label="Stop" className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-label text-bg"><Square size={14} fill="currentColor" /></button>
              ) : (
                <button type="submit" aria-label="Send" disabled={(!input.trim() && !picture) || dictation === "starting" || dictation === "listening" || dictation === "stopping"} className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg disabled:opacity-30"><ArrowUp size={19} strokeWidth={2.6} /></button>
              )}
              </div>
            </div>
            {dictationError && <p role="alert" className="mt-2 px-2 text-[0.77rem] text-red">{dictationError}</p>}
            {dictationErrorCode === "network" && speechMode === "browser" && (
              <div className="mt-2 space-y-2 rounded-xl bg-surface-2 px-3 py-2.5 text-[0.77rem] text-label-2">
                <p>This is the browser&apos;s speech connection, not the Gemini API. You can still type or use the device&apos;s built-in keyboard dictation.</p>
                {supportsLocalSpeech && (localSpeechStatus === "hidden" || localSpeechStatus === "checking") && (
                  <button type="button" onClick={() => void tryOnDeviceSpeech()} disabled={localSpeechStatus === "checking"} className="press btn btn-sm btn-plain">
                    {localSpeechStatus === "checking" ? "Checking on-device speech..." : "Try on-device speech (English)"}
                  </button>
                )}
                {localSpeechStatus === "downloadable" && (
                  <button type="button" onClick={() => void installLocalSpeech()} className="press btn btn-sm btn-plain">Install English speech pack</button>
                )}
                {localSpeechStatus === "installing" && <p role="status">Installing the browser&apos;s English speech pack...</p>}
                {localSpeechStatus === "unavailable" && <p>On-device English recognition is unavailable in this browser. Try Safari or your keyboard&apos;s dictation feature.</p>}
              </div>
            )}
            {speechMode === "on-device" && (
              <p className="mt-2 px-2 text-[0.74rem] text-label-2">On-device English recognition selected. <button type="button" onClick={() => { cancelDictation(); setSpeechMode("browser"); setLocalSpeechStatus("hidden"); setDictationError(null); setDictationErrorCode(null); setDictationMessage("Browser speech service selected. Tap the microphone to try again."); }} className="press font-semibold text-accent underline">Use browser speech instead</button></p>
            )}
            <p id="voice-dictation-hint" role="status" className="mt-2 px-2 text-[0.74rem] leading-relaxed text-label-2">
              {dictation === "unsupported" ? "Voice dictation is not supported in this browser. You can still type your message."
                : dictation === "starting" ? "Requesting microphone access..."
                : dictation === "listening" ? `Listening${dictationInterim ? `: ${dictationInterim}` : ". Speak now, then press Stop."}`
                : dictation === "stopping" ? "Finishing your transcript..."
                : dictationMessage ?? (speechMode === "on-device"
                  ? "On-device English speech selected. Review the recognized text before pressing Send."
                  : "Demo data only. Voice dictation may process audio online.")}
            </p>
            </div>
          </form>
        </div>
        <ExploreToolsPopover id={toolsPopoverId} onOpenChange={setToolsOpen} onSelectAction={handleSelectAction} onAttach={() => fileInput.current?.click()} />
      </div>
    </Sheet>
  );
}

function AgentBubble({
  m,
  isLatest,
  historical,
  scheduleChanged,
  copied,
  extraSuggestions,
  running,
  geminiReady,
  onNavigate,
  onUndo,
  onSuggest,
  onSimulationChange,
  onCardStateChange,
  onCopy,
  onRegenerate,
  onRetryDemo,
}: {
  m: PersistedAgentMessage;
  isLatest: boolean;
  historical: boolean;
  scheduleChanged: boolean;
  copied: boolean;
  extraSuggestions: string[];
  running: boolean;
  geminiReady: boolean;
  onNavigate: () => void;
  onUndo: (b: WidgetPref[]) => void;
  onSuggest: (p: string) => void;
  onSimulationChange: (p: SimulationParams) => void;
  onCardStateChange: (cardIndex: number, state: CardResolutionState | null) => void;
  onCopy: () => void;
  onRegenerate: () => void;
  onRetryDemo: () => void;
}) {
  const [open, setOpen] = useState(false);
  const suggest = m.cards.find((c): c is Extract<AgentCard, { kind: "suggest" }> => c.kind === "suggest");
  const hasTrace = m.plan.length > 0 || m.tools.length > 0;
  const activeTool = m.tools.find((t) => t.status === "running");
  const doneToolCount = m.tools.filter((t) => t.status === "done").length;

  const duration = m.elapsedMs === undefined ? null : m.elapsedMs < 1000
    ? `${m.elapsedMs} ms`
    : m.elapsedMs < 60_000
      ? `${(m.elapsedMs / 1000).toFixed(1)} s`
      : `${Math.floor(m.elapsedMs / 60_000)}m ${Math.floor(m.elapsedMs / 1000) % 60}s`;
  const traceLabel = !m.done
    ? (activeTool ? "Checking campus information…" : m.text ? "Writing response…" : "Preparing your answer…")
    : m.status === "stopped" ? "Stopped"
      : m.status === "error" ? "Execution details"
        : duration ? `Worked for ${duration}` : "Execution details";
  const traceToolCount = `Execution trace: ${doneToolCount} tool call${doneToolCount === 1 ? "" : "s"} completed`;
  const canCopy = Boolean(m.text.trim());
  const canRegenerate = isLatest && !running && m.status !== "error" && m.status !== "stopped";
  const rawSuggestions = isLatest && !running && m.done && m.status !== "error" && m.status !== "stopped"
    ? (suggest?.prompts ?? extraSuggestions) : [];
  const suggestions = rawSuggestions.map((p) => formatFollowUpAction(p));

  return (
    <motion.div data-agent-response={m.id} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={SPRING} className="flex min-w-0 flex-col gap-3">
      {!m.done && !hasTrace && (
        <div role="status" className="flex items-center gap-2 py-1 text-sm text-label-2">
          <Loader2 size={15} className="animate-spin text-accent" />
          <span>{activeTool ? `Running ${activeTool.tool}...` : m.text ? "Writing response..." : "Checking your plans..."}</span>
        </div>
      )}

      {hasTrace && (
        <div>
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}
            aria-label={m.done ? `${traceLabel}. ${traceToolCount}` : traceLabel}
            className="press-row inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md px-1 text-left text-[0.8rem] font-medium text-label-2 hover:bg-surface-2">
            {!m.done && <Loader2 size={13} aria-hidden="true" className="shrink-0 animate-spin" />}
            <span>{traceLabel}</span>
            <ChevronRight size={13} aria-hidden="true" className={open ? "shrink-0 rotate-90" : "shrink-0"} />
          </button>
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                <div className="ml-1 border-l border-sep py-2 pl-3">
                  {m.plan.length > 0 && (
                    <>
                      <p className="mb-1.5 text-xs font-semibold text-label-2">Planned steps</p>
                      <ol className="space-y-1.5 pb-2">
                        {m.plan.map((step, i) => (
                          <li key={step} className="flex items-center gap-2 text-[0.82rem]" style={{ color: i <= m.step ? "var(--label)" : "var(--label-3)" }}>
                            <span className="grid h-4 w-4 shrink-0 place-items-center" aria-hidden="true">
                              {i < m.step ? <Check size={13} className="text-green" strokeWidth={3} /> : i === m.step && !m.done ? <Loader2 size={13} className="animate-spin text-accent" /> : <span className="h-1.5 w-1.5 rounded-full bg-label-3" />}
                            </span>
                            {step}
                          </li>
                        ))}
                      </ol>
                    </>
                  )}
                  {m.tools.length > 0 && (
                    <>
                      <p className="mb-1.5 text-xs font-semibold text-label-2">Tool results</p>
                      <ul aria-label="Actual tool execution results" className="space-y-2">
                        {m.tools.map((tool) => (
                          <li key={tool.id} className="flex items-start gap-2 text-xs leading-5">
                            <span className="mt-0.5 shrink-0" aria-hidden="true">
                              {tool.status === "running" ? <Loader2 size={12} className="animate-spin text-accent" /> : tool.status === "stopped" ? <Square size={11} className="text-orange" /> : <Check size={12} className="text-green" strokeWidth={3} />}
                            </span>
                            <span className="min-w-0 break-words text-label-2">
                              <span className="font-semibold text-label">{tool.tool}</span>
                              <span className="block">Source / input: {tool.input}</span>
                              {tool.output && <span className="block">Result: {tool.output}</span>}
                              {tool.elapsedMs !== undefined && <span className="block">Tool runtime: {tool.elapsedMs < 1 ? "<1" : tool.elapsedMs} ms</span>}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {m.text && (!m.cards.some(c => c.kind === "smart-gap" || c.kind === "day-recovery") || /Offline demo mode|Model fallback/i.test(m.text)) && (
        <AgentText value={m.text} />
      )}

      {m.cards.map((c, i) => c.kind === "suggest" ? null : (
        <div key={i} className="min-w-0">
          <AgentCardView
            card={c}
            onNavigate={onNavigate}
            onUndoLayout={c.kind === "layout" ? () => onUndo(c.before) : undefined}
            onSimulationChange={c.kind === "what-if" ? onSimulationChange : undefined}
            lifecycle={{
              historical,
              cardState: m.cardStates?.[i],
              onCardStateChange: (next) => onCardStateChange(i, next),
              scheduleChanged,
              onRecheck: c.kind === "smart-gap" ? onRegenerate : undefined,
            }}
          />
        </div>
      ))}

      {m.done && m.status === "stopped" && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[0.8rem] text-label-2">
          <span>Generation stopped{m.text ? "; partial response kept above." : "."} Nothing was saved.</span>
          {!running && (
            <button type="button" onClick={onRegenerate} className="press inline-flex items-center gap-1 font-semibold text-accent underline-offset-2 hover:underline">
              <RotateCcw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      {m.done && m.status === "error" && (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-red-soft px-3 py-2 text-[0.8rem] text-red">
          <AlertCircle size={14} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{m.errorMessage ?? "Unable to complete this request."}</span>
          {!running && (
            <div className="flex items-center gap-2">
              <button type="button" onClick={onRegenerate} className="press btn btn-sm btn-plain">Retry</button>
              {geminiReady && m.mode === "gemini" && (
                <button type="button" onClick={onRetryDemo} className="press btn btn-sm btn-tint">Try Demo mode</button>
              )}
            </div>
          )}
        </div>
      )}

      {m.done && (canCopy || canRegenerate) && (
        <div role="group" aria-label="Response actions" className="-ml-1 flex flex-wrap items-center gap-0.5">
          {canCopy && (
            <button
              type="button"
              onClick={onCopy}
              aria-label="Copy response"
              title={copied ? "Copied" : "Copy response"}
              className="press inline-grid h-10 w-10 place-items-center rounded-md text-label-2 hover:bg-surface-2 hover:text-label"
            >
              {copied ? <Check size={13} className="text-green" /> : <Copy size={16} aria-hidden="true" />}
            </button>
          )}
          {canRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              aria-label="Regenerate response"
              title="Regenerate response"
              className="press inline-grid h-10 w-10 place-items-center rounded-md text-label-2 hover:bg-surface-2 hover:text-label"
            >
              <RotateCcw size={16} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {suggestions.length > 0 && (
        <div role="group" className="flex flex-wrap gap-1.5" aria-label="Suggested follow-ups">
          {suggestions.map((s) => (
            <button
              key={`${s.label}:${s.prompt}`}
              type="button"
              title={s.prompt}
              onClick={() => onSuggest(s.prompt)}
              className="press inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-sep px-2.5 py-1 text-left text-xs font-medium text-label-2 hover:bg-surface-2 hover:text-label"
            >
              {s.label}<ArrowUp size={12} aria-hidden="true" className="shrink-0 rotate-45" />
            </button>
          ))}
        </div>
      )}
    </motion.div>
  );
}
