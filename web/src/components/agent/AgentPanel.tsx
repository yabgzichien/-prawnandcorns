"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { lookupService, readAfterSync } from "@/lib/sync-read";
import type { SystemId } from "@/lib/world/types";
import { LiveTour, useLiveTour } from "./LiveTour";
import { CallPreview, CampusTour } from "../map/CampusTour";
import { replyPlaces } from "@/lib/reply-places";
import { placeLocation } from "@/lib/place-location";
import { academicAnswer } from "@/lib/academic-answer";
import { CampusAccess } from "./CampusAccess";
import { cancelsQuestions, declinedServices, officialRequest, requiredServices } from "@/lib/campus-access";
import { usePathname } from "next/navigation";
import { deleteConversationTasks, getTaskSnapshot, markTemporaryTaskConversation } from "@/lib/task-store";
import { ResumeTasks } from "@/components/workspace/ResumeTasks";
import { createWorkspaceTask, getWorkspaceTask, workspaceContextReply, isRepairEditRequest, proposeRepairEdit, clearWorkspaceTasks } from "@/lib/workspace-task";
import { getMailTask, requestMailEdit, isMailEditRequest, hasMailTaskConsent, clearMailTasks } from "@/lib/mail-task";
import {
  AlertCircle, ArrowDown, ArrowUp, Phone, Check, ChevronDown, ChevronLeft, ChevronRight,
  Eraser, EyeOff, History, FileText, Loader2, Maximize2, Minimize2, Mic, MicOff,
  PanelLeft, PanelRight, Pencil, SquarePen, RotateCcw, Square, X,
  Settings2,
} from "lucide-react";
import { AttachmentMenu } from "./AttachmentMenu";
import { readDocument } from "@/lib/read-document";
import { runPictureCheck } from "@/lib/eventfit/picture-client";
import { runAgent, type AgentCard, type AgentContext, type AgentEvent } from "@/lib/agent";
import { handbookQuestion } from "@/lib/knowledge/scope";
import { resolveSpokenStop, walkingEndpoints } from "@/lib/navigation/route";
import { clockAnswer, isRoomChange, roomChange } from "@/lib/library/live";
import { fetchLibraryDay } from "@/lib/library/client";
import { roomConflicts, scheduleChanged } from "@/lib/library/overlap";
import { bookAvailableRoom } from "@/lib/library/book-available";
import { SLOTS, type LibraryBooking } from "@/lib/library/policy";
import { parseRoomRequest } from "@/lib/library/search";
import { isSyncReviewPrompt } from "@/lib/sync/review";
import { isDueTodayQuery } from "@/lib/calendar/due-today";
import { isEventStatusQuestion } from "@/lib/events/request";
import { chatDeadlineNudge } from "@/lib/calendar/chat-deadline";
import { isUpcomingCampusEventsQuery } from "@/lib/events/upcoming";
import {
  formatFollowUpAction, selectQuickActions,
  type QuickActionContext,
} from "@/lib/agent-actions";
import { bindConversationMemory, computeScheduleStamp, createSessionMemory, resolveContextualTurn, updateMemoryFromTurn, type AgentSessionMemory } from "@/lib/agent-memory";
import {
  createConversation, deriveFollowUpSuggestions, generateConversationTitle,
  pruneConversations, rebuildMemoryForMessages,
} from "@/lib/chat-history/helpers";
import { maxConversationMessageId, preparePromptVersion, promptVersionPosition, switchPromptVersion } from "@/lib/chat-history/versions";
import { chatHistoryStore, type AssistantLayoutMode } from "@/lib/chat-history/storage";
import {
  MAX_CONVERSATIONS_PER_PROFILE,
  type CardResolutionState, type ChatToolRow, type ConversationRecord,
  type PersistedAgentMessage, type PersistedChatMessage,
} from "@/lib/chat-history/types";
import { modelJSON } from "@/lib/security/external";
import { runGeminiAgent } from "@/lib/gemini-client";
import { buildInteractionContext, buildDirectedReplyContext, validateDirectedReply, findActiveFeedback, markFeedbackAttempted, sanitizeFeedbackDecision, isReactionOnlyMessage, isSocialReactionCandidate, makeReplyReference, sanitizePersistedSegments, toggleMessageReaction, type MessageReaction, type ReplyReference } from "@/lib/chat-history/interactions";
import { readAutomaticReactionFollowUps, subscribeAutomaticReactionFollowUps, setAutomaticReactionFollowUps, serverAutomaticReactionFollowUps } from "@/lib/chat-history/feedback-setting";
import { AgentReactionBadge, MessageGestureSurface, MessageMoreMenu, MessageReplyButton, MessageReactionControl, ReplyPreview, ReplyQuote } from "./MessageInteractions";
import { isSeenByAgent, needsTimeDivider, timeDividerLabel, remindOptions as buildRemindOptions, reminderDraftFor, sharePayload, type RemindOption } from "@/lib/message-actions";
import type { SimulationParams } from "@/lib/simulation";
import { readSavedBookings, useApp, type WidgetPref } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { readWelcomeBriefing, subscribeOnboarding, writeWelcomeBriefing } from "@/lib/onboarding";
import { buildWelcomeBriefing } from "@/lib/sync/welcome-briefing";
import { useStored } from "@/components/portal/useScenario";
import { useScenarioNotices } from "@/components/portal/useScenario";
import { buildProactiveChat, parseDelivered, PROACTIVE_CHAT_KEY } from "@/lib/sync/proactive-chat";
import { readHabits } from "@/lib/habits";
import { dismissAction, parseDismissed, PROACTIVE_DISMISSED_KEY } from "@/lib/sync/proactive-engine";
import type { Notification } from "@/lib/notifications";
import { liveAssignment, nextStudyOffer, type AssignmentTurn } from "@/lib/live-assignment";
import { DEMO_NOW } from "@/lib/time";
import { getTriggeredEvents } from "@/lib/world/storage";
import { controlVoiceScreen } from "./voiceScreen";
import { prepareVoiceAction, voiceMapPreview, walkingPreview, type VoiceAction } from "./voiceAction";
import { useSentMail } from "@/components/mail/SendEmail";
import { useTimeline } from "../home/useTimeline";
import { useAgentSources } from "./useAgentSources";
import { LiveTasks, type LiveResult } from "@/lib/live-tasks";
import { Sheet } from "@/components/ui/Sheet";
import { SPRING, SPRING_FAST, useMediaQuery, useStudentName } from "@/lib/hooks";
import { useDecisions } from "@/components/events/useEventData";
import { EventCard } from "./EventCard";
import { AgentCardView } from "./Cards";
import { GuidedQuestionCard } from "./GuidedQuestionCard";
import { DictationWaveform } from "./AudioWaveform";
import { LiveConversation } from "./LiveConversation";
import { AGENT_PROFILE_KEY, avatarSource, parseAgentProfile, sanitizeAddressName } from "@/lib/agent-profile";
import Image from "next/image";
import { AgentProfileDialog } from "./AgentProfileEditor";
import { readVoiceCampusTool } from "@/lib/voice-campus-tools";
import type { LiveTurn } from "@/lib/live-protocol";
import { prepareGuidedCommunication, finishGuidedCommunication, type GuidedCommunication } from "@/lib/guided-communication";
import type { GuidedAnswer, GuidedQuestionFlow } from "@/lib/guided-questions";
import { makeModelGuidedRequest, formatModelContinuation } from "@/lib/model-guided-questions";
import { ActiveProcessingRegion, AgentOrb } from "./AgentStatusIndicator";
import { deriveAgentActivity, stepsSummary, toolLabel } from "@/lib/agent-status";
import TeamChat from "@/components/teams/TeamChat";
import { useTeamSession } from "@/components/teams/TeamSession";
import { ChatSettings } from "@/components/teams/ChatSettings";
import { ConversationHistoryPanel } from "./ConversationHistoryPanel";
import { useMobileHistorySwipe } from "./useMobileHistorySwipe";
import { ActionIcon } from "./ActionIcon";
import { CampusTools } from "./CampusTools";
import { Reveal } from "./Reveal";
import { ToolPage } from "./ToolPage";
import { matchOpenTool } from "@/lib/tool-intent";
import { SECTIONS, type HubSection } from "@/components/hub/sections";
import { AbilityIntro, RoutineEditor } from "./AbilityCards";
import { STUDENT } from "@/lib/data/academics";
import { parseAgentText } from "@/lib/agent-presentation";
import { GEMINI_MODEL_CHOICES, isSelectableGeminiModel, type SelectableGeminiModel } from "@/lib/gemini-model-selection";
import { sanitizeJoinedClubs } from "@/lib/clubs";
import { sanitizeBookings, sanitizeCancelledBookings } from "@/lib/library/policy";
import { appendTranscript, createAudioRecorderSession, supportsAudioRecording, type DictationSession } from "@/lib/voice-dictation";

type DictationState = "idle" | "starting" | "listening" | "stopping";

function needsCampusLookup(text: string) {
  if (handbookQuestion(text) || walkingEndpoints(text)) return true;
  const room = parseRoomRequest(text);
  return Boolean(room.isRoomRequest && room.roomId);
}

const noSpeechSubscription = () => () => {};
const browserHasAudioRecording = () => supportsAudioRecording(window);
const serverHasAudioRecording = () => false;
const subscribeLocationSearch = (cb: () => void) => {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
};
const readLocationSearch = () => window.location.search;
const serverLocationSearch = () => "";
// Room left above a long reply when following stops at its start.
const FOLLOW_CAP_GAP = 12;

// On touch screens only a deliberate tap should bring up the keyboard.
const COMPOSER_AUTOFOCUS = "(min-width: 1024px) and (pointer: fine)";
function focusDesktopComposer(input: HTMLTextAreaElement | null) {
  if (window.matchMedia(COMPOSER_AUTOFOCUS).matches) input?.focus({ preventScroll: true });
}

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
  return <div className="max-w-[66ch] space-y-3 break-words text-base lg:text-lg leading-relaxed">
    {parseAgentText(value).map((block, i) => {
      if (block.kind === "heading") return <h3 key={i} className="pt-2 text-base font-semibold first:pt-0">{rich(block.text)}</h3>;
      if (block.kind === "list") return <ul key={i} className="list-outside list-disc space-y-1.5 pl-5">
        {block.items.map((item, j) => <li key={j}>{rich(item)}</li>)}
      </ul>;
      return <p key={i} className="whitespace-pre-line">{rich(block.text)}</p>;
    })}
  </div>;
}

type ChatToolReturn = { conversationId: string; top: number; width: number; trigger: HTMLElement | null };

type ToolPageState = { section: HubSection; conversationId: string; taskId?: string; focus?: string; walk?: { to: string; from?: string }; from?: ToolPageState };

