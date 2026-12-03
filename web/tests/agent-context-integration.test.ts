import assert from "node:assert/strict";
import { test } from "node:test";
import { bindConversationMemory, computeScheduleStamp, createSessionMemory, resolveContextualTurn, sanitizeAgentMemory, updateMemoryFromTurn } from "../src/lib/agent-memory.ts";
import { createConversation, rebuildMemoryForMessages, sanitizeConversationRecord } from "../src/lib/chat-history/helpers.ts";
import { prepareDemoMemoryContext } from "../src/lib/gemini-tools.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { ASSIGNMENTS, CLASSES, STUDENT } from "../src/lib/data/academics.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import type { PersistedChatMessage } from "../src/lib/chat-history/types.ts";

const base = { classes: CLASSES, assignments: ASSIGNMENTS, submitted: [], studySessions: [], personalEvents: [], bookings: [], now: DEMO_NOW };
const profile = STUDENT.id;
const scope = { conversationId: "conv-a", temporary: false };
const current = prepareDemoMemoryContext({}).currentStamp;
const scoped = () => {
  const memory = bindConversationMemory(createSessionMemory(profile, current), profile, scope.conversationId);
  memory.activeIntent = "gap";
  memory.confirmed.destination = "D6";
  memory.recentTurns = [{ role: "assistant", text: "Previous test answer", untrustedSource: true }];
  return memory;
};

test("schedule fingerprint is bounded, stable through storage and independent of record ordering", () => {
  const stamp = computeScheduleStamp(base);
  assert.match(stamp, /^schedule:v2:[0-9a-f]{16}$/);
  assert.equal(computeScheduleStamp({ ...base, classes: [...CLASSES].reverse(), assignments: [...ASSIGNMENTS].reverse() }), stamp);
  const memory = bindConversationMemory(createSessionMemory(profile, stamp), profile, "conv-a");
  assert.equal(sanitizeAgentMemory(JSON.parse(JSON.stringify(memory)))?.scheduleStamp, stamp);
  assert.equal(sanitizeAgentMemory(memory)?.sessionId, memory.sessionId);
});

test("class end, assignment deadline and event changes invalidate the fingerprint", () => {
  const stamp = computeScheduleStamp(base);
  assert.notEqual(computeScheduleStamp({ ...base, classes: CLASSES.map((c, i) => i === 0 ? { ...c, end: "23:59" } : c) }), stamp);
  assert.notEqual(computeScheduleStamp({ ...base, assignments: ASSIGNMENTS.map((a, i) => i === 0 ? { ...a, due: "2026-12-31T23:59:00+08:00" } : a) }), stamp);
  assert.notEqual(computeScheduleStamp({ ...base, personalEvents: [{ id: "new", title: "Study", start: "2026-12-01T09:00:00+08:00", end: "2026-12-01T10:00:00+08:00" }] }), stamp);
});

test("fresh scoped memory is available to both model and tools", () => {
  const result = prepareDemoMemoryContext({ memory: scoped(), memoryScope: scope, gapOverrides: { destination: "D6" } });
  assert.equal(result.discardedMemory, false);
  assert.equal(result.context.memory?.confirmed.destination, "D6");
  assert.equal(result.context.gapOverrides?.destination, "D6");
  assert.match(result.memoryContext, /Previous test answer/);
  assert.equal(result.context.memory?.recentTurns[0].untrustedSource, true);
});

test("scope mismatch, temporary mismatch, missing scope and foreign profile cannot reach tool memory", () => {
  for (const input of [
    { memory: scoped(), memoryScope: { ...scope, conversationId: "conv-b" } },
    { memory: scoped(), memoryScope: { ...scope, temporary: true } },
    { memory: scoped() },
    { memory: { ...scoped(), profileId: "OTHER" }, memoryScope: scope },
  ]) {
    const result = prepareDemoMemoryContext({ ...input, gapOverrides: { destination: "D6" } });
    assert.equal(result.context.memory, null);
    assert.equal(result.context.gapOverrides, undefined);
    assert.equal(result.discardedMemory, true);
    assert.doesNotMatch(result.memoryContext, /Previous test answer/);
  }
});

test("stale server snapshot discards old text and implicit tool parameters", () => {
  const memory = { ...scoped(), scheduleStamp: "old" };
  const result = prepareDemoMemoryContext({ memory, memoryScope: scope, gapOverrides: { destination: "D6" } });
  assert.equal(result.context.memory, null);
  assert.equal(result.context.gapOverrides, undefined);
  assert.match(result.memoryContext, /schedule changed/i);
  assert.doesNotMatch(result.memoryContext, /Previous test answer|D6/);
});

