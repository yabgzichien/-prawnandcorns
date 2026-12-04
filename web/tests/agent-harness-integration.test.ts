import assert from "node:assert/strict";
import { test } from "node:test";
import { runGeminiToolLoop, runGeminiWithFallback, type GeminiStreamEvent } from "../src/lib/gemini-agent.ts";
import { createRunBudget } from "../src/lib/agent-harness/run-budget.ts";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const toolCalls = (count: number, name = "get_demo_assignments", args: unknown = {}) => ok({
  candidates: [{ content: { role: "model", parts: Array.from({ length: count }, () => ({ functionCall: { name, args } })) } }],
});
const primaryModel = "gemini-4-hydrogen";
const fallbackModel = "gemini-2.5-flash";

test("actual provider loop shares tool reservations across fallback attempts", async () => {
  let primaryTurns = 0;
  let executions = 0;
  const fetcher: typeof fetch = async url => {
    if (String(url).includes(primaryModel)) return primaryTurns++ === 0 ? toolCalls(10) : new Response("", { status: 404 });
    return toolCalls(5);
  };
  await assert.rejects(runGeminiWithFallback({ prompt: "Check my work", apiKey: "test", model: primaryModel, fallbackModel, fetcher,
    executeTool: async () => { executions++; return { value: {}, summary: "Demo read" }; },
  }), /tool-call safety limit/);
  assert.equal(executions, 10);
});

test("actual provider loop cannot reset logical turn count during fallback", async () => {
  let primaryTurns = 0;
  let fallbackTurns = 0;
  let executions = 0;
  const fetcher: typeof fetch = async url => {
    if (String(url).includes(primaryModel)) return primaryTurns++ < 5 ? toolCalls(1) : new Response("", { status: 404 });
    fallbackTurns++;
    return toolCalls(1);
  };
  await assert.rejects(runGeminiWithFallback({ prompt: "Check my work", apiKey: "test", model: primaryModel, fallbackModel, fetcher,
    executeTool: async () => { executions++; return { value: {}, summary: "Demo read" }; },
  }), /tool-call safety limit/);
  assert.equal(primaryTurns, 6);
  assert.equal(fallbackTurns, 1);
  assert.equal(executions, 5);
});

test("OpenRouter malformed JSON cannot become an executable empty argument object", async () => {
  for (const raw of ["{", "null", "[]", '{"approved":true}']) {
    let executions = 0;
    const fetcher: typeof fetch = async () => ok({ choices: [{ message: { content: null, tool_calls: [{ id: "tool-1", function: { name: "get_demo_timetable", arguments: raw } }] } }] });
    await assert.rejects(runGeminiToolLoop({ prompt: "Timetable", apiKey: "test", provider: "openrouter", model: "google/gemini-2.5-flash", fetcher,
      executeTool: async () => { executions++; return { value: {}, summary: "Demo read" }; },
    }), /invalid tool arguments/);
    assert.equal(executions, 0);
  }
});

test("Gemini required parameters are enforced before the executor runs", async () => {
  let executions = 0;
  await assert.rejects(runGeminiToolLoop({ prompt: "Find a room", apiKey: "test", fetcher: async () => toolCalls(1, "find_demo_room", {}),
    executeTool: async () => { executions++; return { value: {}, summary: "Demo read" }; },
  }), /invalid tool arguments/);
  assert.equal(executions, 0);
});

test("request cancellation reaches the executor and prevents a late successful trace", async () => {
  const controller = new AbortController();
  const events: GeminiStreamEvent[] = [];
  let executions = 0;
  await assert.rejects(runGeminiWithFallback({ prompt: "Check timetable", apiKey: "test", model: primaryModel, fallbackModel, signal: controller.signal,
    fetcher: async () => toolCalls(1), onEvent: event => events.push(event),
    executeTool: async (_name, _args, signal) => {
      executions++;
      assert.ok(signal);
      controller.abort();
      assert.equal(signal.aborted, true);
      return { value: {}, summary: "Late result" };
    },
  }), { name: "AbortError" });
  assert.equal(executions, 1);
  assert.equal(events.some(e => e.type === "tool" && e.status === "done"), false);
  assert.equal(events.some(e => e.type === "reset"), false);
});

test("fallback receives only the remaining shared time allowance", () => {
  let now = 0;
  const budget = createRunBudget({ totalMs: 55_000, maxAttempts: 2, maxModelTurns: 7, maxToolCalls: 14 }, { now: () => now });
  const primary = budget.startAttempt(30_000);
  assert.equal(primary.timeoutMs, 30_000);
  now = 30_000;
  primary.close();
  const fallback = budget.startAttempt(40_000);
  assert.equal(fallback.timeoutMs, 25_000);
  now = 55_000;
  assert.throws(fallback.assertActive, { name: "TimeoutError" });
  fallback.close();
});