export function AgentPanel({ inline = false, followUps = [] }: { inline?: boolean; followUps?: readonly Notification[] }) {
  const { first: studentFirst } = useStudentName();
  const app = useApp();
  const mail = useSentMail();
  const latestMail = useRef(mail);
  useEffect(() => { latestMail.current = mail; }, [mail]);
  const latestApp = useRef(app);
  useEffect(() => { latestApp.current = app; }, [app]);
  const voiceSources = useAgentSources();
  const voiceActions = useRef(new Map<string, VoiceAction>());
  const liveTasks = useRef(new LiveTasks());
  const lastVoiceBooking = useRef<LibraryBooking | undefined>(undefined);
  const timeline = useTimeline();
  const currentCalendar = useRef(timeline);
  useLayoutEffect(() => { currentCalendar.current = timeline; }, [timeline]);
  const voiceSaved = useRef(new Map<AgentCard, CardResolutionState>());
  const {
    hydrated, agentOpen, openAgent, closeAgent, agentSeed, widgets, joined, submitted, studySessions, reminders,
    personalEvents, bookings, cancelledBookings, eventApplications, goals, preferences, setWidgets, showToast, saveEntry,
  } = app;
  const eventDecisions = useDecisions();
  const campus = useCampus();
  const desktop = useMediaQuery("(min-width: 1024px)");
  const autoFocusComposer = useMediaQuery(COMPOSER_AUTOFOCUS);
  const reduceMotion = useReducedMotion();

  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const welcomeState = useSyncExternalStore(subscribeOnboarding, () => readWelcomeBriefing(), () => "none" as const);
  const welcomeAttempt = useRef(false);
  const deliveryAttempts = useRef(new Set<string>());
  const notices = useScenarioNotices();
  const deliveredText = useStored(PROACTIVE_CHAT_KEY);
  const profileText = useStored(AGENT_PROFILE_KEY);
  const agentProfile = useMemo(() => parseAgentProfile(profileText), [profileText]);
  const [profileOpen, setProfileOpen] = useState(false);
  const dismissedText = useStored(PROACTIVE_DISMISSED_KEY);
  const [hiddenDeadlineKeys, setHiddenDeadlineKeys] = useState<string[]>([]);
  const quickTasks = useRef<HTMLDivElement>(null);
  const [activeConv, setActiveConv] = useState<ConversationRecord>(() => createConversation(STUDENT.id));
  const [restoredIds, setRestoredIds] = useState<Set<string>>(() => new Set());
  const [showTeams,setShowTeams] = useState(false);
  const {workspace, setWorkspace, remote: temporaryGroups} = useTeamSession();
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const pathname = usePathname() ?? "/";
  const [layoutMode, setLayoutMode] = useState<AssistantLayoutMode>(pathname === "/" || pathname === "/today" ? "fullscreen" : "side");
  const [todayFullscreen, setTodayFullscreen] = useState(false);
  // the campus tool shown as a page beside the chat (wide screens only), and the task each tool keeps per conversation
  const [toolPage, setToolPage] = useState<ToolPageState | null>(null);
  const [chatHidden, setChatHidden] = useState(false);
  const toolPageRef = useRef(toolPage);
  useLayoutEffect(() => { toolPageRef.current = toolPage; }, [toolPage]);
  const openToolRef = useRef<((section: HubSection, focus?: string, from?: ToolPageState, walk?: { to: string; from?: string }) => void) | null>(null);
  // kept for the browser session like the tasks themselves, so a reload does not list them under Resume tasks
  const [toolTasks, setToolTasks] = useState<Record<string, string>>(() => {
    try { return JSON.parse(window.sessionStorage.getItem("compass:tool-page-tasks") ?? "{}") ?? {}; } catch { return {}; }
  });
  useEffect(() => {
    try { window.sessionStorage.setItem("compass:tool-page-tasks", JSON.stringify(toolTasks)); } catch {}
  }, [toolTasks]);
  // the open tool page survives a reload too; its task is only reused when the same conversation comes back
  const toolPageRestored = useRef(false);
  useEffect(() => {
    if (!historyReady) return;
    try {
      if (toolPageRestored.current) {
        if (toolPage) window.sessionStorage.setItem("compass:tool-page", JSON.stringify({ section: toolPage.section, conversationId: toolPage.conversationId, taskId: toolPage.taskId, focus: toolPage.focus, walk: toolPage.walk }));
        else window.sessionStorage.removeItem("compass:tool-page");
        return;
      }
      toolPageRestored.current = true;
      const saved = JSON.parse(window.sessionStorage.getItem("compass:tool-page") ?? "null") as ToolPageState | null;
      if (!saved || !SECTIONS.some((s) => s.id === saved.section)) return;
      const same = saved.conversationId === activeConv.id;
      queueMicrotask(() => setToolPage({ section: saved.section, focus: saved.focus, walk: saved.walk, conversationId: activeConv.id, taskId: same ? saved.taskId : undefined }));
    } catch {}
  }, [historyReady, toolPage, activeConv.id]);
  const todayWindow = useRef<HTMLDialogElement>(null);
  const todaySlot = useRef<HTMLElement>(null);
  const todayAnimation = useRef<Animation | null>(null);
  const todayStartRect = useRef<DOMRect | null>(null);
  const todayBackdropAnimation = useRef<Animation | null>(null);
  // Keep one mounted window. Native modal top layer avoids clipping by the Today grid.
  useLayoutEffect(() => {
    const el = todayWindow.current;
    const slot = todaySlot.current;
    if (!inline || !el || !slot) return;
    const from = todayStartRect.current ?? el.getBoundingClientRect();
    todayStartRect.current = null;
    todayAnimation.current?.cancel();
    todayBackdropAnimation.current?.cancel();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const geometry = (r: {left:number; top:number; width:number; height:number}) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const slotRect = slot.getBoundingClientRect();
    const target = todayFullscreen ? { left: 12, top: 12, width: window.innerWidth - 24, height: window.innerHeight - 24 } : { left: slotRect.left + slot.clientLeft, top: slotRect.top + slot.clientTop, width: slot.clientWidth, height: slot.clientHeight };
    if (todayFullscreen && !el.open) el.showModal();
    if (!el.open) return;
    Object.assign(el.style, { position: "fixed", inset: "auto", margin: "0", maxWidth: "none", maxHeight: "none", ...geometry(target) });
    const finish = () => {
      if (!todayFullscreen && el.open) {
        el.close();
        for (const name of ["inset", "left", "top", "height"]) el.style.removeProperty(name);
        Object.assign(el.style, { position: "relative", margin: "0", width: "100%", maxWidth: "none", maxHeight: "none" });
      }
    };
    // Fade the scrim earlier than the window settles, so the final modal close has no brightness jump.
    const backdropColor = todayFullscreen ? "rgb(0 0 0 / 0.16)" : "transparent";
    el.style.setProperty("--today-scrim", backdropColor);
    if (reduce) { finish(); return; }
    const backdropAnimation = el.animate(
      [{ backgroundColor: todayFullscreen ? "transparent" : "rgb(0 0 0 / 0.16)" }, { backgroundColor: backdropColor }],
      { pseudoElement: "::backdrop", duration: todayFullscreen ? 280 : 300, easing: "ease-out", fill: "forwards" },
    );
    todayBackdropAnimation.current = backdropAnimation;
    const animation = el.animate([geometry(from), geometry(target)], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
    todayAnimation.current = animation;
    animation.onfinish = finish;
    return () => { animation.onfinish = null; animation.cancel(); backdropAnimation.cancel(); };
  }, [inline, todayFullscreen]);
  useEffect(() => {
    if (!inline || !todayFullscreen) return;
    const resize = () => {
      const el = todayWindow.current;
      if (!el?.open) return;
      todayAnimation.current?.finish();
      Object.assign(el.style, { width: `${window.innerWidth - 24}px`, height: `${window.innerHeight - 24}px` });
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [inline, todayFullscreen]);
  const isInline = inline && !todayFullscreen;
  const isOpen = agentOpen || inline;
  const mobileHistory = !desktop && isOpen;
  const historyRootRef = useRef<HTMLDivElement>(null);
  const historyMotion = useMobileHistorySwipe(historyRootRef, mobileHistory, historyOpen, setHistoryOpen, isInline);
  const wasMobileHistoryOpen = useRef(false);
  useEffect(() => {
    if (!mobileHistory) { wasMobileHistoryOpen.current = false; return; }
    const shouldFocus = historyOpen || wasMobileHistoryOpen.current;
    wasMobileHistoryOpen.current = historyOpen;
    if (!shouldFocus) return;
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        const label = historyOpen ? "Close conversation history" : "Toggle conversation history";
        historyRootRef.current?.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.focus({ preventScroll: true });
      });
    });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(secondFrame); };
  }, [mobileHistory, historyOpen, isInline]);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => { const clear = () => { clearMailTasks(); clearWorkspaceTasks(); }; window.addEventListener("compass:reset", clear); return () => window.removeEventListener("compass:reset", clear); }, []);
  const searchStr = useSyncExternalStore(subscribeLocationSearch, readLocationSearch, serverLocationSearch);
  const hubSection = pathname === "/hub" ? new URLSearchParams(searchStr).get("section") : null;
  const [prefillHint, setPrefillHint] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [input, setInput] = useState("");
  const [replyDraft, setReplyDraft] = useState<{ conversationId: string; reference: ReplyReference } | null>(null);
  type Attachment = { file: File; owner: string; url?: string; document?: { text: string; truncated: boolean } };
  const [pendingFile, setPendingFile] = useState<Attachment | null>(null);
  const picture = pendingFile?.owner === activeConv.id ? pendingFile : null;
  const reading = !!picture && !picture.url && !picture.document;
  const [pictureError, setPictureError] = useState<string | null>(null);
  useEffect(() => {
    const url = pendingFile?.url;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [pendingFile]);
  const [running, setRunning] = useState(false);
  const [liveConversationId, setLiveConversationId] = useState<string | null>(null);
  const [voiceMinimized, setVoiceMinimized] = useState(false);
  const previousSaved = useRef<typeof timeline | null>(null);
  useEffect(() => {
    const previous = previousSaved.current;
    const saved = timeline.filter(i => i.saved);
    previousSaved.current = hydrated && isOpen ? saved : null;
    if (!previous || !isOpen || !hydrated) return;
    const changed = saved.find(i => !previous.some(old => old.id === i.id && old.start === i.start && old.end === i.end && old.title === i.title))
      ?? previous.find(i => !saved.some(next => next.id === i.id));
    if (!changed) return;
    queueMicrotask(() => {
      openToolRef.current?.("timetable", "calendar:" + changed.date);
      setChatHidden(false);
      if (liveConversationId) setVoiceMinimized(true);
    });
  }, [timeline, hydrated, isOpen, liveConversationId]);
  const voiceArtifactsRef = useRef<{ pending: { cards: AgentCard[]; tools: ChatToolRow[] }; byTurn: { cards: AgentCard[]; tools: ChatToolRow[] }[] }>({ pending: { cards: [], tools: [] }, byTurn: [] });
  const [voiceEvent, setVoiceEvent] = useState<Extract<AgentCard, { kind: "event" }>>();
  const [callTranscript, setCallTranscript] = useState<HTMLDivElement | null>(null);
  const [toolCallBar, setToolCallBar] = useState<HTMLDivElement | null>(null);
  const [callBar, setCallBar] = useState<HTMLDivElement | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [callAudio, setCallAudio] = useState<AudioContext | null>(null);
  useEffect(() => () => {
    if (callAudio && callAudio.state !== "closed") void callAudio.close().catch(() => {});
  }, [callAudio]);
  const { tour, control: tourControl, dismiss: dismissTour, previewInCall } = useLiveTour(() => {
    setVoiceMinimized(true);
    setChatHidden(false);
    setHistoryOpen(false);
  });
  const [voiceQuestion, setVoiceQuestion] = useState<{ id: string; flow: GuidedQuestionFlow; model?: ReturnType<typeof makeModelGuidedRequest>; guided?: GuidedCommunication } | null>(null);
  const voiceQuestionRef = useRef(voiceQuestion);
  useEffect(() => { voiceQuestionRef.current = voiceQuestion; }, [voiceQuestion]);

  const [feedbackPending, setFeedbackPending] = useState(false);
  const automaticFeedback = useSyncExternalStore(subscribeAutomaticReactionFollowUps, readAutomaticReactionFollowUps, serverAutomaticReactionFollowUps);
  const [editingMsgId, setEditingMsgId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [copyStatusText, setCopyStatusText] = useState("");
  const lastCopyAnnounce = useRef("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [meter, setMeter] = useState<AnalyserNode | null>(null);
  const [dictationState, setDictation] = useState<DictationState>("idle");
  const supportsRecorder = useSyncExternalStore(noSpeechSubscription, browserHasAudioRecording, serverHasAudioRecording);
  const [dictationMessage, setDictationMessage] = useState<string | null>(null);
  // "Transcript added" and "No speech detected" are short notes, not a label that stays on screen
  useEffect(() => {
    if (!dictationMessage) return;
    const timer = setTimeout(() => setDictationMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [dictationMessage]);
  const [dictationError, setDictationError] = useState<string | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState<"checking" | "ready" | "missing">("checking");
  const [serverModel, setServerModel] = useState<string | null>(null);
  const [model, setModel] = useState<SelectableGeminiModel | "">("gemini-2.5-flash");
  const [mode, setMode] = useState<"gemini" | "demo">("demo");
  // Voice transcription is API-only. Never fall back to browser speech recognition.
  const useRecorder = supportsRecorder && geminiConfigured === "ready";
  const dictation = (useRecorder || dictationState !== "idle") ? dictationState : "unsupported";
  const dictationBusy = dictation === "starting" || dictation === "listening" || dictation === "stopping";
  const showDictationStatus = Boolean(dictationError || dictationBusy || dictationMessage);
  const dictationStatus = dictationError ?? (
    dictation === "starting" ? "Starting mic..."
      : dictation === "listening" ? "Listening..."
      : dictation === "stopping" ? "Transcribing..."
      : dictationMessage ?? (dictation === "unsupported" && geminiConfigured !== "checking" ? "Voice input unavailable" : "")
  );

  const abort = useRef<AbortController | null>(null);
  const feedbackTask = useRef<{ controller: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const speech = useRef<DictationSession | null>(null);
  const speechHasFinal = useRef(false);
  const speechHadError = useRef(false);
  const speechStopWatchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messageInput = useRef<HTMLTextAreaElement>(null);
  const idRef = useRef(0);
  const scroller = useRef<HTMLDivElement>(null);
  const toolReturn = useRef<ChatToolReturn | null>(null);
  const returningFromTool = useRef(false);
  const messagesContent = useRef<HTMLDivElement>(null);
  const lastScrollTop = useRef(0);
  const nearBottomRef = useRef(true);
  // Set for each new prompt: following stops when the start of the newest reply reaches the top of the chat.
  const followCapRef = useRef(false);
  const mountedScroller = useRef<HTMLDivElement | null>(null);
  const followFrame = useRef<number | null>(null);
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
  const replyReference = replyDraft?.conversationId === activeConv.id ? replyDraft.reference : undefined;
  const currentScheduleStamp = useMemo(
    () =>
      computeScheduleStamp({
        classes: campus.data.classes,
        assignments: campus.data.assignments,
        submitted,
        studySessions,
        personalEvents,
        bookings,
        cancelledBookings,
        asOf: campus.snapshot?.asOf,
      }),
    [campus.data.classes, campus.data.assignments, campus.snapshot?.asOf, submitted, studySessions, personalEvents, bookings, cancelledBookings],
  );

  // Hydrate persisted conversation history and layout mode once on mount
  useEffect(() => {
    let active = true;
    chatHistoryStore.loadAll(STUDENT.id).then((res) => {
      if (!active) return;
      setHistoryReady(true);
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
        idRef.current = maxConversationMessageId(selected);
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
        return chatHistoryStore.saveConversation(conv).then((res) => {
          if (!res.ok && res.warning) setStorageNotice(res.warning);
          return res.ok;
        });
      }
    }
  }, []);

  // Bind the continuation to a particular question. A new turn or chat supersedes it.
  const pendingRead = useRef<{ chat:string; user:number; system:SystemId; first:boolean; baseline?:string } | null>(null);
  const previousCampus = useRef(campus);
  const resumedBatch = useRef<{id:number; changes:Set<string>} | null>(null);
  useEffect(() => {
    const before = previousCampus.current;
    previousCampus.current = campus;
    const conversation = activeConvRef.current;
    const messages = conversation.messages;
    const user = [...messages].reverse().find(m => m.role === "user");
    if (!user || !isOpen || user.id <= (conversation.memoryClearedThroughId ?? 0)) {
      pendingRead.current = null;
      return;
    }
    const answer = messages.find(m => m.id > user.id && m.role === "agent");
    if (!answer || answer.role !== "agent" || running || !answer.done || user.attachmentMeta) return;
    const sources = requiredServices(user.text, answer.tools.map(t => t.tool), answer.cards.map(c => c.kind));
    const turns = messages.filter(m => m.role === "user" && m.id < user.id && m.id > (conversation.memoryClearedThroughId ?? 0)).slice(-6);
    for (const system of sources) {
      const first = before.hydrated && !before.connections[system] && !!campus.connections[system];
      if (first || campus.failed.some(f => f.system === system)) {
        if (!first && pendingRead.current?.user === user.id && pendingRead.current.chat === conversation.id) break;
        const baseline = campus.snapshot && readAfterSync(system, user.text, campus.data, campus.snapshot, submitted, turns)?.text;
        pendingRead.current = {baseline:baseline ?? undefined, chat:conversation.id, user:user.id, system, first};
        break;
      }
    }
    const pending = pendingRead.current;
    if (!pending) return;
    const {system} = pending;
    if (pending.chat !== conversation.id || pending.user !== user.id || !campus.connections[system]) {
      pendingRead.current = null;
      return;
    }
    if (campus.syncing || !campus.snapshot?.fetchedAt[system] || campus.failed.some(f => f.system === system)) return;
    pendingRead.current = null;
    const read = readAfterSync(system, user.text, campus.data, campus.snapshot, submitted, turns);
    if (!read || (!pending.first && read.text === (pending.baseline ?? answer.text))) return;
    const zh = /[\u3400-\u9fff]/.test(user.text);
    const prefix = zh ? "已更新" : "Records updated";
    const text = prefix + "\n\n" + read.text;
    if (messages.at(-1)?.text === text) return;
    const now = new Date().toISOString();
    const followUp: PersistedAgentMessage = {
      id: ++idRef.current, role:"agent", createdAt:now, status:"complete", done:true, mode:"demo", text,
      snapshotStamp:currentScheduleStamp, plan:[], step:0, cards:read.card ? [read.card] : [],
      tools:[{id:"sync-" + user.id, tool:read.tool, input:"Synced campus records", status:"done", output:"Checked updated records"}],
    };
    // Follow a continuation only while the student is reading the affected answer.
    const viewport = scroller.current?.getBoundingClientRect();
    const previous = scroller.current?.querySelector("[data-latest-agent-response]")?.getBoundingClientRect();
    if (viewport && previous && previous.top < viewport.bottom && previous.bottom > viewport.top) {
      nearBottomRef.current = true;
      followCapRef.current = true;
    }
    resumedBatch.current = {id:followUp.id, changes:new Set(campus.changes.filter(c => c.system === system).map(c => c.id))};
    commitConversation({...conversation, updatedAt:now, messages:[...messages,followUp]}, true);
  }, [campus, activeConv, running, submitted, isOpen, currentScheduleStamp, commitConversation]);

  const cancelReactionFeedback = useCallback(() => {
    const task = feedbackTask.current;
    if (task) {
      clearTimeout(task.timer);
      task.controller.abort();
      feedbackTask.current = null;
    }
    setFeedbackPending(false);
  }, []);

  // Cleanup runs when user intent or the active surface changes, including
  // programmatic input, attachments and model switches. Never replay on hydration.
  useLayoutEffect(() => () => cancelReactionFeedback(), [
    cancelReactionFeedback, activeConv.id, input, replyDraft, picture, running,
    isOpen, mode, model, geminiConfigured, dictationBusy, editingMsgId, historyOpen, pathname, automaticFeedback, liveConversationId,
  ]);

  const selectReply = useCallback((id: number, segment?: number) => {
    if (running || picture) return;
    cancelReactionFeedback();
    const current = activeConvRef.current;
    const reference = makeReplyReference(current.messages, id, segment);
    if (!reference) return;
    setReplyDraft({ conversationId: current.id, reference });
    focusDesktopComposer(messageInput.current);
  }, [running, picture, cancelReactionFeedback]);

  const reactToMessage = useCallback((id: number, emoji: MessageReaction, segment?: number) => {
    if (running || abort.current) return;
    cancelReactionFeedback();
    const current = activeConvRef.current;
    const messages = toggleMessageReaction(current.messages, id, emoji, undefined, segment);
    if (messages.every((m, index) => m === current.messages[index])) return;
    commitConversation({ ...current, messages, updatedAt: new Date().toISOString() }, true);
    if (!automaticFeedback || liveConversationId || id <= (current.memoryClearedThroughId ?? 0) || current.temporary || !isOpen || mode !== "gemini" || geminiConfigured !== "ready" ||
        input.trim() || picture || replyDraft || dictationBusy || editingMsgId !== null || historyOpen) return;
    const feedback = findActiveFeedback(messages, id, emoji, segment);
    if (!feedback) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const live = activeConvRef.current;
      if (controller.signal.aborted || abort.current || live.id !== current.id || live.temporary ||
          messageInput.current?.value.trim() || live.messages.at(-1)?.id !== id) return;
      const marked = markFeedbackAttempted(live.messages, feedback);
      if (!marked) return;
      // Persist the once-per-turn marker before the request, including silent outcomes.
      commitConversation({ ...live, messages: marked, updatedAt: new Date().toISOString() }, true);
      setFeedbackPending(true);
      try {
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json" },
          redirect: "error", body: modelJSON({ kind: "reaction-feedback", model: model || undefined, feedback }),
          signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) return;
        const data: unknown = await response.json();
        const rawText = data && typeof data === "object" && "text" in data ? data.text : undefined;
        const decision = sanitizeFeedbackDecision({ decision: "reply", text: rawText });
        if (!decision?.text || controller.signal.aborted || abort.current || feedbackTask.current?.controller !== controller) return;
        const latest = activeConvRef.current;
        const source = latest.messages.at(-1);
        if (latest.id !== current.id || latest.temporary || source?.role !== "agent" || source.id !== id ||
            !source.feedbackAttempted || messageInput.current?.value.trim()) return;
        const currentReaction = segment === undefined ? source.reaction : source.segments?.[segment]?.reaction;
        if (currentReaction !== feedback.emoji) return;
        const now = new Date().toISOString();
        const followUp: PersistedAgentMessage = {
          id: ++idRef.current, role: "agent", text: decision.text, createdAt: now,
          done: true, status: "complete", mode: "gemini", plan: [], step: 0, tools: [], cards: [],
          reactionFollowUp: { target: feedback.target, emoji: feedback.emoji },
        };
        commitConversation({ ...latest, messages: [...latest.messages, followUp], updatedAt: now }, true);
      } catch {
        // Optional feedback must never interrupt the student's conversation.
      } finally {
        if (feedbackTask.current?.controller === controller) {
          feedbackTask.current = null;
          setFeedbackPending(false);
        }
      }
    }, 1200);
    feedbackTask.current = { controller, timer };
  }, [running, cancelReactionFeedback, commitConversation, isOpen, mode, geminiConfigured, input, picture, replyDraft, dictationBusy, editingMsgId, historyOpen, model, automaticFeedback, liveConversationId]);

  const jumpToMessage = useCallback((id: number, segment?: number) => {
    const el = scroller.current;
    const target = el?.querySelector<HTMLElement>(segment === undefined ? `[data-chat-message-id="${id}"]` : `[data-chat-segment-id="${id}:${segment}"]`);
    if (!el || !target) return;
    nearBottomRef.current = false;
    target.focus({ preventScroll: true });
    const box = target.getBoundingClientRect();
    el.scrollTo({
      top: el.scrollTop + box.top - el.getBoundingClientRect().top - el.clientTop - (el.clientHeight - box.height) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, []);

  useEffect(() => {
    const onReset = () => {
      welcomeAttempt.current = false;
      deliveryAttempts.current.clear();
      cancelReactionFeedback();
      setReplyDraft(null);
      abort.current?.abort();
      setRunning(false);
      setEditingMsgId(null);
      setLayoutMode("side");
      setHistoryOpen(false);
      setSessionNotice(null);
      setStorageNotice(null);
      setConversations([]);
      setLiveConversationId(null);
      setCallAudio(null);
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
  }, [cancelReactionFeedback]);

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
    setDictation("idle");
  }, []);

  // Release mic when panel closes
  useEffect(() => {
    if (!isOpen) {
      speech.current?.cancel();
      speech.current = null;
      if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
      speechStopWatchdog.current = null;
      let active = true;
      queueMicrotask(() => {
        if (!active) return;
        setLiveConversationId(null);
        setCallAudio(null);
        setDictation("idle");
        setDictationError(null);
        setDictationMessage(null);
      });
      return () => { active = false; };
    }
  }, [isOpen]);

  // Auto-grow composer textarea
  useEffect(() => {
    const el = messageInput.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input, agentOpen, isInline]);

  const toggleDictation = () => {
    if (dictation === "starting" || dictation === "listening") {
      const session = speech.current;
      if (!session) return;
      setDictation("stopping");
      speechStopWatchdog.current = setTimeout(() => {
        if (speech.current !== session) return;
        cancelDictation();
        setDictationError("Voice transcription timed out. Try again.");
        focusDesktopComposer(messageInput.current);
      }, 40_000);
      session.stop();
      return;
    }
    if (dictation !== "idle" || running) return;
    if (!useRecorder) {
      setDictationError("Voice input unavailable");
      return;
    }

    setDictationMessage(null);
    setDictationError(null);
    speechHasFinal.current = false;
    speechHadError.current = false;
    setDictation("starting");
    let session: DictationSession;
    try {
      const callbacks = {
        onMeter: setMeter,
        onStart: () => setDictation((current) => current === "stopping" ? current : "listening"),
        onFinal: (spoken: string) => {
          speechHasFinal.current = true;
          setInput((current) => appendTranscript(current, spoken));
          setDictationMessage("Transcript added");
        },
        onError: (message: string) => {
          speechHadError.current = true;
          setDictationError(message);
        },
        onEnd: () => {
          if (speech.current !== session) return;
          speech.current = null;
          if (speechStopWatchdog.current) clearTimeout(speechStopWatchdog.current);
          speechStopWatchdog.current = null;
          setDictation("idle");
          if (!speechHasFinal.current && !speechHadError.current) {
            setDictationMessage("No speech detected");
          }
          focusDesktopComposer(messageInput.current);
        },
      };
      session = createAudioRecorderSession(callbacks, { model: model || undefined, onAutoStop: () => setDictation("stopping") });
    } catch {
      setDictation("idle");
      setDictationError("Could not start voice input. Try again.");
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
    guidedCompletion?: { request: GuidedCommunication; answers: GuidedAnswer[] },
    modelContinuation?: string,
    quotedMessage?: ReplyReference,
    documentData?: Attachment["document"],
  ) => {
    const text = rawPrompt.trim();
    if (!text) return;
    cancelReactionFeedback();

    setHelpOpen(false);
    cancelDictation();
    setDictationMessage(null);
    setDictationError(null);
    setEditingMsgId(null);
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    toolReturn.current = null;
    returningFromTool.current = false;
    nearBottomRef.current = true;
    followCapRef.current = true;
    setShowJumpLatest(false);

    const attachmentMeta = attachFile
      ? { kind: documentData ? "document" as const : "image" as const, name: attachFile.name.slice(0, 60) || "picture", sizeBytes: attachFile.size }
      : undefined;
    const attachment = attachmentMeta && !documentData ? { kind: "image" as const, name: attachmentMeta.name } : undefined;

    const uid = ++idRef.current;
    const aid = ++idRef.current;
    const nowIso = new Date().toISOString();
    const interactions = buildDirectedReplyContext(targetConv.messages, quotedMessage, targetConv.memoryClearedThroughId);
    const reply = interactions?.reply;
    const latest = targetConv.messages.at(-1);
    const hasPendingQuestions = latest?.role === "agent" && latest.cards.some(c => c.kind === "guided-questions" || c.kind === "model-questions");
    const socialEligible = !reply && !attachFile && !guidedCompletion && !modelContinuation && !hasPendingQuestions && isSocialReactionCandidate(text);
    const mailTask = !reply && !attachFile && !guidedCompletion && !modelContinuation && isMailEditRequest(text) && window.location.pathname === "/mail" ? getMailTask(new URLSearchParams(window.location.search).get("task")) : null;
    const inlineTool = [...targetConv.messages].reverse().flatMap(message => message.role === "agent" ? message.cards.filter(card => card.kind === "tool") : [])[0];
    const inlineTaskIds = targetConv.messages.flatMap(message => message.role === "agent" ? message.cards.flatMap(card => card.kind === "tool" && card.taskId ? [card.taskId] : []) : []);
    const recentInlineTask = inlineTool?.taskId ? getTaskSnapshot().find(task => task.conversationId === targetConv.id && inlineTaskIds.includes(task.id)) : null;
    // a page open beside the chat is what the student is looking at, so it wins over an older card in the conversation
    const openPage = toolPageRef.current;
    const taskId = window.location.pathname === "/workspace" ? new URLSearchParams(window.location.search).get("task") : openPage?.conversationId === targetConv.id ? openPage.taskId ?? null : recentInlineTask?.id ?? null;
    const workspace = !reply && !attachFile && !guidedCompletion && !modelContinuation ? getWorkspaceTask(taskId) : null;
    const repairTask = workspace?.kind === "aska" && isRepairEditRequest(text) ? workspace : null;
    const paymentAction = workspace?.kind === "finance" && /^(?:please\s+)?(?:pay|make (?:a |the )?payment|submit payment|confirm payment|transfer)\b/i.test(text);
    const contextReply = workspaceContextReply(workspace, targetConv.id, text, { ...campus.data, submitted });
    const lookup = !reply && !attachFile && !modelContinuation && needsCampusLookup(text);
    const guidedRequest = !lookup && !isSyncReviewPrompt(text) && !reply && !contextReply && !repairTask && !paymentAction && !mailTask && !attachFile && !guidedCompletion && !modelContinuation ? prepareGuidedCommunication(text) : null;
    const eventListing = !reply && !attachFile && !modelContinuation && (isUpcomingCampusEventsQuery(text) || isEventStatusQuestion(text));
    const dueToday = !reply && !attachFile && !modelContinuation && isDueTodayQuery(text);
    const localGuided = Boolean(contextReply || repairTask || paymentAction || mailTask || guidedRequest || guidedCompletion || lookup || eventListing || dueToday);
    const effectiveMode = mailTask && hasMailTaskConsent(mailTask.id) && geminiConfigured === "ready" && mode === "gemini" ? "gemini" : localGuided ? "demo" : forcedMode ?? (mode === "gemini" && geminiConfigured === "ready" ? "gemini" : "demo");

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
      assignments: baseCtx.assignments ?? [],
      submitted: baseCtx.submitted,
      studySessions: baseCtx.studySessions,
      personalEvents: baseCtx.personalEvents ?? [],
      bookings: baseCtx.library?.bookings ?? [],
      cancelledBookings: baseCtx.library?.cancelledBookings ?? [],
      asOf: baseCtx.campus?.asOf,
    });

    // Resolve an explicit reply using the conversation as it stood at the target, not an unrelated newer topic.
    const replyIndex = reply ? targetConv.messages.findIndex(m => m.id === reply.messageId) : -1;
    const turnMemory = replyIndex >= 0
      ? rebuildMemoryForMessages(targetConv.messages.slice(0, replyIndex + 1).filter(m => m.id > (targetConv.memoryClearedThroughId ?? 0)), STUDENT.id, currentStamp, baseCtx.assignments)
      : targetConv.memory;
    const scopedMemory = bindConversationMemory(turnMemory, STUDENT.id, targetConv.id, Boolean(targetConv.temporary));
    const resolution = resolveContextualTurn(text, scopedMemory, {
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
      text: attachmentMeta ? `${text}\n\n${documentData ? "File" : "Picture"}: ${attachmentMeta.name}` : text,
      createdAt: nowIso,
      ...(attachmentMeta ? { attachmentMeta } : {}),
      ...(reply ? { replyTo: reply } : {}),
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
      memory: reply || socialEligible ? targetConv.memory : resolution.nextMemory,
    };
    commitConversation(workingConv, true);
    setRunning(true);

    const patchCurrentAgent = (fn: (m: PersistedAgentMessage) => PersistedAgentMessage) => {
      currentAgent = fn(currentAgent);
      const snapshotAgent = currentAgent;
      if (activeConvRef.current.id !== workingConv.id || (abort.current !== ac && abort.current !== null)) return;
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
    let agentReaction: MessageReaction | undefined;
    let messageSegments: string[] | undefined;
    let directedReply: ReplyReference | undefined;
    const streamedCards: AgentCard[] = [];
    // Coalesce frequent cumulative text snapshots without delaying the first word,
    // tool states, cards, completion or a stopped response.
    let textTimer: ReturnType<typeof setTimeout> | null = null;
    const flushText = () => {
      if (textTimer !== null) { clearTimeout(textTimer); textTimer = null; }
      if (currentAgent.text !== streamedText) patchCurrentAgent(m => ({ ...m, text: streamedText }));
    };
    const queueText = () => {
      if (!currentAgent.text) { flushText(); return; }
      if (textTimer === null && streamedText !== currentAgent.text) textTimer = setTimeout(flushText, 36);
    };

    const consume = async (generator: AsyncGenerator<AgentEvent>, prefix = "") => {
      for await (const ev of generator) {
        if (ac.signal.aborted) break;
        if (ev.type !== "text") flushText();
        switch (ev.type) {
          case "reset":
            // A model retry must not keep a proposal from the failed attempt.
            streamedCards.length = 0;
            streamedText = "";
            patchCurrentAgent(m => ({ ...m, tools: [], cards: [], text: "", step: 0 }));
            break;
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
            queueText();
            break;
          case "card":
            streamedCards.push(ev.card);
            if (ev.card.kind === "layout") setWidgets(ev.card.after);
            if (ev.card.kind === "room" && ev.card.navigate) {
              const dest = ev.card.room.code || ev.card.place.id;
              openToolRef.current?.("map", dest, undefined, { to: dest, from: ev.card.from });
            }
            patchCurrentAgent((m) => ({ ...m, cards: [...m.cards, ev.card] }));
            break;
          case "directed-reply":
            if (!streamedCards.length) directedReply = ev.reference;
            break;
          case "message-segments":
            if (!streamedCards.length) messageSegments = ev.segments;
            break;
          case "social-reaction":
            if (socialEligible && !streamedCards.length && !currentAgent.tools.length) agentReaction = ev.emoji;
            break;
          case "done":
            patchCurrentAgent((m) => ({ ...m, done: true, step: m.plan.length }));
            break;
        }
      }
    };

    const contextualPrompt = modelContinuation ?? (reply || socialEligible ? text : resolution.resolvedPrompt || text);
    const ctx: AgentContext = {
      ...baseCtx,
      memory: socialEligible ? targetConv.memory : resolution.nextMemory,
      memoryScope: { conversationId: targetConv.id, temporary: Boolean(targetConv.temporary) },
      intentOverride: socialEligible ? undefined : resolution.intentOverride,
      gapOverrides: resolution.gapOverrides,
      simulationParams: resolution.simulationParams,
      clarification: resolution.clarification,
      selectedGapOption: resolution.selectedGapOption,
      contextNotes: resolution.contextNotes,
    };

    let completedTextModel = false;
    let finalStatus: "complete" | "stopped" | "error" = "complete";
    let finalError: string | undefined;
    let answeredReply = false;

    try {
      try {
        const previous = targetConv.messages.at(-1);
        const cancel = previous?.role === "agent" && previous.cards.some(c => c.kind === "model-questions" || c.kind === "guided-questions") && cancelsQuestions(text);
        const unavailable = !attachFile && !modelContinuation && officialRequest(text);
        // A sync may invalidate cached answers. Keep only the student's question
        // parameters within this conversation and resolve them on the visible data.
        const serviceLookup = !dueToday && lookupService(text);
        const facts = !cancel && !unavailable && !attachFile && !guidedCompletion && !modelContinuation && !mailTask && !repairTask
          ? (process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" ? placeLocation(text) : undefined)
            ?? academicAnswer(text, campus.data, submitted, targetConv.messages.filter(m =>
              m.role === "user" && m.id > (targetConv.memoryClearedThroughId ?? 0)).slice(-6))
            ?? (serviceLookup && readAfterSync(serviceLookup, text, campus.data, campus.snapshot, submitted, []))
          : undefined;
        if (documentData) {
          const response = await fetch("/api/agent", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind: "document", prompt: text, model, ...documentData }),
            signal: ac.signal,
          });
          if (!response.ok) throw Error("Unable to read the file. Attach it again and retry.");
          const result = await response.json();
          if (typeof result.text !== "string" || !result.text.trim()) throw Error("No answer. Attach the file again.");
          streamedText = result.text;
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (facts) {
          streamedText = facts.text;
          if (facts.card) streamedCards.push(facts.card);
          const row: ChatToolRow = facts.tool === "find_demo_room" && (facts.card?.kind === "room" || facts.card?.kind === "destination")
            ? { id: "place-" + aid, tool: facts.tool, input: facts.card.place.name, status: "done", output: "Found in the campus directory" }
            : { id: "academic-" + aid, tool: facts.tool, input: "Current campus records", status: "done", output: "Checked the same records shown on the page" };
          patchCurrentAgent(m => ({ ...m, tools: [row], text: facts.text, cards: [...streamedCards], done: true }));
          answeredReply = Boolean(reply);
        } else if (cancel || unavailable) {
          if (unavailable && !cancel) {
            for (const service of declinedServices(text)) {
              if (!campus.connections[service]) campus.decline(service);
            }
          }
          streamedText = cancel ? "Questions cancelled. No action was taken." : unavailable || "";
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (reply && effectiveMode === "demo") {
          streamedText = "Demo mode cannot interpret quoted messages. Switch to an available AI model, or include the subject in your question.";
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (contextReply) {
          streamedText = contextReply;
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (paymentAction) {
          streamedText = "This is a fictional finance workspace. Review your payment schedule and contact the Finance Office for approved payment instructions. No payment was made.";
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (repairTask) {
          streamedText = proposeRepairEdit(repairTask.id, targetConv.id, text);
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (mailTask) {
          streamedText = await requestMailEdit(mailTask.id, targetConv.id, text, ac.signal, effectiveMode === "gemini");
          patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
        } else if (guidedCompletion || guidedRequest) {
          const request = guidedCompletion?.request ?? guidedRequest!;
          const answers = guidedCompletion?.answers ?? [];
          if (!guidedCompletion && request.flow.questions.length) {
            streamedText = request.kind === "aska"
              ? "I can help you prepare an AskA ticket. I need a few details first."
              : "I can help you draft that email. I need a few details first.";
            const card: AgentCard = { kind: "guided-questions", request };
            streamedCards.push(card);
            patchCurrentAgent(m => ({ ...m, text: streamedText, cards: [card], done: true }));
          } else {
            const card = finishGuidedCommunication(request, answers);
            if (!card) throw new Error("Some details could not be validated. Please review your request.");
            streamedText = card.kind === "aska"
              ? "Here is your AskA ticket with the details you provided. Review it before submitting. Nothing has been submitted."
              : "Here is your email draft with the details you provided. Review it before sending. Nothing has been sent.";
            streamedCards.push(card);
            patchCurrentAgent(m => ({ ...m, text: streamedText, cards: [card], done: true }));
          }
        } else if (lookup || eventListing || dueToday || (!reply && !attachFile && /\b(road ?block|road closure|construction|detour)\b/i.test(text))) {
          await consume(runAgent(text, { ...ctx, intentOverride: undefined }, ac.signal));
        } else if (resolution.intentOverride === "clarify" && !modelContinuation && !reply && !socialEligible) {
          await consume(runAgent(contextualPrompt, { ...ctx, attachment }, ac.signal));
        } else {
          const selectedModel = model === "" ? undefined : model;
          const useGem = effectiveMode === "gemini";
          await consume(
            attachFile && useGem
              ? runPictureCheck(attachFile, ctx, ac.signal, selectedModel)
              : useGem
                ? runGeminiAgent(contextualPrompt, ctx, ac.signal, selectedModel, modelContinuation ?? text, interactions, socialEligible, sanitizeAddressName(studentFirst), agentProfile.name)
                : runAgent(contextualPrompt, { ...ctx, attachment, allowSocialReaction: socialEligible }, ac.signal),
          );
          if (reply && useGem && !ac.signal.aborted) answeredReply = true;
          completedTextModel = useGem && !attachFile;
        }
      } catch (error) {
        if (ac.signal.aborted) {
          finalStatus = "stopped";
        } else if (documentData) {
          throw Error("File analysis failed. Reattach the file to try again.");
        } else if (effectiveMode === "gemini") {
          if (textTimer !== null) { clearTimeout(textTimer); textTimer = null; }
          streamedText = "";
          agentReaction = undefined;
          messageSegments = undefined;
          directedReply = undefined;
          streamedCards.length = 0;
          patchCurrentAgent((m) => ({ ...m, plan: [], step: -1, tools: [], text: "", cards: [], done: false }));
          if (reply) {
            streamedText = "The AI model is unavailable. Demo mode cannot interpret quoted messages. Try again when the model is available.";
            patchCurrentAgent(m => ({ ...m, text: streamedText, done: true }));
          } else await consume(
            runAgent(contextualPrompt, { ...ctx, attachment }, ac.signal),
            `**Offline demo mode:** The AI service is unavailable. This answer uses local demo data.\n\n`,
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
      flushText();
      if (abort.current === ac) {
        setRunning(false);
        abort.current = null;
      }
      const elapsedMs = Math.round(performance.now() - startedAt);
      const currConv = activeConvRef.current;
      if (currConv.id === workingConv.id && currConv.messages.at(-1)?.id === aid) {
        let nextMemory = currConv.memory;
        if (finalStatus === "complete" && !agentReaction && !socialEligible && (!reply || answeredReply)) {
          nextMemory = updateMemoryFromTurn(resolution.nextMemory, {
            userText: text,
            assistantText: streamedText,
            toolFree: completedTextModel && currentAgent.tools.length === 0 && streamedCards.length === 0 && !attachmentMeta,
            intent: resolution.intentOverride,
            cards: streamedCards,
            scheduleStamp: currentStamp,
            assignments: baseCtx.assignments,
          });
        }
        const segments = finalStatus === "complete" && !agentReaction && !streamedCards.length ? sanitizePersistedSegments(messageSegments?.map(text => ({ text })), streamedText) : undefined;
        const finalizedAgent: PersistedAgentMessage = {
          ...currentAgent,
          done: true,
          status: finalStatus,
          ...(segments ? { segments } : {}),
          ...(finalStatus === "complete" && !segments && !agentReaction && !streamedCards.length && directedReply && validateDirectedReply(targetConv.messages, directedReply) ? { directedReply } : {}),
          ...(finalStatus === "complete" && agentReaction && !currentAgent.tools.length && !streamedCards.length ? { agentReaction } : {}),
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
  }, [agentProfile.name, studentFirst, cancelDictation, cancelReactionFeedback, campus, submitted, commitConversation, geminiConfigured, mode, model, serverModel, setWidgets]);

  const run = useCallback(async (prompt: string, includeReply = false) => {
    // Only an explicit composer send can transmit a pending attachment.
    const pic = includeReply ? picture : null;
    if (pic && !pic.url && !pic.document) return;
    if (pic?.document && (mode !== "gemini" || geminiConfigured !== "ready")) {
      setPictureError("File analysis needs an available AI model. Your file has not been sent.");
      return;
    }
    if (pic?.document && prompt.trim().length > 1200) {
      setPictureError("Shorten your question to 1,200 characters.");
      return;
    }
    const text = prompt.trim() || (pic?.document ? "Summarize the key points of this file." : pic ? "Can I go to the event in this picture?" : "");
    if (!text) return;
    const current = activeConvRef.current;
    const reference = includeReply && !pic && replyDraft?.conversationId === current.id ? replyDraft.reference : undefined;
    if (reference && !buildInteractionContext(current.messages, reference)?.reply) {
      setSessionNotice("The quoted message is no longer available. Cancel the reply or select another message.");
      return;
    }
    // "open assignment tab" opens that page, the same as picking it from Campus tools
    const section = !pic && !reference && !running && !liveConversationId ? matchOpenTool(text) : null;
    if (section) {
      setInput("");
      setPrefillHint(null);
      const createdAt = new Date().toISOString();
      const title = SECTIONS.find((s) => s.id === section)!.title;
      commitConversation({
        ...current,
        title: current.titleSource === "auto" && current.messages.length === 0 && !current.branchedFromId ? title : current.title,
        updatedAt: createdAt,
        messages: [...current.messages,
          { id: ++idRef.current, role: "user", text, createdAt },
          { id: ++idRef.current, role: "agent", text: `Opened ${title}.`, plan: [], step: -1, tools: [], cards: [], done: true, status: "complete", mode: "demo", model: "demo", createdAt },
        ],
      }, !current.temporary);
      openToolRef.current?.(section);
      return;
    }
    if (pic) setPendingFile(null);
    setPictureError(null);
    setInput("");
    setPrefillHint(null);
    setSessionNotice(null);
    setReplyDraft(null);
    await executePromptOnConv(current, text, pic?.file, undefined, undefined, undefined, reference, pic?.document);
  }, [executePromptOnConv, mode, geminiConfigured, picture, replyDraft, running, liveConversationId, commitConversation]);

  const attachPicture = useCallback((file: File | null | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) { setPictureError("Attach a PNG, JPEG or WebP picture."); return; }
    if (file.size > 15_000_000) { setPictureError("That picture is over 15 MB. Crop it to the event details."); return; }
    if (replyReference) { setPictureError("Cancel your reply before attaching a photo."); return; }
    setPictureError(null);
    setPendingFile({ file, owner: activeConvRef.current.id, url: URL.createObjectURL(file) });
    focusDesktopComposer(messageInput.current);
  }, [replyReference]);

  async function attachDocument(file: File) {
    if (replyReference) { setPictureError("Cancel your reply before attaching a file."); return; }
    const pending = { file, owner: activeConvRef.current.id };
    setPictureError(null);
    setPendingFile(pending);
    try {
      const document = await readDocument(file);
      setPendingFile(current => current === pending ? { ...pending, document } : current);
      if (activeConvRef.current.id === pending.owner) focusDesktopComposer(messageInput.current);
    } catch (error) {
      setPendingFile(current => current === pending ? null : current);
      if (activeConvRef.current.id === pending.owner)
        setPictureError(error instanceof Error ? error.message : "Unable to read file.");
    }
  }

  // The first-run handoff inserts an assistant message, never a synthetic user prompt.
  useEffect(() => {
    if (welcomeState !== "pending" || welcomeAttempt.current || !hydrated || !historyReady ||
        !campus.hydrated || campus.syncing || !isOpen || running || abort.current ||
        activeConv.temporary || editingMsgId !== null || liveConversationId || dictationBusy || feedbackPending) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || welcomeAttempt.current || abort.current || readWelcomeBriefing() !== "pending") return;
      const current = activeConvRef.current;
      if (current.temporary || current.id !== activeConv.id) return;
      welcomeAttempt.current = true;
      const briefing = buildWelcomeBriefing({
        first: studentFirst, assistantName: agentProfile.name, data: campus.data,
        failed: campus.failed.map(f => f.system),
      });
      const now = new Date().toISOString();
      const message: PersistedAgentMessage = {
        id: ++idRef.current, role: "agent", text: briefing.text, createdAt: now,
        done: true, status: "complete", mode: "demo", model: "Campus briefing",
        plan: [], step: -1, tools: [], cards: [{ kind: "suggest", prompts: briefing.suggestions }],
      };
      const saved = commitConversation({
        ...current, updatedAt: now, title: current.messages.length ? current.title : "Welcome to Compass",
        messages: [...current.messages, message],
      }, true);
      void saved?.then(ok => {
        if (ok && welcomeAttempt.current && readWelcomeBriefing() === "pending") writeWelcomeBriefing("delivered");
      });
    });
    return () => { cancelled = true; };
  }, [welcomeState, hydrated, historyReady, campus, isOpen, running, activeConv.id, activeConv.temporary,
    editingMsgId, liveConversationId, dictationBusy, feedbackPending, studentFirst, agentProfile.name, commitConversation]);

  // Deliver changes into the visible saved chat without submitting a user prompt.
  // Delivery is separate from approving a proposed fix.
  useEffect(() => {
    if (welcomeState === "pending" && !welcomeAttempt.current) return;
    if (!hydrated || !historyReady || !campus.hydrated || !isOpen || running || abort.current ||
        activeConv.temporary || editingMsgId !== null || liveConversationId || dictationBusy || feedbackPending ||
        (agentOpen && agentSeed && agentSeed.nonce !== handled.current)) return;
    const delivered = new Set(parseDelivered(deliveredText));
    for (const key of deliveryAttempts.current) {
      if (delivered.has(key)) deliveryAttempts.current.delete(key);
    }
    const unseen = (key: string) => !delivered.has(key) && !deliveryAttempts.current.has(key);
    const fresh = campus.changes.filter(c => unseen("chg:" + c.id) && !campus.failed.some(f => f.system === c.system));
    const follow = followUps.filter(n => unseen(n.key));
    const outage = campus.failed.find(f => f.system === pendingRead.current?.system)?.error.outageEvent;
    const extra = notices.filter(n => unseen(n.key) && (!outage || n.key !== "outage:" + outage));
    const keys = [...extra.map(n => n.key), ...fresh.map(c => "chg:" + c.id), ...follow.map(n => n.key)];
    if (!keys.length) return;
    const c = ctxRef.current.campus;
    if (!extra.length && !c) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || abort.current || activeConvRef.current.id !== activeConv.id) return;
      const current = activeConvRef.current;
      const proposal = c && campus.snapshot && (fresh.length || follow.length) ? buildProactiveChat({ ...c, changes: fresh }, {
        live: campus.data.live, failed: campus.failed.map(f => f.system),
        plan: { thisWeek: campus.data.classes, assignments: campus.data.assignments, studySessions, personalEvents, bookings, preferences, submitted },
        habits: readHabits(),
      }, campus.snapshot!, follow, campus.pending, parseDismissed(dismissedText)) : null;
      keys.forEach(key => deliveryAttempts.current.add(key));
      const now = new Date().toISOString();
      const message: PersistedAgentMessage = {
        id: ++idRef.current, role: "agent", text: [proposal?.text, ...extra.map(n => n.text)].filter(Boolean).join("\n\n"), createdAt: now, done: true, status: "complete",
        mode: "demo", model: "Compass campus monitor", plan: [], step: -1, tools: proposal && fresh.length ? proposal.reasoning.steps : [],
        cards: proposal && (proposal.proposal.fixes.length || proposal.proposal.ripple?.length) ? [{ kind: "updates", proposal: proposal.proposal }] : [],
      };
      // Keep the answer in view. Only actionable proposals need a second card.
      const last = current.messages.at(-1);
      const batch = resumedBatch.current;
      const merge = last?.role === "agent" && batch?.id === last.id && !extra.length && !follow.length
        && fresh.length && fresh.every(change => batch.changes.has(change.id));
      const actionable = proposal?.proposal.fixes.some(f => f.type !== "acknowledge") || proposal?.proposal.ripple?.length;
      const messages = merge
        ? [...current.messages.slice(0,-1), {...last, cards:actionable ? [...last.cards, ...message.cards] : last.cards}]
        : [...current.messages, message];
      const saved = commitConversation({
        ...current, updatedAt: now, title: current.messages.length ? current.title : "Campus updates",
        messages,
      }, true);
      void saved?.then(ok => {
        if (!ok || !keys.every(key => deliveryAttempts.current.has(key))) return;
        try {
          const prior = parseDelivered(localStorage.getItem(PROACTIVE_CHAT_KEY) ?? "[]");
          localStorage.setItem(PROACTIVE_CHAT_KEY, JSON.stringify([...new Set([...prior, ...keys])].slice(-500)));
          window.dispatchEvent(new Event("compass:scenario-changed"));
        } catch { setStorageNotice("Campus updates could not be marked as delivered in this browser."); }
      });
    });
    return () => { cancelled = true; };
  }, [welcomeState, hydrated, historyReady, campus, isOpen, running, activeConv.id, activeConv.temporary, editingMsgId, liveConversationId, dictationBusy, feedbackPending, agentOpen, agentSeed, deliveredText, dismissedText, notices, followUps, studySessions, personalEvents, bookings, preferences, submitted, commitConversation]);

  // Prompts handed over from elsewhere (Home ask bar, chips, Cmd/Ctrl+K)
  useEffect(() => {
    if (agentOpen && agentSeed && agentSeed.nonce !== handled.current) {
      handled.current = agentSeed.nonce;
      void run(agentSeed.prompt);
    }
  }, [agentOpen, agentSeed, run]);

  useEffect(() => {
    // Keep the call mounted when switching between inline and desktop chat.
    if (inline && liveConversationId) {
      if (!agentOpen) openAgent();
      return;
    }
    if (inline && agentOpen) {
      focusDesktopComposer(messageInput.current);
      closeAgent();
    }
  }, [inline, agentOpen, closeAgent, liveConversationId, openAgent]);

  const chatEmpty = msgs.length === 0 && !liveConversationId;
  // Scroll to the end, but never past the start of the newest reply: following a long
  // answer to its end hid its first lines and the top of its card. At the cap, stop following.
  const scrollToLatest = useCallback((el: HTMLDivElement) => {
    let top = el.scrollHeight - el.clientHeight;
    const reply = followCapRef.current ? el.querySelector<HTMLElement>("[data-latest-agent-response]") : null;
    if (reply) {
      // Same measurement as openTool: scrollIntoView could also scroll the overflow-hidden chat shell.
      const start = el.scrollTop + reply.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientTop - FOLLOW_CAP_GAP;
      if (start < top) {
        nearBottomRef.current = false;
        top = Math.max(el.scrollTop, start);
      }
    }
    if (Math.abs(top - el.scrollTop) >= 1) el.scrollTo({ top, behavior: "instant" });
    lastScrollTop.current = el.scrollTop;
  }, []);

  // Coalesce stream renders and ResizeObserver updates into one scroll per frame.
  // Recheck the reader's preference in the frame, not only when scheduling it.
  const followLatest = useCallback(() => {
    if (chatEmpty || followFrame.current !== null) return;
    followFrame.current = requestAnimationFrame(() => {
      followFrame.current = null;
      const el = scroller.current;
      if (!el) return;
      if (nearBottomRef.current) scrollToLatest(el);
      setShowJumpLatest(!nearBottomRef.current && el.scrollHeight - el.scrollTop - el.clientHeight >= 48);
    });
  }, [chatEmpty, scrollToLatest]);

  useLayoutEffect(() => {
    const el = scroller.current;
    // The assistant sheet mounts a new scroller each time it opens. Go back to the start
    // of a capped reply rather than the top of the conversation.
    if (el !== mountedScroller.current) {
      mountedScroller.current = el;
      if (followCapRef.current) nearBottomRef.current = true;
    }
    if (el && !chatEmpty && nearBottomRef.current) scrollToLatest(el);
    followLatest();
  }, [msgs, isInline, isOpen, chatEmpty, followLatest, scrollToLatest]);

  useEffect(() => {
    const el = scroller.current;
    const content = messagesContent.current;
    if (!el || !content) return;
    const observer = new ResizeObserver(followLatest);
    observer.observe(content);
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (followFrame.current !== null) cancelAnimationFrame(followFrame.current);
      followFrame.current = null;
    };
  }, [isInline, isOpen, activeConv.id, followLatest, previewId, voiceMinimized]);

  const stop = useCallback(() => {
    cancelReactionFeedback();
    abort.current?.abort();
    setRunning(false);
  }, [cancelReactionFeedback]);

  const newChat = useCallback((options?: { temporary?: boolean }) => {
    setShowTeams(false);
    if (liveConversationId) { showToast("End the call before starting a new chat."); return; }
    setReplyDraft(null);
    if (activeConvRef.current.temporary) deleteConversationTasks(activeConvRef.current.id);
    stop();
    cancelDictation();
    setDictationError(null);
    setDictationMessage(null);
    setEditingMsgId(null);
    setPrefillHint(null);
    setSessionNotice(null);
    const fresh = createConversation(STUDENT.id, {
      temporary: options?.temporary ?? false,
      scheduleStamp: currentScheduleStamp,
    });
    if (fresh.temporary) markTemporaryTaskConversation(fresh.id);
    activeConvRef.current = fresh;
    setActiveConv(fresh);
    memoryRef.current = fresh.memory;
    setMemoryView(fresh.memory);
    idRef.current = 0;
    nearBottomRef.current = true;
    followCapRef.current = false;
    setShowJumpLatest(false);
    if (!fresh.temporary) {
      chatHistoryStore.setActiveId(STUDENT.id, null);
    }
    focusDesktopComposer(messageInput.current);
  }, [cancelDictation, currentScheduleStamp, liveConversationId, showToast, stop]);

  const selectConversation = useCallback((id: string) => {
    setShowTeams(false);
    const target = conversations.find((c) => c.id === id);
    if (!target) return;
    setReplyDraft(null);
    if (activeConvRef.current.temporary && activeConvRef.current.id !== id) deleteConversationTasks(activeConvRef.current.id);
    stop();
    cancelDictation();
    setDictationError(null);
    setDictationMessage(null);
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
    idRef.current = maxConversationMessageId(target);
    chatHistoryStore.setActiveId(STUDENT.id, target.id);
    nearBottomRef.current = true;
    followCapRef.current = false;
    setShowJumpLatest(false);
  }, [cancelDictation, conversations, stop]);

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
    if (id === liveConversationId) { showToast("End the call before changing this chat."); return; }
    const existing = conversations.find((c) => c.id === id);
    if (!existing) return;
    const updated: ConversationRecord = { ...existing, archived: !existing.archived, pinned: existing.archived ? existing.pinned : false };
    setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    void chatHistoryStore.saveConversation(updated);
    if (activeConvRef.current.id === id && updated.archived) {
      newChat();
      setSessionNotice(`Archived "${updated.title}".`);
    }
  }, [conversations, liveConversationId, newChat, showToast]);

  const deleteConversationById = useCallback((id: string) => {
    if (id === liveConversationId) { showToast("End the call before changing this chat."); return; }
    deleteConversationTasks(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    void chatHistoryStore.deleteConversation(STUDENT.id, id);
    if (activeConvRef.current.id === id) {
      newChat();
    }
    showToast("Chat deleted. Saved campus plans are unchanged.");
  }, [liveConversationId, newChat, showToast]);

  const clearMemoryOnly = useCallback(() => {
    cancelReactionFeedback();
    const curr = activeConvRef.current;
    const clearedMem = bindConversationMemory(createSessionMemory(STUDENT.id, currentScheduleStamp), STUDENT.id, curr.id, Boolean(curr.temporary));
    const updated: ConversationRecord = {
      ...curr,
      updatedAt: new Date().toISOString(),
      memory: clearedMem,
      promptVersions: curr.promptVersions?.map(g => ({ versions: g.versions.map(v => v.tail ? { ...v, memory: clearedMem } : v) })),
      memoryClearedThroughId: maxConversationMessageId(curr),
    };
    commitConversation(updated, !curr.temporary);
    setSessionNotice("Session memory cleared. Previous messages stay visible.");
  }, [cancelReactionFeedback, commitConversation, currentScheduleStamp]);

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

  const copyResponse = useCallback(async (text: string) => {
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

    let msg = ok ? "Copied to clipboard" : "Could not copy text";
    if (msg === lastCopyAnnounce.current) msg += "\u00A0";
    lastCopyAnnounce.current = msg;
    setCopyStatusText(msg);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => {
      setCopyStatusText("");
    }, 2000);
  }, []);

  // the "Remind me" times read the demo clock, so the pitch shows the same choices on any day
  const remindChoices = useMemo(() => buildRemindOptions(DEMO_NOW), []);
  const remindAbout = useCallback((text: string, option: RemindOption) => {
    const draft = reminderDraftFor(text, option);
    if (!draft) { showToast("This message has no text to remind you about."); return; }
    const saved = saveEntry(draft);
    if (!saved.ok) showToast(saved.error);
  }, [saveEntry, showToast]);
  const shareMessage = useCallback(async (text: string, from: "agent" | "user") => {
    const payload = sharePayload(text, from);
    if (!payload) return;
    if (typeof navigator.share === "function") {
      try { await navigator.share(payload); return; } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyResponse(payload.text);
  }, [copyResponse]);

  const regenerateAgentMsg = useCallback((agentMsgId: number, forcedMode?: "gemini" | "demo") => {
    if (running) return;
    const curr = activeConvRef.current;
    const idx = curr.messages.findIndex((m) => m.id === agentMsgId && m.role === "agent");
    if (idx <= 0) return;
    const userMsg = curr.messages[idx - 1];
    const agentMsg = curr.messages[idx];
    if (!userMsg || userMsg.role !== "user" || agentMsg.role !== "agent") return;

    if (userMsg.attachmentMeta?.kind === "document") {
      setInput(previous => previous || userMsg.text.split("\n\nFile:")[0]);
      setSessionNotice("Reattach the file to retry. Compass does not keep the original file.");
      return;
    }
    const hadSavedCard = Object.values(agentMsg.cardStates ?? {}).some((s) => s.status === "saved" || s.status === "applied");
    setSessionNotice(
      hadSavedCard
        ? "Saved plan kept in your browser. Generating a fresh response without repeating the save."
        : null,
    );

    const cleanPrompt = userMsg.text.replace(/\n\nPicture:\s*.*$/i, "").trim();
    idRef.current = Math.max(idRef.current, maxConversationMessageId(curr));
    const alternate = preparePromptVersion(curr, userMsg.id, idRef.current + 1);
    if (!alternate) { setSessionNotice("Version limit reached. Start a new chat to generate another response."); return; }
    const rebuiltMem = rebuildMemoryForMessages(alternate.messages.filter(m => m.id > (curr.memoryClearedThroughId ?? 0)), STUDENT.id, currentScheduleStamp, ctxRef.current.assignments);
    setReplyDraft(null);
    void executePromptOnConv({ ...alternate, memory: rebuiltMem }, cleanPrompt, undefined, forcedMode, undefined, undefined, userMsg.replyTo);
  }, [currentScheduleStamp, executePromptOnConv, running]);

  const editPromptVersion = useCallback((userMsgId: number, editedText: string) => {
    const clean = editedText.trim();
    if (!clean || running) return;
    const curr = activeConvRef.current;
    const original = curr.messages.find(m => m.id === userMsgId && m.role === "user");
    if (!original || clean === original.text.trim()) { setEditingMsgId(null); return; }
    idRef.current = Math.max(idRef.current, maxConversationMessageId(curr));
    const alternate = preparePromptVersion(curr, userMsgId, idRef.current + 1);
    if (!alternate) { setSessionNotice("Version limit reached. Start a new chat to try another prompt."); return; }
    const rebuiltMem = rebuildMemoryForMessages(alternate.messages.filter(m => m.id > (curr.memoryClearedThroughId ?? 0)), STUDENT.id, currentScheduleStamp, ctxRef.current.assignments);
    setEditingMsgId(null);
    setSessionNotice(null);
    setReplyDraft(null);
    void executePromptOnConv({ ...alternate, memory: rebuiltMem }, clean, undefined, undefined, undefined, undefined, original.replyTo);
  }, [currentScheduleStamp, executePromptOnConv, running]);

  const selectPromptVersion = useCallback((userId: number, delta: -1 | 1) => {
    if (running || abort.current) return;
    const curr = activeConvRef.current;
    cancelReactionFeedback();
    setReplyDraft(null);
    const next = switchPromptVersion(curr, userId, delta);
    if (!next) { setSessionNotice("Unable to switch versions. Your current response is unchanged."); return; }
    setEditingMsgId(null);
    setSessionNotice(null);
    // Restoring a version is navigation, never an action or a new provider call.
    setRestoredIds(prev => new Set([...prev, ...next.messages.map(m => `${next.id}:${m.id}`)]));
    idRef.current = Math.max(idRef.current, maxConversationMessageId(next));
    nearBottomRef.current = false;
    commitConversation({ ...next, updatedAt: new Date().toISOString() }, !next.temporary);
  }, [commitConversation, running, cancelReactionFeedback]);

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
    if (!isOpen || creatingGroup) return;
    const onKey = (e: KeyboardEvent) => {
      if (isInline && !historyRootRef.current?.contains(document.activeElement)) return;
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        newChat();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "h") {
        e.preventDefault();
        setHistoryOpen((v) => !v);
      } else if (isInline && e.key === "Escape" && !e.defaultPrevented && !e.repeat) {
        if (historyOpen) { e.preventDefault(); setHistoryOpen(false); }
        else if (editingMsgId !== null) { e.preventDefault(); setEditingMsgId(null); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isInline, desktop, editingMsgId, historyOpen, newChat, creatingGroup]);

  const awaitingStudyParty = useRef(false);
  const roomStudyId = useRef<string | undefined>(undefined);
  const savedStudyId = useRef<string | undefined>(undefined);
  const assignmentTurn = useRef<AssignmentTurn | undefined>(undefined);
  const resetVoiceArtifacts = useCallback(() => {
    dismissTour();
    voiceActions.current = new Map();
    liveTasks.current = new LiveTasks();
    awaitingStudyParty.current = false;
    roomStudyId.current = undefined;
    savedStudyId.current = undefined;
    assignmentTurn.current = undefined;
    lastVoiceBooking.current = undefined;
    voiceSaved.current = new Map();
    voiceArtifactsRef.current = { pending: { cards: [], tools: [] }, byTurn: [] };
    setVoiceEvent(undefined);
    setVoiceMinimized(false);
    setVoiceQuestion(null);
    setPreviewId(null);
    setCallAudio(null);
  }, [dismissTour]);

  const openCall = () => {
    if (liveConversationId) {
      setVoiceMinimized(false);
      return;
    }
    cancelReactionFeedback();
    resetVoiceArtifacts();
    // Unlock playback in the tap gesture. Microphone access waits for availability.
    try {
      const audio = new AudioContext();
      void audio.resume().catch(() => {});
      setCallAudio(audio);
    } catch {
      // LiveClient reports unsupported browsers with the usual retry controls.
    }
    setLiveConversationId(activeConv.id);
  };

  const handleVoiceTurnComplete = useCallback((turn: LiveTurn) => {
    // The model may ask for effort before ever invoking a tool.
    if (!turn.interrupted && !voiceActions.current.size && !assignmentTurn.current) {
      assignmentTurn.current = liveAssignment(turn.user, ctxRef.current)?.context;
    }
    const bucket = voiceArtifactsRef.current;
    bucket.byTurn.push(bucket.pending);
    bucket.pending = { cards: [], tools: [] };
  }, []);

  const runVoiceAgentRequest = useCallback(async (request: string, originalPrompt: string, signal?: AbortSignal) => {
    const current = activeConvRef.current;
    const voiceCtx: AgentContext = {
      ...ctxRef.current,
      library: { bookings: latestApp.current.bookings, cancelledBookings: latestApp.current.cancelledBookings, events: getTriggeredEvents() },
      memory: current.memory,
      memoryScope: { conversationId: current.id, temporary: Boolean(current.temporary) },
    };
    const collect = async (stream: AsyncGenerator<AgentEvent>) => {
      let text = "";
      let cards: AgentCard[] = [];
      let tools: ChatToolRow[] = [];
      for await (const ev of stream) {
        if (signal?.aborted) break;
        if (ev.type === "reset") {
          text = "";
          cards = [];
          tools = [];
        } else if (ev.type === "text") {
          text = ev.text;
        } else if (ev.type === "card") {
          cards.push(ev.card);
          if (ev.card.kind === "layout") {
            setWidgets(ev.card.after);
            setVoiceMinimized(true);
          }
        } else if (ev.type === "tool") {
          const row: ChatToolRow = { id: ev.id, tool: ev.tool, input: ev.input, status: ev.status, output: ev.output, elapsedMs: ev.elapsedMs };
          tools = tools.some(t => t.id === ev.id)
            ? tools.map(t => (t.id === ev.id ? { ...t, status: ev.status, output: ev.output, elapsedMs: ev.elapsedMs } : t))
            : [...tools, row];
        }
      }
      return { text, cards, tools };
    };
    const useGemini = mode === "gemini" && geminiConfigured === "ready" && !needsCampusLookup(request);
    try {
      return await collect(
        useGemini
          ? runGeminiAgent(request, voiceCtx, signal, model === "" ? undefined : model, originalPrompt, undefined, false, sanitizeAddressName(studentFirst), agentProfile.name)
          : runAgent(request, voiceCtx, signal),
      );
    } catch {
      if (signal?.aborted) return null;
      return await collect(runAgent(request, voiceCtx, signal));
    }
  }, [agentProfile.name, geminiConfigured, mode, model, setWidgets, studentFirst]);

  const openVoiceMap = useCallback((preview: ReturnType<typeof voiceMapPreview>) => {
    if (!preview) return { ok: false, error: "No mapped route found. Ask for another nearby landmark." };
    if (!openToolRef.current) return { ok: false, error: "The map could not open." };
    openToolRef.current("map", preview.to, undefined, "walk" in preview ? preview.walk : undefined);
    setVoiceMinimized(true);
    return { ok: true, source: "fictional_demo", savedInBrowser: false, minimizedInCorner: true, feedback: preview.feedback };
  }, []);

  const pendingActions = useCallback(() => Array.from(voiceActions.current, ([actionId, action]) => ({ actionId, summary: action.summary })), []);

  const applyVoiceResult = useCallback((result: { text: string; cards: AgentCard[]; tools: ChatToolRow[] }, choice?: LiveResult, replace?: string, studySummary?: string) => {
    const guidedCard = result.cards.find((c): c is Extract<AgentCard, { kind: "guided-questions" }> => c.kind === "guided-questions");
    const guided = guidedCard && typeof guidedCard.request?.original === "string" ? prepareGuidedCommunication(guidedCard.request.original) : null;
    const modelCard = result.cards.find((c): c is Extract<AgentCard, { kind: "model-questions" }> => c.kind === "model-questions");
    const modelReq = modelCard ? makeModelGuidedRequest(modelCard.request?.original, modelCard.request?.flow?.questions) : null;
    const questionFlow = guided?.flow ?? modelReq?.flow ?? null;
    const actionCards = result.cards.filter(c => c.kind !== "guided-questions" && c.kind !== "model-questions");

    if (questionFlow) {
      setVoiceMinimized(false);
      setVoiceQuestion({ id: String(++idRef.current), flow: questionFlow, guided: guided ?? undefined, model: modelReq ?? undefined });
    } else {
      setVoiceQuestion(null);
    }
    const event = actionCards.find(card => card.kind === "event");
    if (event) setVoiceEvent(event);
    const prior = choice?.superseded ?? (replace ? voiceActions.current.get(replace)?.card : undefined);
    if (prior) {
      const bucket = voiceArtifactsRef.current;
      for (const group of [...bucket.byTurn, bucket.pending]) group.cards = group.cards.filter(card => card !== prior);
    }
    if (actionCards.length || result.tools.length) {
      if (!choice?.selected) voiceArtifactsRef.current.pending.cards.push(...actionCards);
      voiceArtifactsRef.current.pending.tools.push(...result.tools);
    }
    if (questionFlow) {
      return {
        source: "fictional_demo",
        answer: result.text.slice(0, 2000),
        questions: questionFlow.questions.map(q => ({ prompt: q.prompt, ...(q.options?.length ? { options: q.options } : {}) })),
        shownInCall: true,
        note: "These questions are shown directly in the call so the student can speak, type, or click to answer.",
      };
    }
    const roomsCard = actionCards.find((c): c is Extract<AgentCard, { kind: "rooms" }> => c.kind === "rooms");
    const rooms = roomsCard && !choice ? liveTasks.current.rememberRooms(roomsCard) : undefined;
    const proposals = actionCards.flatMap(card => {
      const actionId = card.kind === "rooms" || card.kind === "study-plan"
        ? liveTasks.current.nextReference("action") : crypto.randomUUID();
      const action = prepareVoiceAction(card, voiceSources, actionId, () => currentCalendar.current,
        choice?.selected ? { ...choice, studySessionId: roomStudyId.current } : choice);
      if (!action) return [];
      if (action.card.kind === "study-plan" && studySummary) action.summary = studySummary;
      voiceActions.current.set(actionId, action);
      return [{ actionId, summary: action.summary, ...(card.kind === "study-plan" && { studyPlan: true }) }];
    });
    if (replace && proposals.length) voiceActions.current.delete(replace);
    const pendingAction = proposals.length === 1 && (voiceActions.current.size === 1 || choice?.selected) ? proposals[0] : undefined;
    const places = actionCards.filter(card => card.kind === "room");
    if (!proposals.length && places.length === 1) {
      const preview = voiceMapPreview(places[0]);
      if (!preview) return { ok: false, error: "I need a mapped starting point and destination to show this route. Ask for the missing place." };
      return openVoiceMap(preview);
    }
    if (proposals.length) setVoiceMinimized(false);
    const search = actionCards.find(c => c.kind === "sources")?.search;
    return {
      source: search ? "public_xmum_pages" : "fictional_demo",
      ...(search && { coverage: search.coverage, suggestedOffice: search.suggestedOffice,
        citations: search.results.map(({ title, fetchedOn }) => ({ title, fetchedOn })) }),
      answer: pendingAction?.summary ?? result.text.slice(0, 2000),
      cardsPrepared: actionCards.map(c => c.kind),
      ...rooms,
      ...(pendingAction && { bookingRoomId: voiceActions.current.get(pendingAction.actionId)?.booking?.roomId }),
      ...(pendingAction ? { pendingAction } : {}),
      pendingActions: pendingActions(),
      requiresConfirmationInChat: !proposals.length && actionCards.some(c => ["plan-entry", "updates", "study-plan", "goal-plan", "preference", "event-fit", "what-if", "day-off", "leave", "email", "aska", "event"].includes(c.kind)),
    };
  }, [pendingActions, voiceSources, openVoiceMap]);

  const handleVoiceTool = useCallback(async (name: string, args: Record<string, unknown> = {}, signal?: AbortSignal, utterances: string[] = []): Promise<object> => {
    const queue = voiceActions.current;
    const actionId = typeof args.actionId === "string" ? args.actionId : "";
    const action = queue.get(actionId);
    if (signal?.aborted) return { ok: false, error: "Voice request cancelled." };
    if (name === "show_walking_route") {
      const origin = resolveSpokenStop(args?.from);
      if (!origin) return { ok: false, error: "Ask which mapped starting point the student means." };
      const destination = resolveSpokenStop(args?.to);
      if (!destination) return { ok: false, error: "Ask which mapped destination the student means." };
      return openVoiceMap(walkingPreview(origin, destination));
    }
    if (name === "control_screen") {
      const open = openToolRef.current;
      if (!open) return { ok: false, error: "Screen controls unavailable." };
      const result = controlVoiceScreen(args?.action, toolPageRef.current?.section, historyRootRef.current, open, () => {
        setChatHidden(false);
        setToolPage(null);
      });
      if (result.ok && args?.action !== "inspect") setVoiceMinimized(true);
      return result;
    }
    if (name === "review_action") {
      if (!action) return { ok: false, error: "Proposal no longer active.", pendingActions: pendingActions() };
      return { bookingRoomId: action.booking?.roomId, pendingAction: { actionId, summary: action.summary, ...(action.card.kind === "study-plan" && { studyPlan: true }) }, pendingActions: pendingActions() };
    }
    if (name === "confirm_campus_action") {
      if (!action || signal?.aborted) {
        return { ok: false, error: "This proposal is no longer active. Nothing changed." };
      }
      queue.delete(actionId);
      const result = await action.execute({
        mail: () => latestMail.current,
        app: () => latestApp.current,
        signal,
      });
      if (!result.ok) return { ok: false, error: result.error || "Could not save this change." };
      const summary = result.summary || (action.card.kind === "study-plan" ? "Study sessions confirmed and saved in this browser." : "Completed. " + action.summary);
      if (action.card.kind !== "rooms") {
        voiceSaved.current.set(action.card, { status: "saved", summary, savedId: result.id, at: new Date().toISOString() });
      }
      const studyTimes = action.card.kind === "study-plan" ? action.card.proposal.sessions.map(({ start, end }) => ({ start, end })) : undefined;
      if (action.card.kind === "study-plan") savedStudyId.current = action.card.proposal.sessions[0]?.taskId;
      const booking = result.booking;
      if (booking) lastVoiceBooking.current = booking;
      return { ok: true, source: "fictional_demo", savedInBrowser: true, studyTimes, minimizedInCorner: ["rooms", "bookings", "study-plan", "goal-plan", "plan-entry", "event-fit", "updates", "what-if"].includes(action.card.kind),
        ...(booking ? { booking, followUp: "Use run_campus_agent with libraryIntent replace_room for another classroom or another room. Keep this reservation time." } : {}), pendingActions: pendingActions(),
        feedback: action.card.kind === "study-plan" ? summary : "Saved in this browser only. " + summary };
    }
    const current = activeConvRef.current;
    const history = current.messages.filter(m => m.id > (current.memoryClearedThroughId ?? 0));
    if (name === "conversation_context") {
      const page = typeof args.page === "number" && Number.isSafeInteger(args.page) && args.page >= 0 ? args.page : 0;
      const end = Math.max(0, history.length - page * 12);
      const messages = history.slice(Math.max(0, end - 12), end).map(m => ({
        role: m.role, text: m.text,
        ...(m.role === "agent" && { events: m.cards.filter(c => c.kind === "event").map(c => c.draft) }),
      }));
      return { messages, nextPage: end > 12 ? page + 1 : null, events: liveTasks.current.events, pendingActions: pendingActions() };
    }
    const replace = typeof args.replace === "string" ? args.replace : undefined;
    if (args.replace !== undefined && (!replace || !queue.has(replace))) return { ok: false, error: "Review pending actions before editing." };
    const speech = typeof args.transcript === "string" ? args.transcript : "";
    if (name === "get_demo_assignments") {
      const ctx = ctxRef.current;
      const data = readVoiceCampusTool(name, ctx);
      const question = utterances.at(-1) ?? "";
      const upcoming = args.offerStudy === true || /assignments?|homework|what.{0,12}due|deadlines?|slides|作业|作業/i.test(question);
      if (!upcoming || /overdue|submitted|only|just the date|don't|do not|vocabulary|quiz|逾期|已交|只要/i.test(question)) return data;
      const previous = [...queue].find(([, item]) => item.card.kind === "study-plan" && assignmentTurn.current?.offeredSlot);
      if (queue.size && !previous) return data;
      const offer = nextStudyOffer(ctx);
      if (!offer?.proposal) return data;
      assignmentTurn.current = offer.context;
      const applied = applyVoiceResult({ text: offer.answer, cards: [{ kind: "study-plan", proposal: offer.proposal }], tools: [] },
        undefined, previous?.[0], offer.answer);
      return { ...data, ...applied, instruction: "Read the due date and ask the returned question in one short turn. Use AM or PM. This is study time, not a room. Nothing has been saved." };
    }
    if (name === "find_live_rooms") roomStudyId.current = undefined;
    if (savedStudyId.current && (name === "find_live_rooms" || name === "run_campus_agent")) {
      const study = ctxRef.current.studySessions
        .filter(s => s.taskId === savedStudyId.current && Date.parse(s.start) >= Date.now())
        .sort((a, b) => a.start.localeCompare(b.start))[0];
      const partyReply = awaitingStudyParty.current && /^(?:(?:yeah|yes|for|just|around)[ ,]+)*(?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)(?: (?:people|persons|of us|pax))?[.,! ]*$/i.test(speech);
      awaitingStudyParty.current = false;
      const linked = /\b(assignment|slides?|homework|that session|same time|study session)\b/i.test(speech) &&
        /\b(room|library)\b/i.test(speech) && !/\b(today|tomorrow|tonight|instead|different|another|\w+day|at \d|\d+:\d+|\d+ ?[ap]\.?m)\b/i.test(speech);
      if (study && (linked || partyReply || /slides?|assignment|that (?:time|slot)|same (?:time|slot)|study session|silent study room/i.test(speech)) && !/unrelated|instead|another assignment|different assignment/i.test(speech)) {
        roomStudyId.current = study.id;
      }
      if (study && (linked || partyReply) && args.libraryIntent !== "replace_room") {
        const date = study.start.slice(0, 10);
        const start = study.start.slice(11, 16);
        const people = parseRoomRequest(partyReply ? "for " + speech : speech).people ?? args.people;
        if (people == null) {
          awaitingStudyParty.current = true;
          return { date, start, answer: "Use this study time. Ask only how many people need the room." };
        }
        name = "find_live_rooms";
        args = { ...args, people, date, starts: [start] };
      }
    }
    if (name !== "run_campus_agent") {
      const supplied = (email: string) => [...utterances, ...history.filter(m => m.role === "user").map(m => m.text)]
        .some(t => t.toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g)?.includes(email.toLowerCase()));
      const task = await liveTasks.current.prepare(name, args, {
        events: ctxRef.current.events,
        library: { bookings: latestApp.current.bookings, cancelledBookings: latestApp.current.cancelledBookings, events: getTriggeredEvents() },
      }, supplied, signal);
      if (!task) return readVoiceCampusTool(name, ctxRef.current);
      if (signal?.aborted || queue !== voiceActions.current) return { ok: false, error: "Cancelled." };
      if (!task.card) return { source: "fictional_demo", ...task.response };
      // Choosing from the same search supersedes its suggested room only.
      // A separate search or unrelated pending action keeps its own identity.
      const options = task.card.kind === "rooms" && task.selected ? task.card.options : undefined;
      const suggested = options && !replace ? [...queue].find(([, item]) => item.booking && options.includes(item.booking))?.[0] : undefined;
      const applied = applyVoiceResult({ text: "", cards: [task.card], tools: [] }, task, replace ?? suggested);
      if (name === "find_live_rooms" && Array.isArray(task.response.availableRooms)) {
        const availableRooms = task.response.availableRooms.map(option => ({
          ...option, conflict: roomConflicts(option.date, option.slot, currentCalendar.current, roomStudyId.current) || null,
        }));
        return { ...applied, ...task.response, availableRooms };
      }
      return { ...applied, ...task.response };
    }
    const supplied = typeof args?.request === "string" ? args.request.trim() : "";
    const heard = typeof args?.transcript === "string" ? args.transcript : "";
    // A model paraphrase can turn "tomorrow" into an unrelated fixture date.
    const replaceRoom = args?.libraryIntent === "replace_room" ||
      (args?.libraryIntent === undefined && isRoomChange(heard || supplied));
    const request = heard && (replaceRoom || clockAnswer(heard) || isRoomChange(heard) || parseRoomRequest(heard).isRoomRequest) ? heard : supplied;
    if (!request || request.length > 1200) {
      return { error: "Provide a student request between 1 and 1200 characters." };
    }
    const plan = liveAssignment(heard || request, ctxRef.current, assignmentTurn.current);
    assignmentTurn.current = plan?.context;
    if (plan) {
      const cards: AgentCard[] = plan.proposal ? [{ kind: "study-plan", proposal: plan.proposal }] : [];
      const previous = plan.context?.id && Array.from(queue).find(([, item]) =>
        item.card.kind === "study-plan" && item.card.proposal.sessions[0]?.taskId === plan.context?.id);
      return applyVoiceResult({ text: plan.answer, cards, tools: [] }, undefined, replace ?? (previous ? previous[0] : undefined), plan.answer);
    }
    const answer = clockAnswer(request);
    if (answer) return { source: "Asia/Kuala_Lumpur", answer };
    if (replaceRoom) {
      const saved = readSavedBookings();
      if (!saved) return { answer: "Could not verify saved bookings. Nothing changed.", saved: false };
      const change = await roomChange(request, saved, lastVoiceBooking.current?.id,
        date => fetchLibraryDay(date, getTriggeredEvents(), signal)).catch(() => ({ answer: "Availability check failed. No bookings changed." }));
      if (!("option" in change) || !change.option || signal?.aborted) return { answer: change.answer, saved: false };
      const { option, original, answer: question } = change;
      const conflict = roomConflicts(option.date, option.slot, currentCalendar.current);
      const summary = conflict ? "Overlaps " + conflict + ". " + question : question;
      const actionId = liveTasks.current.nextReference("action");
      const action: VoiceAction = {
        card: { kind: "rooms", summary, options: [option], alternatives: false }, booking: option,
        summary,
        execute: async ({ app, signal }) => {
          const result = await bookAvailableRoom(option, (...args) =>
            roomConflicts(option.date, option.slot, currentCalendar.current) !== conflict
              ? { ok: false, error: scheduleChanged }
              : app().bookLibraryRoom(...args, original), signal);
          if (!result.ok) return { ok: false, error: result.error + " No booking was changed." };
          const time = SLOTS[option.slot];
          return { ...result, summary: "Changed " + original.roomId + " to " + option.roomId + " on " + option.date + " from " + time.start + " to " + time.end + "." };
        },
      };
      for (const [id, previous] of queue) {
        if (previous.card.kind === "rooms" && previous.summary === summary) queue.delete(id);
      }
      queue.set(actionId, action);
      if (replace) queue.delete(replace);
      setVoiceMinimized(false);
      return { source: "fictional_demo", answer: summary, bookingRoomId: option.roomId, ...(queue.size === 1 ? { pendingAction: { actionId, summary } } : {}), pendingActions: pendingActions(), saved: false };
    }
    const result = await runVoiceAgentRequest(request, request, signal);
    if (!result || signal?.aborted) return { error: "Voice request cancelled." };
    if (result.cards.some(c => c.kind === "event" || c.kind === "email" || (c.kind === "guided-questions" && c.request.kind === "email"))) {
      return { ok: false, error: "Use draft_event or draft_email with structured facts from the conversation." };
    }
    return applyVoiceResult(result, undefined, replace);
  }, [openVoiceMap, applyVoiceResult, pendingActions, runVoiceAgentRequest]);

  const handleVoiceAnswerQuestion = useCallback(async (answers: GuidedAnswer[]) => {
    const active = voiceQuestionRef.current;
    if (!active) return null;
    setVoiceQuestion(null);
    const summary = answers.filter(a => a.answer).map(a => `${a.prompt} ${a.answer}`).join("; ");
    if (active.guided) {
      const card = finishGuidedCommunication(active.guided, answers);
      if (!card) return `I tried to submit my answers (${summary}), please ask me to clarify.`;
      const text = card.kind === "aska"
        ? "Prepared your AskA ticket draft. Review it in chat before submitting."
        : "Prepared your email draft. Review it in chat before sending.";
      const applied = applyVoiceResult({ text, cards: [card], tools: [] });
      if ("pendingAction" in applied && applied.pendingAction) return { pendingAction: applied.pendingAction };
      return `I answered the questions in the call (${summary}). The draft is ready: ${text} Briefly confirm this aloud without calling run_campus_agent again.`;
    }
    if (active.model) {
      const continuation = formatModelContinuation(active.model, answers);
      if (!continuation) return null;
      const result = await runVoiceAgentRequest(continuation, summary || active.model.original);
      if (!result) return null;
      const applied = applyVoiceResult(result);
      if ("pendingAction" in applied && applied.pendingAction) return { pendingAction: applied.pendingAction };
      if ("questions" in applied && applied.shownInCall) {
        return `I answered the questions (${summary}). There are follow-up questions now shown in the call: ${result.text.slice(0, 600)}. Ask them briefly aloud without calling run_campus_agent again.`;
      }
      return `I answered the questions in the call (${summary}). The campus agent already ran and returned: ${result.text.slice(0, 1200)}. Summarize this briefly aloud without calling run_campus_agent again.`;
    }
    return null;
  }, [applyVoiceResult, runVoiceAgentRequest]);

  const finishLiveConversation = (turns: LiveTurn[]) => {
    const artifacts = voiceArtifactsRef.current;
    const saved = voiceSaved.current;
    const resolutions = (cards: AgentCard[]) => Object.fromEntries(cards.flatMap((card, index) => {
      const state = saved.get(card);
      return state ? [[index, state]] : [];
    }));
    const byTurn = artifacts.byTurn.slice();
    const leftover = artifacts.pending;
    resetVoiceArtifacts();
    setLiveConversationId(null);
    const current = activeConvRef.current;
    if (current.id !== liveConversationId || (!turns.length && !leftover.cards.length && !leftover.tools.length)) return;
    const messages = [...current.messages];
    let memory = bindConversationMemory(current.memory, STUDENT.id, current.id, Boolean(current.temporary));
    if (!turns.length && (leftover.cards.length || leftover.tools.length)) {
      const createdAt = new Date().toISOString();
      messages.push({ id: ++idRef.current, role: "agent", text: "From your voice call.", createdAt, plan: [], step: -1, tools: leftover.tools, cards: leftover.cards, cardStates: resolutions(leftover.cards), done: true, status: "complete", mode: "gemini", model: "Gemini Live" });
    }
    for (let i = 0; i < turns.length; i++) {
      const turn = turns[i];
      const turnArt = byTurn[i] ?? { cards: [], tools: [] };
      const isLast = i === turns.length - 1;
      const cards = isLast ? [...turnArt.cards, ...leftover.cards] : turnArt.cards;
      const tools = isLast ? [...turnArt.tools, ...leftover.tools] : turnArt.tools;
      const createdAt = new Date().toISOString();
      messages.push({ id: ++idRef.current, role: "user", text: turn.user, createdAt });
      messages.push({ id: ++idRef.current, role: "agent", text: turn.assistant, createdAt, plan: [], step: -1, tools, cards, cardStates: resolutions(cards), done: true, status: "complete", mode: "gemini", model: "Gemini Live" });
      if (!turn.interrupted) memory = updateMemoryFromTurn(memory, { userText: turn.user, assistantText: turn.assistant, toolFree: !tools.length && !cards.length, cards, scheduleStamp: currentScheduleStamp, assignments: ctxRef.current.assignments });
    }
    commitConversation({ ...current, messages, memory, updatedAt: new Date().toISOString(), title: current.titleSource === "auto" && !current.messages.length && !current.branchedFromId && turns[0] ? generateConversationTitle(turns[0].user) : current.title }, true);
  };

  const dismiss = () => {
    setShowTeams(false);
    setCreatingGroup(false);
    toolReturn.current = null;
    returningFromTool.current = false;
    setProfileOpen(false);
    cancelReactionFeedback();
    resetVoiceArtifacts();
    setLiveConversationId(null);
    cancelDictation();
    setDictationError(null);
    setDictationMessage(null);
    if (isInline || todayFullscreen || !desktop) setHistoryOpen(false);
    if (inline) todayStartRect.current = todayWindow.current?.getBoundingClientRect() ?? null;
    setTodayFullscreen(false);
    setToolPage(null);
    setChatHidden(false);
    closeAgent();
  };

  const switchLayoutMode = useCallback((nextMode: AssistantLayoutMode) => {
    toolReturn.current = null;
    returningFromTool.current = false;
    setToolPage(null);
    setChatHidden(false);
    if (inline) {
      todayStartRect.current = todayWindow.current?.getBoundingClientRect() ?? null;
      setTodayFullscreen(nextMode === "fullscreen");
      setHistoryOpen(false);
      return;
    }
    setLayoutMode(nextMode);
    chatHistoryStore.setLayoutMode(STUDENT.id, nextMode);
    if (desktop) {
      setHistoryOpen(nextMode === "fullscreen");
    }
  }, [desktop, inline]);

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
      if (!el || !window.matchMedia(COMPOSER_AUTOFOCUS).matches) return;
      el.focus({ preventScroll: true });
      const end = action.prompt.length;
      el.setSelectionRange(end, end);
    });
  }, [run]);

  const restoreToolReturn = useCallback((finished = false) => {
    const saved = toolReturn.current;
    const el = scroller.current;
    if (!returningFromTool.current || !saved || !el) return;
    if (saved.conversationId !== activeConvRef.current.id) {
      toolReturn.current = null;
      returningFromTool.current = false;
      return;
    }
    nearBottomRef.current = false;
    followCapRef.current = false;
    el.scrollTop = saved.top;
    lastScrollTop.current = el.scrollTop;
    setShowJumpLatest(el.scrollHeight - el.scrollTop - el.clientHeight >= 48);
    if (finished) {
      toolReturn.current = null;
      returningFromTool.current = false;
      if (saved.trigger === messageInput.current) focusDesktopComposer(messageInput.current);
      else if (saved.trigger?.isConnected) saved.trigger.focus({ preventScroll: true });
    }
  }, []);
  const backFromTool = useCallback((page: ToolPageState) => {
    const prev = page.from ?? null;
    if (!prev) {
      setChatHidden(false);
      returningFromTool.current = toolReturn.current?.conversationId === activeConvRef.current.id;
      if (returningFromTool.current) {
        nearBottomRef.current = false;
        followCapRef.current = false;
      }
    }
    setToolPage(prev);
  }, []);
  useLayoutEffect(() => {
    if (toolPage || !returningFromTool.current) return;
    const el = scroller.current;
    const saved = toolReturn.current;
    if (!el || !saved) return;
    restoreToolReturn();
    // The wide chat returns to its original width over a transition. Restore the
    // exact offset after the messages have wrapped back to that width.
    if (desktop && !inline && (reduceMotion || Math.abs(el.clientWidth - saved.width) <= 1)) restoreToolReturn(true);
  }, [desktop, inline, reduceMotion, restoreToolReturn, toolPage]);

  // A campus tool is its own page: beside the chat on wide screens, over it on narrow ones. No messages, no model call.
  const openTool = useCallback((section: HubSection, focus?: string, from?: ToolPageState, walk?: { to: string; from?: string }) => {
    if (!SECTIONS.some((s) => s.id === section)) return;
    dismissTour();
    const conversationId = activeConvRef.current.id;
    const el = scroller.current;
    if (!toolPage && el) {
      const focused = document.activeElement;
      toolReturn.current = { conversationId, top: el.scrollTop, width: el.clientWidth,
        trigger: focused instanceof HTMLElement && focused !== document.body ? focused : null };
      returningFromTool.current = false;
    }
    const key = `${conversationId}:${section}`;
    const kept = getWorkspaceTask(toolTasks[key] ?? null);
    const task = kept ?? (section === "timetable" ? createWorkspaceTask(conversationId, { kind: "timetable", day: 0 })
      : section === "assignments" ? createWorkspaceTask(conversationId, { kind: "assignments", assignmentIds: [] })
      : section === "map" ? createWorkspaceTask(conversationId, { kind: "map", destination: null })
      : section === "bookings" ? createWorkspaceTask(conversationId, { kind: "library", selection: null }) : null);
    const taskId = task?.id;
    if (taskId) setToolTasks((all) => ({ ...all, [key]: taskId }));
    setToolPage({ section, conversationId, taskId, focus, walk, from });
    setHistoryOpen(false);
  }, [toolPage, toolTasks, dismissTour]);
  const openChatToolLink = (event: MouseEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="/hub?"]') : null;
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const url = new URL(link.href);
    if (url.origin !== window.location.origin || url.pathname !== "/hub" || url.hash ||
      [...url.searchParams.keys()].some(key => key !== "section")) return;
    const requested = url.searchParams.get("section");
    const section = SECTIONS.find(item => item.id === (requested === "library" ? "bookings" : requested));
    if (!section) return;
    event.preventDefault();
    event.stopPropagation(); // skip the route link's assistant dismissal
    openTool(section.id);
    if (toolReturn.current) toolReturn.current.trigger = link;
  };
  useEffect(() => { openToolRef.current = openTool; }, [openTool]);
  useEffect(() => {
    const select = (event: Event) => openTool((event as CustomEvent<HubSection>).detail);
    const openDirections = (event: Event) => {
      const detail = (event as CustomEvent<{ to: string; from?: string }>).detail;
      if (!detail?.to) return;
      event.preventDefault();
      openTool("map", detail.to, undefined, { to: detail.to, from: detail.from });
    };
    window.addEventListener("compass:select-tool", select);
    window.addEventListener("compass:map-directions", openDirections);
    return () => {
      window.removeEventListener("compass:select-tool", select);
      window.removeEventListener("compass:map-directions", openDirections);
    };
  }, [openTool]);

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

  // An idle-chat prompt, not a chat message or notification. Let campus updates
  // take priority and never interrupt an in-progress draft or temporary chat.
  const deadlineNudge = !isInline && isOpen && hydrated && campus.hydrated && historyReady &&
    !activeConv.temporary && !msgs.length && !input.trim() && !picture && !running &&
    !historyOpen && !toolPage && !helpOpen && !dictationBusy && !liveConversationId && !campus.changes.length
    ? chatDeadlineNudge(campus.data.assignments, submitted, [...parseDismissed(dismissedText), ...hiddenDeadlineKeys],
      campus.data.live.includes("moodle") && !campus.failed.some(f => f.system === "moodle"))
    : null;
  function dismissDeadlineNudge(key: string) {
    try {
      const keys = parseDismissed(localStorage.getItem(PROACTIVE_DISMISSED_KEY) ?? "[]");
      localStorage.setItem(PROACTIVE_DISMISSED_KEY, JSON.stringify(dismissAction(keys, key)));
      window.dispatchEvent(new Event("compass:scenario-changed"));
    } catch {
      setHiddenDeadlineKeys(previous => dismissAction(previous, key));
    }
  }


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
  const pendingGuidedCard = lastAgentMsg?.done && lastAgentMsg.status === "complete"
    ? lastAgentMsg.cards.find((card): card is Extract<AgentCard, { kind: "guided-questions" }> => card.kind === "guided-questions")
    : undefined;
  // Rebuild question metadata from the original text, including when restoring history.
  const pendingGuided = pendingGuidedCard && typeof pendingGuidedCard.request?.original === "string"
    ? prepareGuidedCommunication(pendingGuidedCard.request.original)
    : null;
  const pendingModelCard = lastAgentMsg?.done && lastAgentMsg.status === "complete"
    ? lastAgentMsg.cards.find((card): card is Extract<AgentCard, { kind: "model-questions" }> => card.kind === "model-questions")
    : undefined;
  const pendingModel = pendingModelCard ? makeModelGuidedRequest(pendingModelCard.request?.original, pendingModelCard.request?.flow?.questions) : null;
  const pendingFlow = pendingGuided?.flow ?? pendingModel?.flow;
  const modelQuestionsUnavailable = Boolean(pendingModel && !pendingGuided && (mode !== "gemini" || geminiConfigured !== "ready"));
  const derivedSuggestions = pendingFlow ? [] : deriveFollowUpSuggestions(lastAgentMsg, memoryView);

  const completeGuided = (answers: GuidedAnswer[]) => {
    const current = activeConvRef.current;
    if (!pendingFlow || current.id !== activeConv.id || current.messages.at(-1)?.id !== lastAgentMsg?.id || running || modelQuestionsUnavailable) return;
    const summary = answers.filter(a => a.answer).map(a => a.prompt + " " + a.answer).join("\n");
    if (pendingGuided) {
      void executePromptOnConv(current, summary || "Continue with the details provided", undefined, undefined, { request: pendingGuided, answers });
    } else if (pendingModel) {
      const continuation = formatModelContinuation(pendingModel, answers);
      if (continuation) void executePromptOnConv(current, summary || "Continue with the details provided", undefined, "gemini", undefined, continuation);
    }
  };

  const activeTool = (liveConversationId === activeConv.id && tour) || toolPage;
  const split = desktop && !inline ? activeTool : null;
  const hideSplitChat = Boolean(split && chatHidden);
  const cover = split ? null : activeTool;
  const panorama = tour && <LiveTour key={tour.request} tour={tour} control={tourControl} onOpen={openTool} />;
  // beside a tool page the chat is a narrow column, so it takes the side panel styling
  const isExpanded = split ? false : inline ? todayFullscreen : layoutMode === "fullscreen";
  const isFullscreenDesktop = desktop && isExpanded;
  const useSerifGreeting = isInline || isExpanded;
  // Only the wide full screen chat has room for the word; beside a tool page the column is too narrow and it wrapped.
  const showNewChatLabel = isFullscreenDesktop && !split;
  const showFullscreenBackground = !isInline && (!desktop || isFullscreenDesktop);
  const composerAction = running ? "stop" : !input.trim() && !picture && !dictationBusy ? "live" : "send";

  useEffect(() => {
    if (!isExpanded) return;
    const query = window.matchMedia("(min-width: 1024px)");
    const closeOverlayOnResize = (event: MediaQueryListEvent) => {
      if (!event.matches) setHistoryOpen(false);
    };
    query.addEventListener("change", closeOverlayOnResize);
    return () => query.removeEventListener("change", closeOverlayOnResize);
  }, [isExpanded]);

  const panelWidthClass = isFullscreenDesktop
    ? undefined
    : historyOpen
      ? "w-[min(840px,calc(100vw-24px))]"
      : "w-[560px]";

  const preview = liveConversationId && voiceMinimized ? conversations.find(c => c.id === previewId) : undefined;
  const teamsBlocked = Boolean(running || liveConversationId || dictationBusy || feedbackPending);
  function openTeams(id?: string) {
    if (teamsBlocked) return;
    setHistoryOpen(false);
    if (id) setWorkspace(w=>({...w,active:id}));
    setShowTeams(true);
  }
  function startPersonalChat() {
    if (mobileHistory) setHistoryOpen(false);
    newChat({ temporary: false });
  }
  function startGroup() {
    if (teamsBlocked) return;
    setHistoryOpen(false);
    setCreatingGroup(true);
  }
  function createGroup(title: string, names: string[]) {
    const id = crypto.randomUUID();
    const chat = { id, title, members: names, history: [], pinned: false, updatedAt: Date.now() };
    setWorkspace(w => ({ ...w, active: id, chats: [chat, ...w.chats] }));
    setCreatingGroup(false);
    setShowTeams(true);
  }
  const windowActions = <>
            {desktop && !split && (
              isFullscreenDesktop ? (
                <button
                  type="button"
                  onClick={() => switchLayoutMode("side")}
                  aria-label="Return to side panel"
                  aria-pressed={true}
                  title="Restore window"
                  className="press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2"
                >
                  <Minimize2 size={inline ? 17 : 14} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => switchLayoutMode("fullscreen")}
                  aria-label="Full screen"
                  aria-pressed={false}
                  title="Open full-screen workspace"
                  className="press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2"
                >
                  <Maximize2 size={14} aria-hidden="true" />
                </button>
              )
            )}
            {!isInline && !inline && <button type="button" onClick={dismiss} aria-label="Close assistant" title="Close assistant" className="press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2">
              <X size={17} />
            </button>}
  </>;
  const content = (
    <CallPreview.Provider value={liveConversationId === activeConv.id ? previewInCall : null}>
      <div
        ref={historyRootRef}
        data-mobile-history={mobileHistory || undefined}
        data-assistant-mode={isInline ? "inline" : desktop ? (isFullscreenDesktop ? "fullscreen" : "side") : "mobile-fullscreen"}
        className="relative flex min-h-0 flex-1 overflow-hidden rounded-[inherit]"
      >
        <AnimatePresence initial={false}>
          {split && (
            <motion.div key="tool-split" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0 }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }} className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
              {"scene" in split ? panorama : <ToolPage section={split.section} focus={split.focus} walk={split.walk} taskId={split.taskId} conversationId={activeConv.id} backTo={split.from?.section} chatHidden={hideSplitChat} onToggleChat={() => setChatHidden((v) => !v)} onOpen={(section) => openTool(section)} onFollow={(section, focus) => openTool(section, focus, split)} onBack={() => backFromTool(split)} onLeave={dismiss} />}
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence initial={false} onExitComplete={() => {
          // Wait for the modal to leave the top layer before returning keyboard focus.
          requestAnimationFrame(() => restoreToolReturn(true));
        }}>
        {cover && (
          <motion.dialog
            key="tool-cover"
            initial={reduceMotion ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 24 }} transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            // the screen itself takes focus, so Back to chat is not ringed before anyone tabs to it
            ref={(el: HTMLDialogElement | null) => { if (el && !el.open) { el.showModal(); el.focus({ preventScroll: true }); } }}
            tabIndex={-1}
            aria-label="Campus tool"
            onCancel={(event) => { event.preventDefault(); event.stopPropagation(); if ("scene" in cover) dismissTour(); else backFromTool(cover); }}
            className="m-0 flex h-[100dvh] max-h-none w-screen max-w-none flex-col overflow-hidden border-0 bg-surface p-0 text-label outline-none"
          >
            <div ref={setToolCallBar} data-tool-call-bar className="shrink-0 empty:hidden" />
            {"scene" in cover ? panorama : <ToolPage section={cover.section} focus={cover.focus} walk={cover.walk} taskId={cover.taskId} conversationId={activeConv.id} backTo={cover.from?.section} onOpen={(section) => openTool(section)} onFollow={(section, focus) => openTool(section, focus, cover)} onBack={() => backFromTool(cover)} onLeave={dismiss} />}
          </motion.dialog>
        )}
        </AnimatePresence>
        {/* beside a tool page this is the chat column; otherwise it fills the window. Its width animates, so a tool page opening or closing slides the chat instead of jumping it. */}
        <div
          inert={hideSplitChat || undefined}
          aria-hidden={hideSplitChat || undefined}
          onClickCapture={openChatToolLink}
          onTransitionEnd={event => {
            if (event.target === event.currentTarget && event.propertyName === "width" && !toolPage) restoreToolReturn(true);
          }}
          className={`relative flex min-h-0 min-w-0 shrink-0 overflow-hidden transition-[width,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none ${split ? (hideSplitChat ? "pointer-events-none w-0 opacity-0" : "w-[clamp(380px,21%,440px)] opacity-100") : "w-full"}`}
        >
        {mobileHistory ? <>
          <motion.div aria-hidden="true" className="mobile-history-scrim" style={{ opacity: historyMotion.scrimOpacity, visibility: historyOpen ? "visible" : historyMotion.visibility, pointerEvents: historyOpen ? "auto" : "none" }} onClick={() => setHistoryOpen(false)} />
          <motion.div data-history-drawer className="mobile-history-drawer" style={{ x: historyMotion.drawerX, visibility: historyOpen ? "visible" : historyMotion.visibility }} inert={!historyOpen} aria-hidden={!historyOpen}>
          <ConversationHistoryPanel onNewChat={startPersonalChat} onTeams={teamsBlocked ? undefined : openTeams} onCreateGroup={startGroup} activeGroup={showTeams ? workspace.active : undefined}
            conversations={conversations}
            activeId={showTeams ? "" : preview?.id ?? activeConv.id}
            isTemporary={Boolean(activeConv.temporary)}
            mobileOverlay={true}
            animatedDrawer
            wide={isFullscreenDesktop}
            onSelect={liveConversationId ? id => setPreviewId(id === activeConv.id ? null : id) : selectConversation}
            onRename={renameConversation}
            onTogglePin={togglePinConversation}
            onToggleArchive={toggleArchiveConversation}
            onDelete={deleteConversationById}
            onClose={() => setHistoryOpen(false)}
          />
          </motion.div>
        </> : (
          <AnimatePresence initial={false}>
            {historyOpen && (
              <motion.div
                key="desktop-history"
                data-desktop-history
                className={isInline || split ? "absolute inset-0 z-30 overflow-hidden bg-surface" : "flex min-h-0 shrink-0 overflow-hidden"}
                initial={isInline || split ? { x: "-100%" } : { width: 0, opacity: 0 }}
                animate={isInline || split ? { x: 0 } : { width: isFullscreenDesktop ? 284 : 256, opacity: 1 }}
                exit={isInline || split ? { x: "-100%" } : { width: 0, opacity: 0 }}
                transition={reduceMotion ? { duration: 0 } : { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
              >
                <ConversationHistoryPanel onNewChat={startPersonalChat} onTeams={teamsBlocked ? undefined : openTeams} onCreateGroup={startGroup} activeGroup={showTeams ? workspace.active : undefined}
                  conversations={conversations}
                  activeId={showTeams ? "" : preview?.id ?? activeConv.id}
                  isTemporary={Boolean(activeConv.temporary)}
                  mobileOverlay={isInline || Boolean(split)}
                  wide={isFullscreenDesktop}
                  onSelect={liveConversationId ? id => setPreviewId(id === activeConv.id ? null : id) : selectConversation}
                  onRename={renameConversation}
                  onTogglePin={togglePinConversation}
                  onToggleArchive={toggleArchiveConversation}
                  onDelete={deleteConversationById}
                  onClose={() => setHistoryOpen(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        )}

        {showTeams && isOpen ? (
          <div data-chat-main inert={mobileHistory && historyOpen} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <TeamChat key={workspace.active} onBack={() => setShowTeams(false)}
              onHistory={() => setHistoryOpen(v => !v)} historyOpen={historyOpen}
              actions={windowActions} />
          </div>
        ) : (
        <div data-chat-main data-temporary-chat={activeConv.temporary ? "true" : undefined} style={activeConv.temporary ? { backgroundColor: "var(--surface)" } : undefined} inert={mobileHistory && historyOpen} className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${showFullscreenBackground ? "relative isolate bg-surface" : ""}`}>
          {showFullscreenBackground && !activeConv.temporary && (
            <motion.div
              data-assistant-background
              aria-hidden="true"
              className="pointer-events-none absolute -inset-[7%] -z-10"
              style={{
                opacity: 0.75,
                background: `
                  radial-gradient(ellipse 48% 76% at 6% 78%, var(--map-water), transparent 78%),
                  radial-gradient(ellipse 36% 82% at 77% 6%, var(--map-water), transparent 76%),
                  radial-gradient(ellipse 44% 62% at 94% 75%, var(--map-water), transparent 76%)
                `,
              }}
              initial={reduceMotion ? false : { x: "-3%", y: "-2%" }}
              animate={reduceMotion ? { x: "0%", y: "0%" } : { x: "3%", y: "2%" }}
              transition={reduceMotion ? { duration: 0 } : { duration: 24, ease: "easeInOut", repeat: Infinity, repeatType: "reverse" }}
            />
          )}
          <header style={activeConv.temporary ? { background: "transparent" } : undefined} className={`agent-identity-header relative flex shrink-0 items-center gap-1 px-2 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-3 lg:pt-3 ${isInline ? "today-agent-header" : ""}`}>
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle conversation history"
              aria-expanded={historyOpen}
              title="Toggle conversation history (Ctrl/Cmd+Shift+H)"
              className={`press relative grid h-11 w-11 shrink-0 place-items-center rounded-xl ${historyOpen ? "bg-accent-soft text-accent" : "text-label-2 hover:bg-surface-2 hover:text-label"}`}
            >
              <History size={17} aria-hidden="true" />
              {!historyOpen && conversations.filter((c) => !c.archived).length > 0 && (
                <span className="sr-only"> ({conversations.filter((c) => !c.archived).length} saved)</span>
              )}
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <button type="button" aria-label="Customize agent" title={"Customize " + agentProfile.name} className="press agent-identity-trigger w-full min-w-0 overflow-hidden" style={{ minWidth: 0, maxWidth: "100%", whiteSpace: "nowrap" }} onClick={() => setProfileOpen(true)}>
                  <Image src={avatarSource(agentProfile)} unoptimized={agentProfile.avatar === "custom"} alt="" width={38} height={38} className="agent-identity-avatar"/>
                  <span className="agent-identity-copy min-w-0 flex-1 overflow-hidden" style={{ flex: "1 1 0%", minWidth: 0, overflow: "hidden" }}>
                    <span className="agent-identity-name min-w-0 overflow-hidden whitespace-nowrap" style={{ minWidth: 0, whiteSpace: "nowrap", overflow: "hidden" }}><span className="agent-identity-name-text block min-w-0 truncate" style={{ display: "block", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", overflowWrap: "normal", wordBreak: "normal", flex: "0 1 auto" }} title={agentProfile.name}>{agentProfile.name}</span><ChevronDown size={13} aria-hidden="true"/></span>
                    {(activeConv.temporary || msgs.length === 0) && <span className="agent-identity-subtitle truncate" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{activeConv.temporary ? "Temporary chat" : "Your campus agent"}</span>}
                  </span>
                </button>
                {activeConv.temporary && (
                  <span className="sr-only">
                    <EyeOff size={10} aria-hidden="true" /> Not saved
                  </span>
                )}
              </div>
              {activeConv.temporary && <p className="t-caption">Not saved</p>}
            </div>
              <button
                type="button"
                onClick={() => newChat({ temporary: false })}
                title="New chat (Ctrl/Cmd+Shift+O)"
                aria-label="New chat"
                className={`press flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg text-label-2 hover:bg-surface-2 ${showNewChatLabel ? "px-3" : "w-11"}`}
              >
                <SquarePen size={18} aria-hidden="true" />
                {showNewChatLabel && <span className="whitespace-nowrap text-[0.82rem] font-medium">New chat</span>}
              </button>
              <button type="button" aria-label="Temporary chat" aria-pressed={Boolean(activeConv.temporary)} title={activeConv.temporary ? "Exit temporary chat" : "Start a temporary chat. Messages are not saved."} onClick={() => newChat({ temporary: !activeConv.temporary })} className={`press grid h-11 w-11 shrink-0 place-items-center rounded-lg ${activeConv.temporary ? "bg-accent-soft text-accent" : "text-label-2 hover:bg-surface-2"}`}>
                <EyeOff size={18} aria-hidden="true" />
              </button>
          <details className="shrink-0 text-xs" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.removeAttribute("open"); }}>
            <summary aria-label="Assistant settings" title="Assistant settings" className="press grid h-11 w-11 cursor-pointer list-none place-items-center rounded-lg text-label-2 hover:bg-surface-2 [&::-webkit-details-marker]:hidden"><Settings2 size={17} aria-hidden="true" /></summary>
            <div tabIndex={-1} className="absolute inset-x-0 top-full z-30 max-h-[60dvh] overflow-y-auto border-b border-sep bg-surface px-4 pb-3 shadow-lg sm:px-5">
            <div className="flex flex-wrap items-center gap-2 pt-2 text-[0.8rem]" role="group" aria-label="Assistant model mode">
              <button type="button" onClick={(event) => { setMode("gemini"); event.currentTarget.closest("details")?.removeAttribute("open"); }} disabled={geminiConfigured !== "ready" || running} aria-pressed={mode === "gemini"} className={`press rounded-full px-3 py-1.5 font-semibold ${mode === "gemini" ? "bg-accent text-accent-fg" : "bg-surface-2 text-label-2"} disabled:cursor-not-allowed disabled:opacity-40`}>AI</button>
              <button type="button" onClick={(event) => { setMode("demo"); event.currentTarget.closest("details")?.removeAttribute("open"); }} disabled={running} aria-pressed={mode === "demo"} className={`press rounded-full px-3 py-1.5 font-semibold ${mode === "demo" ? "bg-accent text-accent-fg" : "bg-surface-2 text-label-2"}`}>Demo</button>
              {geminiConfigured === "missing" && <span className="t-caption">AI unavailable</span>}
              {geminiConfigured === "checking" && <span className="t-caption">Connecting...</span>}
              <button type="button" onClick={(event) => { setHelpOpen((v) => !v); event.currentTarget.closest("details")?.removeAttribute("open"); }} aria-expanded={helpOpen} className="press ml-auto rounded-lg px-2 py-1.5 text-xs font-medium text-label-2">What can Compass do?</button>
            </div>
            <label className="flex items-start gap-2 pt-3 text-label"><input type="checkbox" checked={automaticFeedback} onChange={event => { cancelReactionFeedback(); setAutomaticReactionFollowUps(event.target.checked); }} className="mt-0.5 accent-accent" /><span><span className="block font-medium">Automatic reaction follow-ups</span><span className="block pt-0.5 text-label-2">Compass may send a short clarification after a thinking or thumbs-down reaction. Turn off to keep reactions silent.</span></span></label>
            <p className="pt-2 text-label-2">{temporaryGroups ? "Personal chats stay on this device. Reloading clears agent chats." : "Chats stay on this device."}</p>
            <p className="pt-2 text-label-2">Campus records are fictional; real university systems are not connected. AI features may send demo data to external providers. Use fictional details only.</p>
            {geminiConfigured === "ready" && mode === "gemini" && (
              <div className="flex min-w-0 flex-wrap items-center gap-2 pt-2 text-[0.8rem]">
                <label htmlFor="compass-gemini-model" className="font-medium text-label-2">Model</label>
                <select
                  id="compass-gemini-model"
                  aria-label="Model"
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

            </div>
          </details>
            {windowActions}
          </header>

          <div ref={setCallBar} className="shrink-0 empty:hidden" />
          {preview ? <section key={preview.id} aria-label="Chat history preview" className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b border-sep px-4 py-1">
              <h3 className="min-w-0 flex-1 truncate">{preview.title}</h3>
              <button type="button" className="press min-h-11 text-sm font-semibold text-accent" onClick={() => setPreviewId(null)}>Back to chat</button>
            </div>
            <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-4" tabIndex={0}>
              {preview.messages.map(message => <div key={message.id} className={message.role === "user" ? "max-w-[90%] self-end rounded-2xl bg-accent-soft px-4 py-2" : ""}>
                <p className="mb-1 text-sm font-semibold">{message.role === "user" ? "You" : agentProfile.name}</p>
                <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
              </div>)}
            </div>
          </section> : <>
          {inline && <p className="mobile-chat-disclosure hidden px-4 pb-1 text-[0.7rem] text-label-2">Simulated campus data</p>}

          <AnimatePresence initial={false}>
            {storageNotice && (
              <Reveal key="storage">
                <div role="status" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-orange-soft px-3 py-2 text-[0.76rem] text-orange sm:mx-5">
                  <span>{storageNotice}</span>
                  <button type="button" onClick={() => setStorageNotice(null)} aria-label="Dismiss storage notice" className="press shrink-0 font-semibold underline">Dismiss</button>
                </div>
              </Reveal>
            )}
            {sessionNotice && (
              <Reveal key="session">
                <div role="status" className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-1.5 text-[0.76rem] font-medium text-label sm:mx-5">
                  <span>{sessionNotice}</span>
                  <button type="button" onClick={() => setSessionNotice(null)} aria-label="Dismiss notice" className="press shrink-0 text-accent underline">Dismiss</button>
                </div>
              </Reveal>
            )}
          </AnimatePresence>

          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            <div
              ref={scroller}
              onWheel={event => {
                if (returningFromTool.current) {
                  toolReturn.current = null;
                  returningFromTool.current = false;
                }
                if (event.deltaY < 0 && event.currentTarget.scrollTop > 0) {
                  nearBottomRef.current = false;
                  if (followFrame.current !== null) cancelAnimationFrame(followFrame.current);
                  followFrame.current = null;
                }
              }}
              onScroll={() => {
                const el = scroller.current;
                if (!el) return;
                const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                const near = dist < 48;
                // Content growth alone is not a reader scrolling backwards.
                if (near) {
                  // A reader who scrolls down to the end wants to follow past the start of the reply.
                  if (el.scrollTop > lastScrollTop.current + 1) followCapRef.current = false;
                  nearBottomRef.current = true;
                }
                else if (el.scrollTop < lastScrollTop.current - 1) nearBottomRef.current = false;
                lastScrollTop.current = el.scrollTop;
                setShowJumpLatest(!nearBottomRef.current && dist >= 48);
              }}
              className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 pb-4 sm:px-5 [overflow-anchor:none]"
              data-chat-scroll
              aria-live="polite"
            >
              <div ref={messagesContent} className={activeConv.temporary && msgs.length === 0 && !helpOpen ? "flex min-h-full flex-col justify-center" : "flow-root"}>
              <AnimatePresence initial={false}>{helpOpen && <Reveal key="help"><div className="mx-auto mb-4 max-w-lg space-y-3 rounded-2xl bg-surface-2 p-3.5">
                <AbilityIntro heading={false} onRun={(prompt) => { setHelpOpen(false); setInput(prompt); }} />
                <RoutineEditor />
              </div></Reveal>}</AnimatePresence>
              {chatEmpty ? (
                <div className={`mx-auto w-full ${activeConv.temporary ? "max-w-sm px-2 py-8 text-center" : isInline ? "max-w-lg pt-2" : `pt-8 sm:pt-14 ${isFullscreenDesktop ? "max-w-2xl" : "max-w-lg"}`}`}>
                  {activeConv.temporary && <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full text-label-2" style={{ border: "1.5px dashed var(--label-3)" }}><EyeOff size={24} strokeWidth={1.6} aria-hidden="true" /></div>}
                  <h3
                    className={`t-title ${isInline ? "!text-[1.8rem]" : isExpanded ? "" : "!text-[1.75rem]"}`}
                    style={useSerifGreeting ? {
                      fontFamily: 'var(--font-sans)',
                      fontSynthesis: "weight",
                      fontSize: activeConv.temporary ? "clamp(1.5rem, 3vw, 2.25rem)" : inline ? "1.8rem" : isExpanded ? "clamp(1.75rem, calc((100vw - 24px) * 0.0465), 8.5rem)" : undefined,
                      wordSpacing: "0.06em",
                      overflowWrap: isExpanded ? "anywhere" : undefined,
                    } : undefined}
                  >
                    {activeConv.temporary ? "Temporary chat" : <>What&apos;s next, {useSerifGreeting ? <span className="italic">{studentFirst}</span> : studentFirst}?</>}
                  </h3>
                  {activeConv.temporary && <p className="t-sub mt-1.5 text-[0.9rem]">
                    This conversation won&apos;t appear in your chat history. Confirmed campus actions can still be saved in this browser.
                  </p>}
                  {!activeConv.temporary && <>
                  {deadlineNudge && <section aria-label="Deadline to check" className="mt-4 rounded-2xl border border-sep bg-surface-2 py-2.5 pl-3.5 pr-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-accent">Due today at {deadlineNudge.time} MYT</p>
                        <p className="mt-0.5 break-words text-sm font-semibold text-label">{deadlineNudge.title}</p>
                        <p className="t-caption mt-0.5">Simulated Moodle records</p>
                      </div>
                      <button type="button" aria-label="Hide this deadline suggestion" onClick={event => { dismissDeadlineNudge(deadlineNudge.key); if (!event.detail) quickTasks.current?.querySelector("button")?.focus({ preventScroll: true }); }} className="press grid size-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface">
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                    <button type="button" onClick={() => {
                      dismissDeadlineNudge(deadlineNudge.key);
                      handleSelectAction({ mode: "run", prompt: "What is due today?" });
                    }} className="press-row inline-flex min-h-11 items-center rounded-md px-1 text-sm font-semibold text-accent">Review today’s deadlines</button>
                  </section>}
                  <div ref={quickTasks} role="group" aria-label="Quick tasks" className="mt-6 flex flex-wrap gap-2">
                    {quickActions.map((action) => (
                      <button
                        key={action.id}
                        type="button"
                        title={action.mode === "prefill" ? action.description : action.prompt}
                        onClick={() => handleSelectAction(action)}
                        className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-sep/80 bg-surface px-3.5 py-2 text-[0.84rem] font-medium text-label transition-colors hover:border-accent/40 hover:bg-surface-2"
                      >
                        <ActionIcon name={action.icon} size={16} className="shrink-0 text-accent" />
                        <span>{action.label}</span>
                      </button>
                    ))}
                  </div>
                  {!split && <CampusTools onOpen={openTool} featuredOnly={inline && !desktop} />}
                  </>}
                </div>
              ) : (
                <div className={`mx-auto flex w-full flex-col gap-4 pt-2 ${isFullscreenDesktop ? "max-w-4xl" : "max-w-3xl"}`}>
                  {msgs.map((m, msgIdx) => <Fragment key={`${activeConv.id}-${m.id}`}>
                    {needsTimeDivider(msgs, msgIdx) && <div className="compass-time-divider -mb-1 text-center text-[0.72rem] font-medium text-label-3" aria-hidden="true">{timeDividerLabel(m.createdAt, new Date())}</div>}
                    {m.role === "user" ? (
                    <div key={`${activeConv.id}-${m.id}`} data-chat-message-id={m.id} tabIndex={-1} className="compass-message-group flex flex-col items-end gap-0 rounded-xl">
                      {editingMsgId === m.id ? (
                        <div role="group" aria-label="Edit message" className="w-full max-w-md space-y-2 rounded-2xl bg-surface-2 p-3">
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
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <div className="flex gap-1.5">
                              <button type="button" onClick={() => setEditingMsgId(null)} className="press btn btn-sm btn-plain">Cancel</button>
                              <button
                                type="button"
                                disabled={!editDraft.trim() || running}
                                onClick={() => editPromptVersion(m.id, editDraft)}
                                className="press btn btn-sm btn-primary disabled:opacity-40"
                              >
                                Send
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <motion.div
                            initial={reduceMotion || restoredIds.has(`${activeConv.id}:${m.id}`) ? false : { opacity: 0, y: 5, scale: 0.99 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={SPRING_FAST}
                            className="ml-6 max-w-[90%] min-w-0 break-words whitespace-pre-wrap rounded-[20px] rounded-br-md bg-accent px-4 py-2.5 text-base lg:text-lg text-accent-fg"
                          >
                            {m.replyTo && <ReplyQuote tone="outgoing" reference={m.replyTo} onJump={makeReplyReference(msgs, m.replyTo.messageId, m.replyTo.segment) ? () => jumpToMessage(m.replyTo!.messageId, m.replyTo!.segment) : undefined} />}
                            <MessageGestureSurface disabled={running || Boolean(picture)} onReply={() => selectReply(m.id)} onCopy={() => void copyResponse(m.text)}>{m.text}</MessageGestureSurface>
                          </motion.div>
                          {msgs[msgIdx + 1]?.role === "agent" && msgs[msgIdx + 1]?.id === m.id + 1 && msgs[msgIdx + 1]?.agentReaction && <AgentReactionBadge emoji={msgs[msgIdx + 1].agentReaction!} />}
                          {isSeenByAgent(msgs, msgIdx) && <span className="compass-seen mr-1 mt-0.5 text-[0.72rem] leading-4 text-label-3" title="Compass has seen this message">Seen</span>}
                          <div className="flex items-center gap-1">
                            <PromptVersionPager conversation={activeConv} userId={m.id} disabled={running} onSwitch={selectPromptVersion} />
                          {!running && (
                            <div className="compass-message-actions flex items-center gap-0.5">
                            <MessageReplyButton onReply={() => selectReply(m.id)} disabled={Boolean(picture)} />
                            <button
                              type="button"
                              onClick={() => {
                                if (m.attachmentMeta?.kind === "document") {
                                  setInput(previous => previous || m.text.split("\n\nFile:")[0]);
                                  setSessionNotice("Reattach the file before sending your edited question.");
                                  return;
                                }
                                setEditingMsgId(m.id);
                                setEditDraft(m.text.replace(/\n\nPicture:\s*.*$/i, ""));
                              }}
                              aria-label="Edit prompt"
                              title="Edit prompt"
                              className="press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:text-label focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                            <MessageMoreMenu from="user" onReply={picture ? undefined : () => selectReply(m.id)} onCopy={() => void copyResponse(m.text)} onShare={() => void shareMessage(m.text, "user")} remindOptions={remindChoices} onRemind={option => remindAbout(m.text, option)} />
                            </div>
                          )}
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    isReactionOnlyMessage(m) ? null : <AgentBubble
                      key={`${activeConv.id}-${m.id}`}
                      m={m}
                      calendarActionScope={activeConv.temporary ? undefined : `${activeConv.profileId}:${activeConv.id}`}
                      conversationId={activeConv.id}
                      question={msgs[msgIdx - 1]?.role === "user" ? msgs[msgIdx - 1].text : ""}
                      cancelledQuestions={msgs[msgIdx + 1]?.role === "user" && cancelsQuestions(msgs[msgIdx + 1].text)}
                      isLatest={msgIdx === lastAgentIndex}
                      historical={restoredIds.has(`${activeConv.id}:${m.id}`)}
                      scheduleChanged={Boolean(m.snapshotStamp && currentScheduleStamp && m.snapshotStamp !== currentScheduleStamp)}
                      extraSuggestions={msgIdx === lastAgentIndex ? derivedSuggestions : []}
                      running={running}
                      geminiReady={geminiConfigured === "ready"}
                      onNavigate={dismiss}
                      onUndo={undoLayout}
                      onSuggest={(p) => handleSelectAction(formatFollowUpAction(p))}
                      onSimulationChange={syncSimulationParams}
                      onCardStateChange={(cardIdx, nextState) => handleCardStateChange(m.id, cardIdx, nextState)}
                      onCopy={() => void copyResponse(m.text)}
                      onReply={(segment) => selectReply(m.id, segment)}
                      replyDisabled={Boolean(picture) || running}
                      onReact={(emoji, segment) => reactToMessage(m.id, emoji, segment)}
                      onCopySegment={(text) => void copyResponse(text)}
                      onShare={(text) => void shareMessage(text, "agent")}
                      remindOptions={remindChoices}
                      onRemind={remindAbout}
                      onJumpFeedback={m.reactionFollowUp && buildInteractionContext(msgs, m.reactionFollowUp.target)?.reply ? () => jumpToMessage(m.reactionFollowUp!.target.messageId, m.reactionFollowUp!.target.segment) : undefined}
                      onJumpDirected={m.directedReply && validateDirectedReply(msgs, m.directedReply) ? () => jumpToMessage(m.directedReply!.messageId) : undefined}
                      onRegenerate={() => regenerateAgentMsg(m.id)}
                      onRetryDemo={() => regenerateAgentMsg(m.id, "demo")}
                      avatarSrc={avatarSource(agentProfile)}
                      avatarCustom={agentProfile.avatar === "custom"}
                      agentName={agentProfile.name}
                    />
                  )}</Fragment>)}
                  {liveConversationId && <div ref={setCallTranscript} />}
                  {liveConversationId && voiceMinimized && !preview && voiceEvent && <EventCard card={voiceEvent} previewOnly />}
                </div>
              )}
              </div>
            </div>

          <AnimatePresence>
          {showJumpLatest && (
            <motion.div key="latest" initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: 8, scale: 0.9 }} transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }} className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-start px-1">
              <button
                type="button"
                onClick={() => {
                  const el = scroller.current;
                  if (!el) return;
                  followCapRef.current = false;
                  nearBottomRef.current = true;
                  setShowJumpLatest(false);
                  followLatest();
                }}
                aria-label="Jump to latest message"
                title="Jump to latest message" className="press pointer-events-auto grid h-11 w-11 place-items-center rounded-full border border-sep bg-surface text-label shadow-sm hover:bg-surface-2"
              >
                <ArrowDown size={16} aria-hidden="true" />
              </button>
            </motion.div>
          )}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            {copyStatusText && (
              <motion.div
                key="copy-feedback"
                data-copy-feedback
                aria-hidden="true"
                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.12 } }}
                transition={{ duration: reduceMotion ? 0 : 0.15, ease: "easeOut" }}
                className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-14"
              >
                <span className="flex min-w-0 items-center gap-2 rounded-full border border-sep bg-surface px-3 py-2 text-sm font-medium text-label shadow-sm">
                  {copyStatusText.trim() === "Copied to clipboard"
                    ? <Check size={16} className="shrink-0 text-green" />
                    : <AlertCircle size={16} className="shrink-0 text-red" />}
                  {copyStatusText.trim()}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
          </div>

          <span role="status" className="sr-only">{copyStatusText}</span>

          <form onSubmit={(e) => { e.preventDefault(); if (!running && !dictationBusy) void run(input, true); }} data-chat-composer className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className={isFullscreenDesktop ? "mx-auto w-full max-w-4xl" : "w-full"}>
            {feedbackPending && <div className="mb-1 flex items-center justify-between gap-2 px-2 text-xs text-label-2"><span role="status" className="flex items-center gap-1.5"><span className="compass-feedback-dot" aria-hidden="true" />Considering your reaction...</span><button type="button" onClick={cancelReactionFeedback} aria-label="Cancel reaction follow-up" className="press min-h-8 rounded-lg px-2 hover:bg-surface-2">Cancel</button></div>}
            {pathname === "/" && !activeConv.temporary && !running && !pendingFlow && <ResumeTasks key={activeConv.id} conversationId={activeConv.id} onNavigate={dismiss} inlineTaskIds={[...Object.values(toolTasks), ...activeConv.messages.flatMap(message => message.role === "agent" ? message.cards.flatMap(card => card.kind === "tool" && card.taskId ? [card.taskId] : []) : [])]} />}
            {pendingFlow && pendingFlow.questions.length > 0 && (
              <>
                {modelQuestionsUnavailable && <p className="mb-2 text-xs text-label-2" role="status">Select an available AI model to continue these questions.</p>}
                <GuidedQuestionCard key={activeConv.id + ":" + lastAgentMsg?.id} flow={pendingFlow} onComplete={completeGuided}
                  onCancel={!running && !dictationBusy ? () => void executePromptOnConv(activeConvRef.current, "Cancel") : undefined} disabled={running || dictationBusy || modelQuestionsUnavailable} />
              </>
            )}
            {picture && (
              <div className="mb-2 flex items-center gap-3 rounded-2xl bg-surface px-2.5 py-2 ring-1 ring-sep" aria-label={picture.url ? "Attached picture" : "Attached file"}>
                {picture.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- local preview
                  <img src={picture.url} alt="" className="h-11 w-11 shrink-0 rounded-lg object-cover" />
                ) : <FileText size={20} strokeWidth={1.75} className="shrink-0 text-accent" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.85rem] font-semibold">
                    {picture.file.name || "Picture"}
                    {picture.file.size ? <span className="ml-1.5 font-normal text-label-3">({formatBytes(picture.file.size)})</span> : null}
                  </p>
                  <p className="text-[0.74rem] leading-snug text-label-2">{!picture.url
                    ? reading ? "Reading on this device…" : (picture.document?.truncated ? "Only the first 10,000 characters" : "Extracted text") + " will go to AI when you send. Use fictional data only."
                    : mode === "gemini" && geminiConfigured === "ready" ? "The configured AI provider reads this image for event details. Use a fictional poster. Not saved. Raw image is never saved." : "Stays in this browser. Demo mode cannot read pictures, so you will type the date and time. Raw image is never saved."}</p>
                </div>
                <button type="button" onClick={() => { setPendingFile(null); setPictureError(null); }} aria-label={picture.url ? "Remove picture" : "Remove file"} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-label-2"><X size={15} /></button>
              </div>
            )}
            {pictureError && <p role="alert" className="mb-2 px-2 text-[0.77rem] text-red">{pictureError}</p>}
            {prefillHint && (
              <div aria-label="Prompt completion tip" className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-1.5 text-[0.76rem] font-medium text-label">
                <span>{prefillHint}</span>
                <button
                  type="button"
                  onClick={() => { setInput(""); setPrefillHint(null); focusDesktopComposer(messageInput.current); }}
                  className="press shrink-0 text-accent underline"
                >
                  Clear
                </button>
              </div>
            )}

            <div style={activeConv.temporary ? { borderStyle: "dashed", backgroundColor: "var(--surface)", borderColor: "var(--sep)" } : undefined} className="chat-composer relative flex flex-col gap-1 rounded-[24px] border border-sep bg-surface p-2 focus-within:border-label-3">
              {replyReference && <ReplyPreview reference={replyReference} onCancel={() => { setReplyDraft(null); setPictureError(null); }} />}
              <textarea
                ref={messageInput}
                rows={1}
                value={input}
                onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); attachPicture(f); } }}
                onChange={(e) => {
                  const val = e.target.value;
                  cancelReactionFeedback();
                  setInput(val);
                  if (!val.trim()) setPrefillHint(null);
                  setDictationMessage(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!running && (input.trim() || picture) && !dictationBusy) {
                      void run(input, true);
                    }
                  }
                }}
                readOnly={dictationBusy}
                placeholder={"Message " + agentProfile.name}
                aria-label="Message Compass"
                autoFocus={!isInline && autoFocusComposer}
                className="max-h-36 w-full min-w-0 resize-none bg-transparent px-2 py-2 text-[1rem] leading-snug !outline-none placeholder:text-label-3"
              />
              <div role="group" aria-label="Message actions" className="flex items-center gap-1">
                {dictation === "listening" ? <DictationWaveform analyser={meter} /> : <>
                <AttachmentMenu disabled={running || reading} onSelect={(file, photo) => {
                  if (photo) attachPicture(file);
                  else void attachDocument(file);
                }} />
                {/* once the chat has started, the campus tools stay in reach beside the add button */}
                {msgs.length > 0 && !split && <CampusTools bar onOpen={openTool} current={lastAgentMsg?.cards.find((c) => c.kind === "tool")?.section} />}
                <span className="flex-1" />
                </>}
              <div className="shrink-0" data-mic-anchor>
              <button
                type="button"
                onClick={toggleDictation}
                disabled={running || dictation === "unsupported" || dictation === "stopping"}
                aria-label={dictation === "listening" || dictation === "starting" || dictation === "stopping" ? "Stop voice dictation" : dictation === "unsupported" ? "Voice dictation unavailable" : "Start voice dictation"}
                aria-pressed={dictation === "starting" || dictation === "listening" || dictation === "stopping"}
                aria-describedby={useRecorder ? "voice-dictation-description" : undefined}
                className={`press grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-40 ${dictation === "listening" || dictation === "starting" || dictation === "stopping" ? "bg-red-soft text-red" : "text-label-2 hover:bg-surface-2 hover:text-label"}`}
              >
                {dictation === "unsupported" ? <MicOff size={19} /> : dictation === "stopping" ? <AgentOrb state="composing" /> : dictation === "starting" || dictation === "listening" ? <Square size={20} strokeWidth={1.75} fill="currentColor" aria-hidden="true" /> : <Mic size={19} />}
              </button>
                <span id="voice-dictation-description" className="sr-only">Audio is sent to the configured AI provider for transcription.</span>
                <div
                  id="voice-dictation-hint"
                  role={dictationError ? "alert" : "status"}
                  className={showDictationStatus && dictation !== "listening"
                    ? `pointer-events-none absolute bottom-full right-0 z-20 mb-2 w-max max-w-[min(240px,calc(100vw-6rem))] rounded-full border border-sep bg-surface px-3 py-1 text-[0.76rem] font-medium shadow-md ${dictationError ? "text-red" : "text-label"}`
                    : "sr-only"}
                >
                  {dictationStatus}
                </div>
              </div>
              <button
                type={composerAction === "send" ? "submit" : "button"}
                onClick={composerAction === "stop" ? stop : composerAction === "live" ? openCall : undefined}
                aria-label={composerAction === "stop" ? "Stop" : composerAction === "live" ? liveConversationId ? "Return to voice call" : "Open live conversation" : "Send"}
                title={composerAction === "live" ? liveConversationId ? "Return to voice call" : "Start voice call" : undefined}
                disabled={composerAction === "send" && (reading || (!input.trim() && !picture) || dictationBusy)}
                data-composer-action={composerAction}
                className={`press grid h-11 w-11 shrink-0 place-items-center rounded-full disabled:opacity-30 ${composerAction === "stop" ? "bg-label text-bg" : "bg-accent text-accent-fg"}`}
              >
                <span key={composerAction} className="compass-composer-icon grid place-items-center" aria-hidden="true">
                  {composerAction === "stop" ? <Square size={14} fill="currentColor" /> : composerAction === "live" ? <Phone size={19} /> : <ArrowUp size={19} strokeWidth={2.6} />}
                </span>
              </button>
              </div>
            </div>
            </div>
          </form>
          </>}
        </div>
        )}
        </div>
      </div>
    </CallPreview.Provider>
  );

  return (
    <>
      {inline && (
        <aside ref={todaySlot} id="today-chat" role="presentation" className="today-agent">
          <dialog ref={todayWindow} role={todayFullscreen ? "dialog" : "complementary"} aria-label="Compass assistant" aria-modal={todayFullscreen || undefined}
            onCancel={(event) => { event.preventDefault(); if (historyOpen) setHistoryOpen(false); else if (showTeams) setShowTeams(false); else if (editingMsgId !== null) setEditingMsgId(null); else switchLayoutMode("side"); }}
            className="compass-today-window" style={{ display: "flex", flexDirection: "column", flex: "1 1 auto", minHeight: 0, minWidth: 0, padding: 0, border: 0, borderRadius: "inherit", background: "var(--surface)", color: "var(--label)", overflow: "hidden", position: "relative", margin: 0, width: "100%", maxWidth: "none", maxHeight: "none" }}>
            {content}
          </dialog>
        </aside>
      )}
      {!inline && <Sheet
        open={agentOpen}
        onClose={dismiss}
        onEscape={() => {
          if (showTeams) { if (historyOpen) setHistoryOpen(false); else setShowTeams(false); return true; }
          if (!desktop && historyOpen) { setHistoryOpen(false); return true; }
          if (editingMsgId !== null) { setEditingMsgId(null); return true; }
          if (split) { if (historyOpen) setHistoryOpen(false); else if ("scene" in split) dismissTour(); else backFromTool(split); return true; }
          return false;
        }}
        label="Compass assistant"
        wide
        expanded={isFullscreenDesktop || Boolean(split)}
        desktopEntrance="left"
        edgeToEdgeOnMobile
        panelWidthClass={panelWidthClass}
        surfaceClassName="compass-assistant-surface"
      >
        {content}
      </Sheet>}
      {isOpen && creatingGroup && <div className="teams-root group-dialog-host">
        <ChatSettings agents={workspace.agents} close={() => setCreatingGroup(false)} save={createGroup} />
      </div>}
      {isOpen && profileOpen && <AgentProfileDialog profile={agentProfile} onClose={() => setProfileOpen(false)}/>}
      {isOpen && liveConversationId === activeConv.id && <LiveConversation key={liveConversationId} tourControl={tourControl} dismissTour={dismissTour} callBar={cover ? toolCallBar : hideSplitChat ? null : callBar} callTranscript={cover ? null : callTranscript} callAudio={callAudio} temporary={Boolean(activeConv.temporary)} initialProfile={agentProfile} studentFirst={studentFirst} activeQuestion={voiceQuestion ? { id: voiceQuestion.id, flow: voiceQuestion.flow } : null} toolOverlay={Boolean(cover)} minimized={voiceMinimized} onMinimizedChange={setVoiceMinimized} onDiscard={id => voiceActions.current.delete(id)} onCampusTool={handleVoiceTool} onTurnComplete={handleVoiceTurnComplete} onAnswerQuestion={handleVoiceAnswerQuestion} onClose={finishLiveConversation}/>}
    </>
  );
}

function PromptVersionPager({ conversation, userId, disabled, onSwitch }: {
  conversation: ConversationRecord; userId: number; disabled: boolean; onSwitch: (id: number, direction: -1 | 1) => void;
}) {
  const position = promptVersionPosition(conversation, userId);
  if (!position) return null;
  return <div role="group" aria-label="Prompt versions" className="flex items-center text-xs tabular-nums text-label-2">
    <button type="button" aria-label="Previous version" disabled={disabled || position.index === 0} onClick={() => onSwitch(userId, -1)} className="press grid h-10 w-10 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-30"><ChevronLeft size={16}/></button>
    <span aria-live="polite" className="min-w-9 text-center">{position.index + 1}/{position.count}</span>
    <button type="button" aria-label="Next version" disabled={disabled || position.index === position.count - 1} onClick={() => onSwitch(userId, 1)} className="press grid h-10 w-10 place-items-center rounded-lg hover:bg-surface-2 disabled:opacity-30"><ChevronRight size={16}/></button>
  </div>;
}

function AgentBubble({
  m, question, cancelledQuestions,
  calendarActionScope,
  conversationId,
  isLatest,
  historical,
  scheduleChanged,
  extraSuggestions,
  running,
  geminiReady,
  onNavigate,
  onUndo,
  onSuggest,
  onSimulationChange,
  onCardStateChange,
  onCopy,
  onReply,
  onReact,
  onCopySegment,
  onShare,
  remindOptions,
  onRemind,
  onJumpFeedback,
  onJumpDirected,
  replyDisabled,
  onRegenerate,
  onRetryDemo,
  avatarSrc,
  avatarCustom,
  agentName,
}: {
  m: PersistedAgentMessage;
  question: string;
  cancelledQuestions: boolean;
  calendarActionScope?: string;
  conversationId: string;
  isLatest: boolean;
  historical: boolean;
  scheduleChanged: boolean;
  extraSuggestions: string[];
  running: boolean;
  geminiReady: boolean;
  onNavigate: () => void;
  onUndo: (b: WidgetPref[]) => void;
  onSuggest: (p: string) => void;
  onSimulationChange: (p: SimulationParams) => void;
  onCardStateChange: (cardIndex: number, state: CardResolutionState | null) => void;
  onCopy: () => void;
  onReply: (segment?: number) => void;
  onReact: (emoji: MessageReaction, segment?: number) => void;
  onCopySegment: (text: string) => void;
  onShare: (text: string) => void;
  remindOptions: readonly RemindOption[];
  onRemind: (text: string, option: RemindOption) => void;
  onJumpFeedback?: () => void;
  onJumpDirected?: () => void;
  replyDisabled: boolean;
  onRegenerate: () => void;
  onRetryDemo: () => void;
  avatarSrc: string;
  avatarCustom: boolean;
  agentName: string;
}) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const suggest = m.cards.find((c): c is Extract<AgentCard, { kind: "suggest" }> => c.kind === "suggest");
  const summary = stepsSummary(m.tools);
  // Once finished, a reply with no tool call has nothing to show: no empty "0 steps" toggle.
  const hasTrace = m.done ? summary !== null : m.plan.length > 0 || m.tools.length > 0;
  const traceRef = useRef<HTMLDivElement>(null);
// Opening grows the message under the composer, so bring it back into view once the expand animation has finished.
  const revealTrace = () => traceRef.current?.scrollIntoView({ block: "nearest" });
  const activity = deriveAgentActivity(m);

  const rawSuggestions = isLatest && !running && m.done && m.status !== "error" ? (suggest?.prompts ?? extraSuggestions) : [];
  const suggestions = rawSuggestions.map((p) => formatFollowUpAction(p));

  const showTextBubble = Boolean(m.text && (!m.cards.some(c => c.kind === "smart-gap" || c.kind === "day-recovery") || /Offline demo mode|Model fallback/i.test(m.text)));
  // Derive from the final reply, never the prompt. Keep persisted card indices
  // stable for undo, regeneration and restored conversations.
  const places = useMemo(() => process.env.NEXT_PUBLIC_LOCAL_TOUR === "yes" ? replyPlaces(m) : [], [m]);
  const actionsAfterCards = !showTextBubble || m.cards.some(c => c.kind === "rooms");
  const inlineDeadline = showTextBubble && !m.segments?.length ? m.cards.find(c => c.kind === "due-today") : undefined;
  const renderActions = (text: string, reaction: MessageReaction | undefined, attached: boolean, segment?: number) => {
    const reply = () => onReply(segment);
    const react = (emoji: MessageReaction) => onReact(emoji, segment);
    const copy = segment === undefined ? onCopy : () => onCopySegment(text);
    return <div className="compass-message-actions flex items-center gap-0.5">
      <MessageReactionControl reaction={reaction} onReact={react} disabled={running} attached={attached} />
      <MessageReplyButton onReply={reply} disabled={replyDisabled} />
      <MessageMoreMenu from="agent" reaction={reaction} onReact={running ? undefined : react} onReply={replyDisabled ? undefined : reply} onCopy={copy} onShare={() => onShare(text)} remindOptions={remindOptions} onRemind={option => onRemind(text, option)} />
    </div>;
  };

  const traceDisclosure = hasTrace ? (
        <div ref={traceRef} className="scroll-mb-4 w-full max-w-[66ch] self-start overflow-hidden">
          <button type="button" onClick={() => setOpen(!open)} aria-label={m.done ? `${summary}. ${open ? "Hide" : "Show"} details` : activity.label} aria-expanded={open} className={`press-row inline-flex min-h-[44px] max-w-full items-center gap-1.5 rounded-lg px-1 text-left text-[0.78rem] font-medium ${m.done ? "text-label-3" : "text-label-2"}`}>
            {!m.done && activity.orbState && <AgentOrb state={activity.orbState} />}
            <span className="min-w-0 [overflow-wrap:anywhere]">{m.done ? summary : activity.label}</span>
            <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .25s" }} />
          </button>
          {!m.done && <span role="status" className="sr-only">{activity.label}</span>}
          <AnimatePresence initial={false}>
            {open && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} onAnimationComplete={() => { if (open) revealTrace(); }} className="overflow-hidden">
                {!m.done && m.plan.length > 0 && <ol className="ml-2 space-y-1.5 border-l border-sep py-1 pl-3.5">
                  {m.plan.map((p, i) => (
                    <li key={p} className="flex items-center gap-2 text-[0.82rem]" style={{ color: i <= m.step ? "var(--label)" : "var(--label-3)" }}>
                      <span className="grid h-4 w-4 shrink-0 place-items-center">
                        {i < m.step ? <Check size={13} className="text-green" strokeWidth={3} /> : i === m.step ? <Loader2 size={13} className="animate-spin text-accent" /> : <span className="h-1.5 w-1.5 rounded-full bg-label-3" />}
                      </span>
                      {p}
                    </li>
                  ))}
                </ol>}
                {m.tools.length > 0 && (
                  <ul aria-label="What Compass ran" className="ml-2 space-y-3 border-l border-sep py-1 pl-3.5">
                    {m.tools.map((t) => (
                      <motion.li key={t.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={SPRING_FAST} className="flex items-start gap-2.5 text-[0.82rem] leading-[1.4]">
                        <span className="mt-0.5 shrink-0">{t.status === "running" ? <Loader2 size={13} className="animate-spin text-accent" /> : t.status === "stopped" ? <Square size={12} className="text-orange" /> : <Check size={13} className="text-green" strokeWidth={3} />}</span>
                        <span className="min-w-0 break-words text-label-2">
                          <span className="font-semibold text-label">{toolLabel(t.tool)}</span>
                          {t.output && <span className="mt-0.5 line-clamp-3 block text-label-2">{t.tool === "ask_guided_questions" && (t.output === "Waiting for the student's answers" || t.output === "Asked the student for details")
                            ? cancelledQuestions ? "Asked for details. Cancelled." : isLatest && m.status === "complete" && m.cards.some(c => c.kind === "model-questions") ? "Waiting for your answers" : "Asked for details earlier. No longer waiting."
                            : t.output}</span>}
                          <details className="group/detail">
                            <summary className="press-row inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-[0.75rem] font-medium text-label-3 [&::-webkit-details-marker]:hidden">Details <ChevronDown size={12} aria-hidden className="transition-transform group-open/detail:rotate-180 motion-reduce:transition-none" /></summary>
                            <span className="block pb-1 text-xs text-label-3">Input: {t.input}</span>
                            {t.elapsedMs !== undefined && <span className="block text-xs text-label-3">Runtime: {t.elapsedMs < 1 ? "<1" : t.elapsedMs} ms</span>}
                            <span className="block pt-1 text-xs text-label-3">Simulated records. No university account was accessed.</span>
                          </details>
                        </span>
                      </motion.li>
                    ))}
                  </ul>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
  ) : null;

  return (
    <div className="compass-agent-row flex min-w-0 items-start gap-2">
    {/* the avatar sits beside the reply like a contact in a messaging app; it is decoration, the name is in the header */}
    <Image src={avatarSrc} unoptimized={avatarCustom} alt="" width={28} height={28} className="compass-chat-avatar mt-0.5 size-7 shrink-0 rounded-full object-cover" title={agentName} />
    <div data-agent-response={m.id} data-latest-agent-response={isLatest ? "true" : undefined} data-chat-message-id={m.id} tabIndex={-1} className="compass-message-group flex min-w-0 flex-1 flex-col gap-2 rounded-xl">
      {!m.done && (
        <ActiveProcessingRegion active={activity.borderBeam} phase={activity.phase}>
          {traceDisclosure ?? (
            <div role="status" className="flex items-center gap-2 py-1 text-sm text-label-2">
              {activity.orbState && <AgentOrb state={activity.orbState} />}
              <span>{activity.label}</span>
            </div>
          )}
        </ActiveProcessingRegion>
      )}
      {!m.done && !m.text && !m.segments?.length && !m.cards.length && (
        <div className="compass-typing inline-flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-3" role="status" aria-label={`${agentName} is typing`}>
          <span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" />
        </div>
      )}

      <CampusAccess zh={/[\u3400-\u9fff]/.test(question)} latest={isLatest} expanded={Boolean(officialRequest(question))} changed={scheduleChanged} systems={requiredServices(question, m.tools.map(t => t.tool), m.cards.map(c => c.kind))} />
      {m.directedReply && <div className="max-w-[92%]"><ReplyQuote reference={m.directedReply} onJump={onJumpDirected} /></div>}
      {m.reactionFollowUp && <div className="max-w-[92%]"><div className="mb-1 text-xs text-label-2">Following up on your {m.reactionFollowUp.emoji} reaction</div><ReplyQuote reference={m.reactionFollowUp.target} onJump={onJumpFeedback} /></div>}

      {m.segments?.length ? <div className="flex flex-col items-start gap-1">
        {m.segments.map((segment, index) => <div key={index} data-chat-segment-id={`${m.id}:${index}`} data-fresh={historical ? undefined : "true"} tabIndex={-1} className="compass-segment compass-message-group max-w-[96%] min-w-0 rounded-2xl">
          <div className="rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2.5">
            <MessageGestureSurface disabled={replyDisabled || !m.done} onReply={() => onReply(index)} reaction={segment.reaction} onReact={emoji => onReact(emoji, index)} onCopy={() => onCopySegment(segment.text)}><AgentText value={segment.text} /></MessageGestureSurface>
          </div>
          {renderActions(segment.text, segment.reaction, true, index)}
        </div>)}
      </div> : showTextBubble && (
        <div className="min-w-0">
          <div className="compass-agent-bubble w-fit max-w-[96%] min-w-0 rounded-2xl rounded-bl-md bg-surface-2 px-3.5 py-2.5">
            <MessageGestureSurface disabled={replyDisabled || !m.done} onReply={onReply} reaction={m.reaction} onReact={onReact} onCopy={onCopy}>
              <AgentText value={m.text} />
            </MessageGestureSurface>
            {inlineDeadline && <AgentCardView card={inlineDeadline} onNavigate={onNavigate} />}
          </div>
          {m.done && !actionsAfterCards && m.text.trim() && renderActions(m.text, m.reaction, true)}
        </div>
      )}

      {m.cards.map((c, i) => c === inlineDeadline || c.kind === "suggest" || c.kind === "guided-questions" || c.kind === "model-questions" ? null : (
        <motion.div data-agent-card-reveal key={`${m.id}-${i}`} initial={historical || !isLatest || reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : 0.16 }}>
          <AgentCardView
            card={c}
            onNavigate={onNavigate}
            onUndoLayout={c.kind === "layout" ? () => onUndo(c.before) : undefined}
            onSimulationChange={c.kind === "what-if" ? onSimulationChange : undefined}
            lifecycle={{
              conversationId,
              historical,
              calendarActionId: calendarActionScope && `${calendarActionScope}:${m.id}:${i}`,
              cardState: m.cardStates?.[i],
              onCardStateChange: (next) => onCardStateChange(i, next),
              scheduleChanged,
              onRecheck: c.kind === "smart-gap" ? onRegenerate : undefined,
            }}
          />
        </motion.div>
      ))}

      {places.length > 0 && <div className="min-w-0 divide-y divide-sep" data-reply-places="">
        {places.map(item => item.kind === "photo" ? (
          <section key={item.scene} aria-label={item.label} className="flex flex-wrap items-center justify-between gap-2 py-3 [&>button]:min-h-11!">
            <span className="font-semibold">{item.label}</span>
            <CampusTour place={`scene-${item.scene}`} from="chat" />
          </section>
        ) : <AgentCardView key={item.room?.code ?? item.place.id} card={item} onNavigate={onNavigate} lifecycle={{conversationId}} />)}
      </div>}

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

      {m.done && (traceDisclosure || (actionsAfterCards && m.text.trim() && !m.segments?.length)) && (
        <div className="flex flex-wrap items-start gap-x-2">
          {traceDisclosure}
          {actionsAfterCards && m.text.trim() && !m.segments?.length && renderActions(m.text, m.reaction, false)}
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Suggested follow-ups">
          {suggestions.map((s) => (
            <button
              key={`${s.label}:${s.prompt}`}
              type="button"
              title={s.prompt}
              onClick={() => onSuggest(s.prompt)}
              className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-sep/80 bg-surface px-3.5 py-2 text-[0.84rem] font-medium text-label hover:bg-surface-2"
            >
              <ActionIcon name={s.label === "Plan a break" ? "clock" : s.label === "Recover my day" ? "calendar-clock" : s.label === "Plan my week" ? "calendar-days" : s.label === "Upcoming deadlines" ? "list-todo" : "compass"} size={16} className="shrink-0 text-accent" />
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}

