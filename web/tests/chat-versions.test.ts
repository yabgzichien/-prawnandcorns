import assert from "node:assert/strict";
import test from "node:test";
import { createConversation, sanitizeConversationRecord } from "../src/lib/chat-history/helpers.ts";
import { maxConversationMessageId, preparePromptVersion, promptVersionPosition, switchPromptVersion } from "../src/lib/chat-history/versions.ts";
import type { ConversationRecord, PersistedChatMessage } from "../src/lib/chat-history/types.ts";

const profile = "DEMO-0000";
function pair(id: number, text: string): PersistedChatMessage[] {
  const createdAt = "2026-12-03T10:00:00Z";
  return [{ id, role: "user", text, createdAt }, { id: id + 1, role: "agent", text: "Reply to " + text, plan: [], step: -1, tools: [], cards: [], done: true, createdAt }];
}
function fork(conv: ConversationRecord, id: number, text: string): ConversationRecord {
  const newId = maxConversationMessageId(conv) + 1;
  const next = preparePromptVersion(conv, id, newId);
  assert.ok(next);
  return { ...next, messages: [...next.messages, ...pair(newId, text)] };
}

test("editing retains original continuation and conversation ID", () => {
  const original = { ...createConversation(profile), messages: [...pair(1, "Original"), ...pair(3, "Follow-up")] };
  const edited = fork(original, 1, "Revised");
  assert.equal(edited.id, original.id);
  assert.deepEqual(edited.messages.map(m => m.id), [5, 6]);
  assert.equal(promptVersionPosition(edited, 5)?.count, 2);
  const back = switchPromptVersion(edited, 5, -1)!;
  assert.deepEqual(back.messages, original.messages);
  const again = switchPromptVersion(back, 1, 1)!;
  assert.deepEqual(again.messages, edited.messages);
  assert.equal(maxConversationMessageId(back), 6);
  assert.equal(switchPromptVersion(again, 5, 1), null);
});

test("version switching restores distinct memory, nested continuations and persisted alternatives", () => {
  const original = { ...createConversation(profile), messages: [...pair(1, "First"), ...pair(3, "Second")] };
  const second = fork(original, 3, "Second alternative");
  const first = fork(second, 1, "First alternative");
  const restored = switchPromptVersion(first, 7, -1)!;
  assert.equal(promptVersionPosition(restored, 5)?.index, 1);
  const nested = switchPromptVersion(restored, 5, -1)!;
  assert.deepEqual(nested.messages, original.messages);
  const roundtrip = sanitizeConversationRecord(nested, profile)!;
  const other = switchPromptVersion(roundtrip, 1, 1)!;
  assert.equal(other.messages[0].text, "First alternative");
  assert.equal(maxConversationMessageId(other), 8);
});

test("version cap never overwrites existing variants", () => {
  let conv = { ...createConversation(profile), messages: pair(1, "Original") };
  for (let i = 0; i < 4; i++) conv = fork(conv, conv.messages[0].id, "Version " + i);
  assert.equal(promptVersionPosition(conv, conv.messages[0].id)?.count, 5);
  assert.equal(preparePromptVersion(conv, conv.messages[0].id, maxConversationMessageId(conv) + 1), null);
});

test("restored saved action metadata is preserved", () => {
  const messages = pair(1, "Plan");
  const reply = messages[1];
  assert.equal(reply.role, "agent");
  if (reply.role === "agent") reply.cardStates = { 0: { status: "saved", at: reply.createdAt, summary: "Saved plan", savedId: "plan-1" } };
  const original = { ...createConversation(profile), messages };
  const edited = fork(original, 1, "Another plan");
  const restored = switchPromptVersion(edited, 3, -1)!;
  assert.deepEqual(restored.messages, messages);
});

test("archived prompt memory is scoped to its conversation on restore", () => {
  const original = { ...createConversation(profile), messages: pair(1, "Original") };
  const edited = fork(original, 1, "Edited");
  const other = createConversation(profile, { id: "other-conversation" });
  other.memory.activeTopic = "FOREIGN_CONTEXT";
  const groups = edited.promptVersions!.map(group => ({
    versions: group.versions.map(version => version.tail ? { ...version, memory: other.memory } : version),
  }));
  const restored = sanitizeConversationRecord({ ...edited, promptVersions: groups }, profile)!;
  const selected = switchPromptVersion(restored, edited.messages[0].id, -1)!;
  assert.equal(selected.memory.conversationId, edited.id);
  assert.equal(selected.memory.activeTopic, undefined);
});
