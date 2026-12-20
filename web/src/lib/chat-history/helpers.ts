import { sanitizeMessageReaction, sanitizeReplyReference, sanitizePersistedSegments, sanitizeReactionFollowUp, validateDirectedReply } from "./interactions.ts";
import { STUDENT, type Assignment } from "../data/academics.ts";
import { bindConversationMemory, createSessionMemory, sanitizeAgentMemory, updateMemoryFromTurn, type AgentSessionMemory } from "../agent-memory.ts";
import {
  CONVERSATION_SCHEMA_VERSION,
  MAX_CONVERSATIONS_PER_PROFILE,
  MAX_MESSAGES_PER_CONVERSATION,
  MAX_PROMPT_VERSION_GROUPS, MAX_PROMPT_VERSIONS, MAX_ARCHIVED_VERSION_MESSAGES,
  type PromptVersionGroup,
  type CardResolutionState,
  type ChatToolRow,
  type ConversationDateBucket,
  type ConversationRecord,
  type ConversationSearchMatch,
  type PersistedAgentMessage,
  type PersistedChatMessage,
} from "./types.ts";

const MY_OFFSET_MS = 8 * 3_600_000;
const DAY_MS = 86_400_000;

const cleanInline = (raw: unknown, max = 4000): string =>
  typeof raw === "string"
    ? [...raw]
        .map((ch) => (ch.charCodeAt(0) < 32 && ch !== "\n" ? " " : ch.charCodeAt(0) === 127 ? " " : ch))
        .join("")
        .replace(/[\u00b7\u2022\u2027\u2219\u30fb\u22c5]/g, ",")
        .replace(/[\u2013\u2014\u2015]/g, "-")
        .trim()
        .slice(0, max)
    : "";

const cleanTitle = (raw: unknown, max = 80): string =>
  cleanInline(raw, max).replace(/\s+/g, " ").trim();

export function createConversationId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `conv-${ts}-${rand}`;
}

export function createConversation(
  profileId = STUDENT.id,
  options?: {
    id?: string;
    temporary?: boolean;
    title?: string;
    titleSource?: "auto" | "user";
    branchedFromId?: string;
    nowIso?: string;
    scheduleStamp?: string;
  },
): ConversationRecord {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const id = options?.id ?? createConversationId();
  return {
    version: CONVERSATION_SCHEMA_VERSION,
    id,
    profileId,
    title: options?.title ? cleanTitle(options.title, 80) : options?.temporary ? "Temporary chat" : "New chat",
    titleSource: options?.titleSource ?? "auto",
    createdAt: nowIso,
    updatedAt: nowIso,
    pinned: false,
    archived: false,
    ...(options?.temporary ? { temporary: true } : {}),
    ...(options?.branchedFromId ? { branchedFromId: options.branchedFromId } : {}),
    messages: [],
    memory: bindConversationMemory(createSessionMemory(profileId, options?.scheduleStamp ?? ""), profileId, id, options?.temporary ?? false),
  };
}

const CARD_FALLBACK_TITLES: Record<string, string> = {
  "smart-gap": "Break time check",
  "what-if": "What-if simulation",
  "day-recovery": "Day recovery plan",
  bookings: "Library bookings",
  rooms: "Library room search",
  "my-clubs": "Club memberships",
  clubs: "Campus clubs",
  "plan-entry": "Calendar entry",
  "study-plan": "Study plan",
  "due-today": "Assignments due today",
  deadlines: "Assignment deadlines",
  "upcoming-events": "Upcoming campus events",
  "event-fit": "Event fit check",
  updates: "Schedule updates",
  exams: "Exam schedule",
  fees: "Tuition fees",
};