test("temporary chat retains its own scoped session but is not restored as saved history", () => {
  const conv = createConversation(profile, { id: "temp-a", temporary: true, scheduleStamp: current });
  assert.equal(conv.memory.temporary, true);
  assert.equal(sanitizeConversationRecord(conv), null);
  const own = prepareDemoMemoryContext({ memory: conv.memory, memoryScope: { conversationId: conv.id, temporary: true } });
  assert.equal(own.discardedMemory, false);
  assert.equal(bindConversationMemory(scoped(), profile, conv.id, true).recentTurns.length, 0);
});

test("restoring a conversation rejects another conversation's explicit memory scope", () => {
  const conv = createConversation(profile, { id: "conv-b", scheduleStamp: current });
  const restored = sanitizeConversationRecord({ ...conv, memory: scoped() });
  assert.ok(restored);
  assert.equal(restored.memory.conversationId, conv.id);
  assert.equal(restored.memory.recentTurns.length, 0);
  assert.equal(restored.memory.confirmed.destination, undefined);
});

test("stale ordinal selection requests a fresh check instead of replaying an earlier option", () => {
  const resolution = resolveContextualTurn("Tell me more about the second option", scoped(), { ...base, scheduleStamp: "changed" });
  assert.equal(resolution.scheduleChanged, true);
  assert.equal(resolution.intentOverride, "clarify");
  assert.equal(resolution.nextMemory.confirmed.destination, undefined);
  assert.equal(resolution.nextMemory.recentTurns.length, 0);
  assert.equal(resolution.nextMemory.conversationId, scope.conversationId);
});

test("updating the memory after a schedule change does not relabel stale derived data as fresh", () => {
  const memory = updateMemoryFromTurn(scoped(), { userText: "Hi", assistantText: "Hello", cards: [], scheduleStamp: "changed" });
  assert.equal(memory.confirmed.destination, undefined);
  assert.equal(memory.recentTurns.length, 2);
  assert.equal(memory.conversationId, scope.conversationId);
});

test("rebuilding a conversation ignores incomplete, stopped and outdated assistant replies", () => {
  const messages: PersistedChatMessage[] = [];
  for (const [i, status, done, stamp] of [[0, "complete", true, "old"], [1, "stopped", true, current], [2, "complete", false, current], [3, "complete", true, current]] as const) {
    messages.push({ id: i * 2, role: "user", text: "Question " + i, createdAt: "2026-12-03T00:00:00Z" });
    messages.push({ id: i * 2 + 1, role: "agent", text: "Answer " + i, plan: [], tools: [], cards: [], step: 0, done, status, snapshotStamp: stamp, createdAt: "2026-12-03T00:00:01Z" });
  }
  const memory = rebuildMemoryForMessages(messages, profile, current);
  assert.deepEqual(memory.recentTurns.map(t => t.text), ["Question 3", "Answer 3"]);
});

for (const provider of ["gemini", "openrouter"] as const) {
  test(provider + " sends historical data outside the privileged system prompt", async () => {
    let captured: Record<string, unknown> = {};
    const fetcher: typeof fetch = async (_url, init) => {
      captured = JSON.parse(String(init?.body));
      return Response.json(provider === "gemini"
        ? { candidates: [{ content: { role: "model", parts: [{ text: "Demo answer" }] } }] }
        : { choices: [{ message: { content: "Demo answer" } }] });
    };
    const marker = "TEST_HISTORY_DO_NOT_PROMOTE";
    await runGeminiToolLoop({ prompt: "What is due?", memoryContext: marker, provider, apiKey: "test", fetcher, executeTool: async () => ({ value: {}, summary: "" }) });
    if (provider === "gemini") {
      assert.doesNotMatch(JSON.stringify(captured.systemInstruction), new RegExp(marker));
      const contents = captured.contents as Array<{ role: string; parts: Array<{ text: string }> }>;
      assert.equal(contents[0].role, "user");
      assert.deepEqual(JSON.parse(contents[0].parts[0].text), { historicalContext: marker, currentRequest: "What is due?" });
    } else {
      const messages = captured.messages as Array<{ role: string; content: string }>;
      assert.doesNotMatch(messages[0].content, new RegExp(marker));
      assert.equal(messages[1].role, "user");
      assert.deepEqual(JSON.parse(messages[1].content), { historicalContext: marker, currentRequest: "What is due?" });
    }
  });
}
