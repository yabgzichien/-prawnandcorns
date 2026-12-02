import type { AgentCard } from "../agent.ts";
import type { AgentSessionMemory } from "../agent-memory.ts";

export const CONVERSATION_SCHEMA_VERSION = 1;
export const MAX_CONVERSATIONS_PER_PROFILE = 40;
export const MAX_MESSAGES_PER_CONVERSATION = 60;
export const MAX_FALLBACK_CONVERSATIONS = 15;
export const MAX_FALLBACK_BYTES = 600_000;

export type ChatToolRow = {
  id: string;
  tool: string;
  input: string;
  status: "running" | "done" | "stopped";
  output?: string;
  elapsedMs?: number;
};

export type CardResolutionState = {
  status: "saved" | "rejected" | "applied";
  summary: string;
  at: string;
  savedId?: string;
};

export type PersistedUserMessage = {
  id: number;
  role: "user";
  text: string;
  createdAt: string;
  attachmentMeta?: { kind: "image"; name: string; sizeBytes?: number };
};

export type PersistedAgentMessage = {
  id: number;
  role: "agent";
  plan: string[];
  step: number;
  tools: ChatToolRow[];
  text: string;
  cards: AgentCard[];
  cardStates?: Record<number, CardResolutionState>;
  done: boolean;
  status?: "complete" | "stopped" | "error";
  errorMessage?: string;
  mode?: "gemini" | "demo";
  model?: string;
  createdAt: string;
  elapsedMs?: number;
  snapshotStamp?: string;
};

export type PersistedChatMessage = PersistedUserMessage | PersistedAgentMessage;

export type ConversationRecord = {
  version: 1;
  id: string;
  profileId: string;
  title: string;
  titleSource: "auto" | "user";
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  archived: boolean;
  temporary?: boolean;
  branchedFromId?: string;
  messages: PersistedChatMessage[];
  memory: AgentSessionMemory;
};

export type ConversationDateBucket =
  | "Pinned"
  | "Today"
  | "Yesterday"
  | "Previous 7 days"
  | "Older";

export type ConversationSearchMatch = {
  conversation: ConversationRecord;
  snippet: string;
  matchedIn: "title" | "message";
};

export type ChatHistoryLoadResult = {
  conversations: ConversationRecord[];
  activeId: string | null;
  backend: "indexeddb" | "localstorage" | "memory";
  recoveredCorrupted: boolean;
  warning?: string;
};