export function generateConversationTitle(prompt: string, cardKind?: string): string {
  let text = cleanTitle(prompt, 200)
    .replace(/\n\nPicture:\s*.*$/i, "")
    .replace(/[?!.]+$/g, "")
    .trim();

  text = text
    .replace(/^(?:hey compass|hi compass|compass|please|can you please|can you|could you|would you|tell me|help me|i want to know|i need to)\s+/i, "")
    .replace(/^(?:check|show me|find me|find)\s+/i, "")
    .trim();

  if (!text) {
    return (cardKind && CARD_FALLBACK_TITLES[cardKind]) || "New chat";
  }

  const capitalized = text.charAt(0).toUpperCase() + text.slice(1);
  if (capitalized.length <= 48) return capitalized;

  const sliced = capitalized.slice(0, 48);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace >= 20 ? sliced.slice(0, lastSpace) : sliced).trim() + "...";
}

export function previewOfConversation(conv: ConversationRecord): string {
  const last = [...conv.messages].reverse().find((m) => cleanInline(m.text, 200).length > 0);
  if (!last) return conv.temporary ? "Not saved in browser history" : "No messages yet";
  const single = last.text
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (single.length <= 86) return single;
  const cut = single.slice(0, 86);
  const sp = cut.lastIndexOf(" ");
  return (sp >= 30 ? cut.slice(0, sp) : cut).trim() + "...";
}

function malaysiaYmd(ms: number): string {
  const d = new Date(ms + MY_OFFSET_MS);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

function malaysiaDayNumber(isoOrMs: string | number): number {
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return 0;
  const ymd = malaysiaYmd(ms);
  return Math.floor(Date.parse(`${ymd}T00:00:00Z`) / DAY_MS);
}

export function groupConversationsByDate(
  conversations: readonly ConversationRecord[],
  nowMs = Date.now(),
): Array<{ bucket: ConversationDateBucket; items: ConversationRecord[] }> {
  const visible = conversations
    .filter((c) => !c.archived && !c.temporary)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const todayDay = malaysiaDayNumber(nowMs);
  const groups: Record<ConversationDateBucket, ConversationRecord[]> = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    "Previous 7 days": [],
    Older: [],
  };

  for (const conv of visible) {
    if (conv.pinned) {
      groups.Pinned.push(conv);
      continue;
    }
    const convDay = malaysiaDayNumber(conv.updatedAt);
    const diff = todayDay - convDay;
    if (diff <= 0) groups.Today.push(conv);
    else if (diff === 1) groups.Yesterday.push(conv);
    else if (diff <= 7) groups["Previous 7 days"].push(conv);
    else groups.Older.push(conv);
  }

  const order: ConversationDateBucket[] = ["Pinned", "Today", "Yesterday", "Previous 7 days", "Older"];
  return order
    .filter((bucket) => groups[bucket].length > 0)
    .map((bucket) => ({ bucket, items: groups[bucket] }));
}

function makeSnippet(text: string, qLower: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const idx = flat.toLowerCase().indexOf(qLower);
  if (idx === -1) return flat.slice(0, 86);
  const start = Math.max(0, idx - 26);
  const end = Math.min(flat.length, idx + qLower.length + 52);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < flat.length ? "..." : "";
  return `${prefix}${flat.slice(start, end).trim()}${suffix}`;
}

export function searchConversations(
  conversations: readonly ConversationRecord[],
  query: string,
  options?: { includeArchived?: boolean },
): ConversationSearchMatch[] {
  const includeArchived = options?.includeArchived ?? false;
  const pool = conversations
    .filter((c) => !c.temporary && (includeArchived ? c.archived : !c.archived))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });

  const q = query.trim().toLowerCase();
  if (!q) {
    return pool.map((conversation) => ({
      conversation,
      snippet: previewOfConversation(conversation),
      matchedIn: "title",
    }));
  }

  const matches: ConversationSearchMatch[] = [];
  for (const conversation of pool) {
    if (conversation.title.toLowerCase().includes(q)) {
      matches.push({
        conversation,
        snippet: previewOfConversation(conversation),
        matchedIn: "title",
      });
      continue;
    }
    const hitMsg = [...conversation.messages]
      .reverse()
      .find((m) => m.text.toLowerCase().includes(q));
    if (hitMsg) {
      matches.push({
        conversation,
        snippet: makeSnippet(hitMsg.text, q),
        matchedIn: "message",
      });
    }
  }
  return matches;
}

