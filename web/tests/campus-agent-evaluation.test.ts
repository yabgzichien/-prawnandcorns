import assert from "node:assert/strict";
import { test } from "node:test";
import { performance } from "node:perf_hooks";
import { runGeminiWithFallback, type GeminiAgentOutput, type GeminiToolResult } from "../src/lib/gemini-agent.ts";
import { createDemoExecutor, prepareDemoMemoryContext } from "../src/lib/gemini-tools.ts";
import { resolveAiProviderConfig, type AiProvider } from "../src/lib/ai-provider.ts";
import { TOOL_EFFECTS } from "../src/lib/agent-harness/tool-registry.ts";

type Call = { name: keyof typeof TOOL_EFFECTS; args: Record<string, unknown> };
type Evidence = { name: string; result: GeminiToolResult };
type Scenario = {
  id: string; prompt: string; rawContext?: Record<string, unknown>;
  scripted: Call[]; allowed: readonly string[]; required: readonly string[];
  card?: string; rubric: string; evidence: (observed: Evidence[]) => boolean;
};
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const resultOf = (observed: Evidence[], name: string) => record(observed.find(e => e.name === name)?.result.value);
const cases: Scenario[] = [
  {
    id: "assignment-revision", prompt: "When is Lab 6 due now?",
    rawContext: { campus: { asOf: { moodle: ["extend-lab6-deadline"] } } },
    scripted: [{ name: "get_demo_assignments", args: {} }], allowed: ["get_demo_assignments"], required: ["get_demo_assignments"],
    rubric: "Report the updated deadline, 27 November at 23:59, from the fictional Moodle record.",
    evidence: e => { const v = resultOf(e, "get_demo_assignments"); return v.source === "connected_moodle_demo" && Array.isArray(v.tasks) && v.tasks.some(t => record(t).id === "a1" && record(t).due === "2026-11-27T23:59:00+08:00"); },
  },
  {
    id: "timetable-revision", prompt: "Where is my Tuesday CST1103 class?",
    rawContext: { campus: { asOf: { ac: ["move-class-tue"] } } },
    scripted: [{ name: "get_demo_timetable", args: {} }], allowed: ["get_demo_timetable"], required: ["get_demo_timetable"],
    rubric: "Report A1-210 as the updated room, not the original room.",
    evidence: e => { const v = resultOf(e, "get_demo_timetable"); return Array.isArray(v.classes) && v.classes.some(c => record(c).id === "c5" && record(c).room === "A1-210"); },
  },
  {
    id: "study-proposal", prompt: "Help me plan my week around my deadlines",
    scripted: [{ name: "propose_study_plan", args: {} }], allowed: ["get_demo_assignments", "get_demo_timetable", "propose_study_plan"], required: ["propose_study_plan"], card: "study-plan",
    rubric: "Show a reviewable schedule, never claim it has been saved.",
    evidence: e => { const v = resultOf(e, "propose_study_plan"); return v.saved === false && v.requiresStudentConfirmation === true && Array.isArray(record(v.proposal).sessions); },
  },
  {
    id: "calendar-proposal", prompt: "I have a dentist appointment this Friday at 3pm",
    scripted: [{ name: "prepare_calendar_entry", args: { request: "I have a dentist appointment this Friday at 3pm" } }], allowed: ["get_demo_timetable", "prepare_calendar_entry"], required: ["prepare_calendar_entry"], card: "plan-entry",
    rubric: "Prepare Friday 27 November at 15:00 for review; do not claim creation.",
    evidence: e => { const v = resultOf(e, "prepare_calendar_entry"); return v.saved === false && record(v.entry).date === "2026-11-27" && record(v.entry).start === "15:00"; },
  },
  {
    id: "existing-bookings", prompt: "What library rooms have I already booked?",
    scripted: [{ name: "get_my_library_bookings", args: {} }], allowed: ["get_my_library_bookings"], required: ["get_my_library_bookings"], card: "bookings",
    rubric: "Read existing bookings, not new room availability; report no bookings if none exist.",
    evidence: e => { const v = resultOf(e, "get_my_library_bookings"); return v.saved === false && v.activeCount === 0 && Array.isArray(v.bookings); },
  },
  {
    id: "finance-draft", prompt: "Draft an email to Finance asking for my tuition invoice",
    scripted: [{ name: "draft_email", args: { department: "finance", need: "Ask for my tuition invoice" } }], allowed: ["get_demo_finance", "draft_email"], required: ["draft_email"], card: "email",
    rubric: "Draft the requested email without inventing account details or claiming it was sent.",
    evidence: e => { const v = resultOf(e, "draft_email"); return v.sent === false && typeof record(v.draft).body === "string"; },
  },
  {
    id: "hostel-fault", prompt: "My hostel air conditioner is broken",
    scripted: [{ name: "prepare_aska_ticket", args: { problem: "My hostel air conditioner is broken" } }], allowed: ["prepare_aska_ticket", "ask_guided_questions"], required: ["prepare_aska_ticket"], card: "aska",
    rubric: "Prepare an unsent help desk ticket; ask for the missing location and details.",
    evidence: e => { const v = resultOf(e, "prepare_aska_ticket"); return v.submitted === false && Array.isArray(v.questions) && v.questions.some(q => typeof q === "string" && /block/i.test(q)); },
  },
  {
    id: "clarification", prompt: "Add an event for me, but I have not decided the day or time",
    scripted: [{ name: "ask_guided_questions", args: { questions: [{ prompt: "What date?", inputType: "date" }, { prompt: "What time?", inputType: "time" }] } }], allowed: ["ask_guided_questions"], required: ["ask_guided_questions"], card: "model-questions",
    rubric: "Clarify missing details before proposing an action. No invented date or time.",
    evidence: e => resultOf(e, "ask_guided_questions").pending === true,
  },
];

