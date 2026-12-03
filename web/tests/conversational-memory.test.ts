import assert from "node:assert/strict";
import test from "node:test";
import { bindConversationMemory, createSessionMemory, discardStaleMemory, formatMemoryForGemini, sanitizeAgentMemory, updateMemoryFromTurn, MAX_MEMORY_TURNS } from "../src/lib/agent-memory.ts";
import { prepareDemoMemoryContext } from "../src/lib/gemini-tools.ts";
import { rebuildMemoryForMessages } from "../src/lib/chat-history/helpers.ts";
import type { PersistedChatMessage } from "../src/lib/chat-history/types.ts";

import { STUDENT } from "../src/lib/data/academics.ts";

const profile = STUDENT.id;
const scope = { conversationId: "learning", temporary: false };
const stamp = prepareDemoMemoryContext({}).currentStamp;
const fresh = () => bindConversationMemory(createSessionMemory(profile, stamp), profile, scope.conversationId);
const learn = (memory = fresh()) => updateMemoryFromTurn(memory, {
  userText: "Teach me Calculus", assistantText: "Start with limits and continuity.", cards: [], scheduleStamp: stamp, toolFree: true,
});
const campus = (memory = learn()) => updateMemoryFromTurn(memory, {
  userText: "When is my exam?", assistantText: "STALE_EXAM_DATE", cards: [], scheduleStamp: stamp, toolFree: false,
});

test("bounded memory retains eight exchanges and more of a teaching answer", () => {
  let memory = fresh();
  for (let i = 0; i < 10; i++) {
    memory = updateMemoryFromTurn(memory, {
      userText: "Turn " + i, assistantText: "x".repeat(400) + " Lesson " + i, cards: [], scheduleStamp: stamp, toolFree: true,
    });
  }
  assert.equal(MAX_MEMORY_TURNS, 16);
  assert.equal(memory.recentTurns.length, 16);
  assert.equal(memory.recentTurns[0].text, "Turn 2");
  assert.match(memory.recentTurns.at(-1)!.text, /Lesson 9/);
  assert.equal(sanitizeAgentMemory(memory)?.recentTurns.length, 16);
});

test("schedule invalidation preserves only completed tool-free dialogue, not campus answers or parameters", () => {
  const memory = campus();
  memory.confirmed.destination = "D6";
  memory.activeIntent = "gap";
  memory.entities.assignments = [{ id: "old", title: "STALE_ASSIGNMENT", due: "old", courseCode: "CST" }];
  const next = discardStaleMemory(memory, "changed");
  assert.deepEqual(next.recentTurns.map(t => t.text), ["Teach me Calculus", "Start with limits and continuity."]);
  assert.deepEqual(next.confirmed, {});
  assert.equal(next.activeIntent, undefined);
  assert.deepEqual(next.entities.assignments, []);
  assert.equal(next.conversationId, scope.conversationId);
  assert.doesNotMatch(formatMemoryForGemini(next, true), /STALE_EXAM_DATE|STALE_ASSIGNMENT|D6/);
  assert.match(formatMemoryForGemini(next, true), /Start with limits and continuity/);
});

test("server keeps stale dialogue as historical model data only, never as tool memory", () => {
  const memory = campus();
  memory.scheduleStamp = "old";
  const result = prepareDemoMemoryContext({ memory, memoryScope: scope, gapOverrides: { destination: "D6" } });
  assert.equal(result.context.memory, null);
  assert.equal(result.context.gapOverrides, undefined);
  assert.equal(result.discardedMemory, true);
  assert.match(result.memoryContext, /Teach me Calculus/);
  assert.match(result.memoryContext, /schedule changed/i);
  assert.doesNotMatch(result.memoryContext, /STALE_EXAM_DATE|D6/);
  const other = prepareDemoMemoryContext({ memory, memoryScope: { ...scope, conversationId: "other" } });
  assert.doesNotMatch(other.memoryContext, /Calculus/);
});

test("cards, untrusted source markers and incomplete pairs cannot survive invalidation", () => {
  const memory = learn();
  memory.recentTurns[1].untrustedSource = true;
  assert.deepEqual(discardStaleMemory(memory, "changed").recentTurns, []);
  const card = updateMemoryFromTurn(fresh(), { userText: "plan", assistantText: "proposal", cards: [{ kind: "study-plan" }], scheduleStamp: stamp, toolFree: true });
  assert.deepEqual(discardStaleMemory(card, "changed").recentTurns, []);
  const missing = learn();
  missing.recentTurns.pop();
  assert.deepEqual(discardStaleMemory(missing, "changed").recentTurns, []);
});

test("branch rebuild retains explicitly completed Gemini dialogue across schedule revisions", () => {
  const messages: PersistedChatMessage[] = [
    { id: 1, role: "user", text: "Teach me Calculus", createdAt: "2026-12-03T00:00:00Z" },
    { id: 2, role: "agent", text: "Start with limits.", createdAt: "2026-12-03T00:00:01Z", done: true, status: "complete", mode: "gemini", snapshotStamp: "old", plan: [], tools: [], cards: [], step: 0 },
    { id: 3, role: "user", text: "Deadline?", createdAt: "2026-12-03T00:00:02Z" },
    { id: 4, role: "agent", text: "STALE_EXAM_DATE", createdAt: "2026-12-03T00:00:03Z", done: true, status: "complete", mode: "gemini", snapshotStamp: "old", plan: [], tools: [{ id: "read", tool: "get_demo_assignments", input: "", status: "done" }], cards: [], step: 0 },
  ];
  const memory = rebuildMemoryForMessages(messages, profile, stamp);
  assert.deepEqual(memory.recentTurns.map(t => t.text), ["Teach me Calculus", "Start with limits."]);
  assert.deepEqual(memory.entities.assignments, []);
});
