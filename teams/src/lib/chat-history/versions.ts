import {
  MAX_ARCHIVED_VERSION_MESSAGES, MAX_MESSAGES_PER_CONVERSATION,
  MAX_PROMPT_VERSION_GROUPS, MAX_PROMPT_VERSIONS,
  type ConversationRecord,
} from "./types.ts";

/** IDs never collide with a message on a hidden continuation. */
export function maxConversationMessageId(conv: ConversationRecord): number {
  return Math.max(0, conv.memoryClearedThroughId ?? 0, ...conv.messages.map(m => m.id), ...(conv.promptVersions ?? []).flatMap(g =>
    g.versions.flatMap(v => [v.userId, ...(v.tail ?? []).map(m => m.id)])));
}

export function promptVersionPosition(conv: ConversationRecord, userId: number) {
  const group = conv.promptVersions?.find(g => g.versions.some(v => v.userId === userId));
  if (!group) return null;
  return { index: group.versions.findIndex(v => v.userId === userId), count: group.versions.length, group };
}

function archivedSize(conv: ConversationRecord) {
  return (conv.promptVersions ?? []).reduce((total, g) => total + g.versions.reduce((n, v) => n + (v.tail?.length ?? 0), 0), 0);
}

/** Create the alternate slot before the ordinary prompt pipeline allocates its new ID. */
export function preparePromptVersion(conv: ConversationRecord, userId: number, nextUserId: number): ConversationRecord | null {
  const index = conv.messages.findIndex(m => m.id === userId && m.role === "user");
  if (index < 0 || nextUserId <= maxConversationMessageId(conv)) return null;
  const tail = conv.messages.slice(index);
  const groups = conv.promptVersions ?? [];
  const position = promptVersionPosition(conv, userId);
  if (tail.length > MAX_MESSAGES_PER_CONVERSATION || archivedSize(conv) + tail.length > MAX_ARCHIVED_VERSION_MESSAGES) return null;
  if (position ? position.count >= MAX_PROMPT_VERSIONS : groups.length >= MAX_PROMPT_VERSION_GROUPS) return null;
  const old = { userId, tail, memory: conv.memory };
  const next = { userId: nextUserId };
  const promptVersions = position
    ? groups.map(g => g === position.group ? { versions: [...g.versions.map(v => v.userId === userId ? old : v), next] } : g)
    : [...groups, { versions: [old, next] }];
  return { ...conv, promptVersions, messages: conv.messages.slice(0, index) };
}

/** Switch siblings without generating, restoring only the chosen suffix and memory. */
export function switchPromptVersion(conv: ConversationRecord, userId: number, delta: -1 | 1): ConversationRecord | null {
  const position = promptVersionPosition(conv, userId);
  const index = conv.messages.findIndex(m => m.id === userId && m.role === "user");
  if (!position || index < 0) return null;
  const target = position.group.versions[position.index + delta];
  if (!target?.tail || !target.memory) return null;
  const tail = conv.messages.slice(index);
  if (tail.length > MAX_MESSAGES_PER_CONVERSATION || archivedSize(conv) - target.tail.length + tail.length > MAX_ARCHIVED_VERSION_MESSAGES) return null;
  const promptVersions = conv.promptVersions!.map(g => g === position.group ? {
    versions: g.versions.map(v => v.userId === userId ? { userId, tail, memory: conv.memory } : v.userId === target.userId ? { userId: v.userId } : v),
  } : g);
  return { ...conv, promptVersions, messages: [...conv.messages.slice(0, index), ...target.tail], memory: target.memory };
}