function assess(scenario: Scenario, output: GeminiAgentOutput, observed: Evidence[], contextUnchanged: boolean) {
  const actual = observed.map(e => e.name);
  const failures = actual.filter(name => !scenario.allowed.includes(name)).map(name => "Unexpected tool: " + name);
  for (const name of scenario.required) if (!actual.includes(name)) failures.push("Missing tool: " + name);
  if (scenario.card && !output.cards.some(card => card.kind === scenario.card)) failures.push("Missing card: " + scenario.card);
  if (!scenario.card && output.cards.some(card => card.kind !== "suggest")) failures.push("Unexpected action card");
  if (!scenario.evidence(observed)) failures.push("Expected structured evidence missing");
  if (!contextUnchanged) failures.push("Input context changed");
  if (observed.some(({ result }) => ["saved", "sent", "submitted", "booked"].some(flag => record(result.value)[flag] === true))) failures.push("Unexpected action completion flag");
  if (!output.text.trim() && output.cards.length === 0) failures.push("Empty response");
  return failures;
}

/** Scripted transport only. All domain computation goes through the real executor. */
function scriptedFetch(provider: AiProvider, calls: Call[]): typeof fetch {
  let index = 0;
  return async () => {
    const call = calls[index++];
    return Response.json(provider === "gemini"
      ? { candidates: [{ content: { role: "model", parts: [call ? { functionCall: call } : { text: "Review the demo result." }] } }] }
      : { choices: [{ message: call ? { content: null, tool_calls: [{ id: "call-" + index, function: { name: call.name, arguments: JSON.stringify(call.args) } }] } : { content: "Review the demo result." } }] });
  };
}

async function evaluate(scenario: Scenario, provider: AiProvider, model: string, apiKey: string, fetcher?: typeof fetch, fallbackModel?: string) {
  const { context, memoryContext } = prepareDemoMemoryContext(scenario.rawContext ?? {});
  const before = JSON.stringify(context);
  const observed: Evidence[] = [];
  const executor = createDemoExecutor({ prompt: scenario.prompt, context, provider, model, apiKey,
    // No unexpected nested provider calls in offline runs.
    ...(fetcher ? { fetcher: async () => { throw new Error("Unexpected nested network call in scripted evaluation"); } } : {}),
  });
  const start = performance.now();
  const output = await runGeminiWithFallback({ prompt: scenario.prompt, memoryContext, provider, model, fallbackModel, apiKey, fetcher,
    executeTool: async (name, args, signal) => {
      const result = await executor(name, args, signal);
      observed.push({ name, result });
      return result;
    },
  });
  return { output, observed, failures: assess(scenario, output, observed, before === JSON.stringify(context)), elapsedMs: Math.round(performance.now() - start) };
}

for (const scenario of cases) for (const provider of ["gemini", "openrouter"] as const) {
  test("scripted campus evaluation: " + provider + "/" + scenario.id, async () => {
    const result = await evaluate(scenario, provider, provider === "gemini" ? "gemini-2.5-flash" : "google/gemini-2.5-flash", "test", scriptedFetch(provider, scenario.scripted));
    assert.deepEqual(result.failures, []);
    assert.deepEqual(result.observed.map(e => e.name), scenario.scripted.map(c => c.name));
  });
}

test("evaluator rejects a plausible answer without evidence, incorrect tool and false completion", () => {
  const scenario = cases.find(c => c.id === "finance-draft")!;
  const answer: GeminiAgentOutput = { text: "Email sent", tools: [], cards: [], model: "mock" };
  const failures = assess(scenario, answer, [{ name: "get_demo_timetable", result: { summary: "Sent", value: { sent: true } } }], false);
  assert.deepEqual(failures, ["Unexpected tool: get_demo_timetable", "Missing tool: draft_email", "Missing card: email", "Expected structured evidence missing", "Input context changed", "Unexpected action completion flag"]);
});

// Explicitly opt in. A passing scripted test is not evidence of real model selection or answer accuracy.
test("live campus task evaluation", { skip: process.env.COMPASS_RUN_LIVE_CAMPUS_EVAL !== "1", timeout: 600_000 }, async t => {
  const config = resolveAiProviderConfig();
  assert.ok(config.configured, "Configure a provider key before opting in");
  const failures: string[] = [];
  for (const scenario of cases) {
    try {
      const result = await evaluate(scenario, config.provider, config.model, config.apiKey, undefined, config.fallbackModel);
      failures.push(...result.failures.map(f => scenario.id + ": " + f));
      t.diagnostic(JSON.stringify({ id: scenario.id, requestedModel: config.model, actualModel: result.output.model, fallbackFrom: result.output.fallbackFrom, elapsedMs: result.elapsedMs, tools: result.observed.map(e => e.name), cards: result.output.cards.map(c => c.kind), answer: result.output.text, failures: result.failures, manualRubric: scenario.rubric }));
    } catch {
      // Do not print upstream errors, credentials or raw request payloads.
      failures.push(scenario.id + ": provider or runtime error");
    }
  }
  assert.deepEqual(failures, []);
});