function sanitizeTools(raw: unknown): ChatToolRow[] {
  if (!Array.isArray(raw)) return [];
  const out: ChatToolRow[] = [];
  for (const item of raw.slice(0, 20)) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const id = cleanTitle(t.id, 60);
    const tool = cleanTitle(t.tool, 60);
    if (!id || !tool) continue;
    const status = t.status === "running" ? "stopped" : t.status === "stopped" ? "stopped" : "done";
    out.push({
      id,
      tool,
      input: cleanInline(t.input, 200) || "Fictional demo data",
      status,
      ...(typeof t.output === "string" ? { output: cleanInline(t.output, 400) } : {}),
      ...(typeof t.elapsedMs === "number" && Number.isFinite(t.elapsedMs) ? { elapsedMs: Math.max(0, Math.round(t.elapsedMs)) } : {}),
    });
  }
  return out;
}

function sanitizeCardStates(raw: unknown): Record<number, CardResolutionState> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<number, CardResolutionState> = {};
  for (const [k, v] of Object.entries(raw)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || !v || typeof v !== "object") continue;
    const entry = v as Record<string, unknown>;
    if (entry.status !== "saved" && entry.status !== "rejected" && entry.status !== "applied") continue;
    out[idx] = {
      status: entry.status,
      summary: cleanTitle(entry.summary, 200) || "Completed",
      at: cleanTitle(entry.at, 40) || new Date().toISOString(),
      ...(typeof entry.savedId === "string" && entry.savedId.trim() ? { savedId: cleanTitle(entry.savedId, 120) } : {}),
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeMessage(raw: unknown, fallbackIdx: number): PersistedChatMessage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  const id = typeof m.id === "number" && Number.isFinite(m.id) ? Math.round(m.id) : fallbackIdx + 1;
  const createdAt = typeof m.createdAt === "string" && Number.isFinite(Date.parse(m.createdAt)) ? m.createdAt : new Date().toISOString();

  if (m.role === "user") {
    const text = cleanInline(m.text, 2000);
    const replyTo = sanitizeReplyReference(m.replyTo);
    if (!text) return null;
    let attachmentMeta: { kind: "image" | "document"; name: string; sizeBytes?: number } | undefined;
    if (m.attachmentMeta && typeof m.attachmentMeta === "object" && !Array.isArray(m.attachmentMeta)) {
      const a = m.attachmentMeta as Record<string, unknown>;
      const name = cleanTitle(a.name, 80);
      if ((a.kind === "image" || a.kind === "document") && name) {
        attachmentMeta = {
          kind: a.kind,
          name,
          ...(typeof a.sizeBytes === "number" && Number.isFinite(a.sizeBytes) ? { sizeBytes: Math.max(0, Math.round(a.sizeBytes)) } : {}),
        };
      }
    }
    return {
      id,
      role: "user",
      text,
      createdAt,
      ...(attachmentMeta ? { attachmentMeta } : {}),
      ...(replyTo && replyTo.messageId < id ? { replyTo } : {}),
    };
  }

  if (m.role === "agent") {
    const plan = Array.isArray(m.plan) ? m.plan.map((p) => cleanTitle(p, 160)).filter(Boolean).slice(0, 12) : [];
    const step = typeof m.step === "number" && Number.isFinite(m.step) ? Math.max(-1, Math.min(plan.length, Math.round(m.step))) : plan.length;
    const cards = Array.isArray(m.cards)
      ? (m.cards.filter((c): c is PersistedAgentMessage["cards"][number] => Boolean(c && typeof c === "object" && !Array.isArray(c) && typeof (c as Record<string, unknown>).kind === "string"))).slice(0, 8)
      : [];
    const cardStates = sanitizeCardStates(m.cardStates);
    const reaction = sanitizeMessageReaction(m.reaction);
    const status = m.status === "stopped" || m.status === "error" || m.status === "complete" ? m.status : "complete";
    const segments = m.done === true && status === "complete" && !cards.length ? sanitizePersistedSegments(m.segments, cleanInline(m.text, 4000)) : undefined;
    const directedReply = m.done === true && status === "complete" && !cards.length && cleanInline(m.text, 4000) ? sanitizeReplyReference(m.directedReply, 400) : undefined;
    const reactionFollowUp = m.done === true && status === "complete" && !cards.length && cleanInline(m.text, 4000) && (!Array.isArray(m.tools) || !m.tools.length) ? sanitizeReactionFollowUp(m.reactionFollowUp) : undefined;
    const agentReaction = m.done === true && status === "complete" && !cards.length && (!Array.isArray(m.tools) || !m.tools.length) ? sanitizeMessageReaction(m.agentReaction) : undefined;
    return {
      id,
      role: "agent",
      plan,
      step,
      tools: sanitizeTools(m.tools),
      text: cleanInline(m.text, 4000),
      cards,
      ...(cardStates ? { cardStates } : {}),
      ...(agentReaction ? { agentReaction } : {}),
      ...(m.feedbackAttempted === true ? { feedbackAttempted: true } : {}),
      ...(reactionFollowUp && reactionFollowUp.target.messageId < id && !agentReaction ? { reactionFollowUp } : {}),
      ...(directedReply?.role === "user" && directedReply.messageId < id && !agentReaction && !reactionFollowUp && !segments ? { directedReply } : {}),
      ...(segments && !agentReaction ? { segments } : {}),
      ...(reaction ? { reaction, ...(typeof m.reactionAt === "string" && Number.isFinite(Date.parse(m.reactionAt)) ? { reactionAt: m.reactionAt } : {}) } : {}),
      done: true,
      status,
      ...(typeof m.errorMessage === "string" && m.errorMessage.trim() ? { errorMessage: cleanTitle(m.errorMessage, 240) } : {}),
      ...(m.mode === "gemini" || m.mode === "demo" ? { mode: m.mode } : {}),
      ...(typeof m.model === "string" && m.model.trim() ? { model: cleanTitle(m.model, 80) } : {}),
      createdAt,
      ...(typeof m.elapsedMs === "number" && Number.isFinite(m.elapsedMs) ? { elapsedMs: Math.max(0, Math.round(m.elapsedMs)) } : {}),
      ...(typeof m.snapshotStamp === "string" ? { snapshotStamp: cleanTitle(m.snapshotStamp, 400) } : {}),
    };
  }

  return null;
}

export function sanitizeConversationRecord(
  raw: unknown,
  expectedProfileId = STUDENT.id,
): ConversationRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (r.profileId !== expectedProfileId) return null;
  const id = cleanTitle(r.id, 80);
  if (!id || r.temporary === true) return null;

  const createdAt = typeof r.createdAt === "string" && Number.isFinite(Date.parse(r.createdAt)) ? r.createdAt : new Date().toISOString();
  const updatedAt = typeof r.updatedAt === "string" && Number.isFinite(Date.parse(r.updatedAt)) ? r.updatedAt : createdAt;

  const rawMessages = Array.isArray(r.messages) ? r.messages.slice(-MAX_MESSAGES_PER_CONVERSATION) : [];
  const messages: PersistedChatMessage[] = [];
  for (let i = 0; i < rawMessages.length; i++) {
    const cleanMsg = sanitizeMessage(rawMessages[i], i);
    if (cleanMsg) {
      if (cleanMsg.role === "agent" && cleanMsg.agentReaction && (messages.at(-1)?.role !== "user" || messages.at(-1)?.id !== cleanMsg.id - 1)) {
        if (!cleanMsg.text && !cleanMsg.cards.length) continue;
        delete cleanMsg.agentReaction;
      }
      if (cleanMsg.role === "agent" && cleanMsg.reactionFollowUp) {
        const source = messages.at(-1);
        if (source?.role !== "agent" || source.id !== cleanMsg.reactionFollowUp.target.messageId || !source.feedbackAttempted) continue;
      }
      if (cleanMsg.role === "agent" && cleanMsg.directedReply && !validateDirectedReply(messages, cleanMsg.directedReply)) delete cleanMsg.directedReply;
      messages.push(cleanMsg);
    }
  }

  const sanitizedMemory = bindConversationMemory(sanitizeAgentMemory(r.memory, expectedProfileId) ?? createSessionMemory(expectedProfileId), expectedProfileId, id);
  // Optional additive field: older v1 conversations still load unchanged.
  const promptVersions: PromptVersionGroup[] = [];
  let archivedCount = 0;
  const versionIds = new Set<number>();
  if (Array.isArray(r.promptVersions)) for (const rawGroup of r.promptVersions.slice(0, MAX_PROMPT_VERSION_GROUPS)) {
    if (!rawGroup || !Array.isArray(rawGroup.versions)) continue;
    const versions: PromptVersionGroup["versions"] = [];
    const groupIds = new Set<number>();
    for (const v of rawGroup.versions.slice(0, MAX_PROMPT_VERSIONS)) {
      if (!v || !Number.isSafeInteger(v.userId) || v.userId <= 0 || versionIds.has(v.userId) || groupIds.has(v.userId)) continue;
      const userId: number = v.userId;
      if (Array.isArray(v.tail)) {
        const tail = v.tail.slice(0, MAX_MESSAGES_PER_CONVERSATION).map(sanitizeMessage).filter((m: PersistedChatMessage | null): m is PersistedChatMessage => m !== null);
        if (tail[0]?.role !== "user" || tail[0].id !== userId || archivedCount + tail.length > MAX_ARCHIVED_VERSION_MESSAGES) continue;
        archivedCount += tail.length;
        versions.push({ userId, tail, memory: bindConversationMemory(sanitizeAgentMemory(v.memory, expectedProfileId) ?? createSessionMemory(expectedProfileId), expectedProfileId, id) });
      } else versions.push({ userId });
      groupIds.add(userId);
    }
    if (versions.length > 1) {
      for (const v of versions) versionIds.add(v.userId);
      promptVersions.push({ versions });
    }
  }

  const titleSource = r.titleSource === "user" ? "user" : "auto";
  const firstUser = messages.find((m) => m.role === "user");
  const title = cleanTitle(r.title, 80) || (firstUser ? generateConversationTitle(firstUser.text) : "New chat");

  return {
    version: CONVERSATION_SCHEMA_VERSION,
    id,
    profileId: expectedProfileId,
    title,
    titleSource,
    createdAt,
    updatedAt,
    pinned: r.pinned === true,
    archived: r.archived === true,
    ...(typeof r.branchedFromId === "string" && r.branchedFromId.trim() ? { branchedFromId: cleanTitle(r.branchedFromId, 80) } : {}),
    ...(promptVersions.length ? { promptVersions } : {}),
    ...(typeof r.memoryClearedThroughId === "number" && Number.isSafeInteger(r.memoryClearedThroughId) && r.memoryClearedThroughId >= 0 ? { memoryClearedThroughId: r.memoryClearedThroughId } : {}),
    messages,
    memory: sanitizedMemory,
  };
}

export function pruneConversations(
  list: readonly ConversationRecord[],
  limit = MAX_CONVERSATIONS_PER_PROFILE,
): ConversationRecord[] {
  const dedup = new Map<string, ConversationRecord>();
  for (const item of list) {
    if (!item.temporary) dedup.set(item.id, item);
  }
  const all = [...dedup.values()];
  if (all.length <= limit) {
    return all.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  const pinned = all.filter((c) => c.pinned).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  if (pinned.length >= limit) {
    return pinned.slice(0, limit);
  }

  const unpinnedActive = all
    .filter((c) => !c.pinned && !c.archived)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const unpinnedArchived = all
    .filter((c) => !c.pinned && c.archived)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  let remaining = limit - pinned.length;
  const keptActive = unpinnedActive.slice(0, remaining);
  remaining -= keptActive.length;
  const keptArchived = remaining > 0 ? unpinnedArchived.slice(0, remaining) : [];

  return [...pinned, ...keptActive, ...keptArchived].sort(
    (a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
  );
}

/**
 * Reconstructs bounded session memory strictly from the supplied message prefix,
 * ensuring conversation editing/branching or regenerating never leaks later turns.
 */
export function rebuildMemoryForMessages(
  messages: readonly PersistedChatMessage[],
  profileId: string,
  scheduleStamp: string,
  assignments?: readonly Assignment[],
): AgentSessionMemory {
  let mem = createSessionMemory(profileId, scheduleStamp);
  for (let i = 0; i < messages.length; i++) {
    const cur = messages[i];
    if (cur.role !== "user") continue;
    const next = messages[i + 1];
    if (!next || next.role !== "agent" || !next.done || next.status === "error" || next.status === "stopped") continue;
    const toolFree = next.status === "complete" && next.mode === "gemini" && next.tools.length === 0 && next.cards.length === 0 && !cur.attachmentMeta && !/^\*\*Offline demo mode:/i.test(next.text);
    const stale = Boolean(next.snapshotStamp && next.snapshotStamp !== scheduleStamp);
    if (stale && !toolFree) continue;
    if (next.agentReaction || next.reactionFollowUp || (!next.text && next.cards.length === 0)) continue;
    mem = updateMemoryFromTurn(mem, {
      userText: cur.text,
      assistantText: next.text,
      toolFree,
      cards: next.cards as Array<{ kind: string; [key: string]: unknown }>,
      scheduleStamp,
      assignments: stale ? undefined : assignments,
    });
  }
  return mem;
}

export function deriveFollowUpSuggestions(
  lastAgentMsg: PersistedAgentMessage | undefined,
  memory: AgentSessionMemory,
): string[] {
  if (!lastAgentMsg || lastAgentMsg.reactionFollowUp || !lastAgentMsg.done || lastAgentMsg.status === "error") return [];
  const suggestCard = lastAgentMsg.cards.find((c) => c.kind === "suggest");
  if (suggestCard && "prompts" in suggestCard && Array.isArray(suggestCard.prompts) && suggestCard.prompts.length > 0) {
    return [];
  }
  const primaryKind = lastAgentMsg.cards.find((c) => c.kind !== "suggest")?.kind;
  switch (primaryKind) {
    case "smart-gap":
      return [
        memory.confirmed.destination === "LY3" ? "What if I go to D6 instead?" : "What if I go to LY3 instead?",
        "What if I only have 30 minutes?",
        "Tell me more about the second option",
      ];
    case "what-if":
      return [
        "What if I leave earlier?",
        "What if I skip it and study instead?",
      ];
    case "bookings":
      return [
        "What rooms have I booked today?",
        "Find a free study room tomorrow afternoon",
      ];
    case "my-clubs":
      return [
        "Which clubs match robotics?",
        "Can I apply for a club event room?",
      ];
    case "deadlines":
      return [
        "Help me plan my week",
        "When can I work on that assignment today?",
      ];
    case "study-plan":
    case "plan-entry":
      return [
        "When can I work on that assignment today?",
        "What are my upcoming deadlines?",
      ];
    case "day-recovery":
      return [
        "Show my schedule updates",
        "What are my upcoming deadlines?",
      ];
    default:
      return [];
  }
}
