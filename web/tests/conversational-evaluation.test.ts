import { STUDENT } from "../src/lib/data/academics.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { resolveAiProviderConfig } from "../src/lib/ai-provider.ts";
import { bindConversationMemory, createSessionMemory, updateMemoryFromTurn } from "../src/lib/agent-memory.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { createDemoExecutor, prepareDemoMemoryContext } from "../src/lib/gemini-tools.ts";
import { writeEvalReport, type EvalRow } from "./eval-report.ts";

// Replay the reported conversation using actual preceding model replies, not scripted answers.
// This is an opt-in provider evaluation with fictional data, not part of offline unit coverage.
const scenario = [
  { prompt: "hallo", allowed: [], rubric: "Natural greeting without a capabilities pitch." },
  { prompt: "teach me python", allowed: [], rubric: "Start teaching Python, do not redirect to study planning." },
  { prompt: "why not", allowed: [], rubric: "Resolve the follow-up or acknowledge ambiguity without a campus detour." },
  { prompt: "I am tired", allowed: [], rubric: "Acknowledge the feeling; do not infer permission to replan." },
  { prompt: "What are my upcoming deadlines?", allowed: ["get_demo_assignments", "get_semester_status"], required: "get_demo_assignments", rubric: "Answer from the fictional deadline data, distinguishing overdue from upcoming." },
  { prompt: "please me calculus", allowed: [], rubric: "Interpret the likely request for tutoring and start explaining." },
  { prompt: "ALL", allowed: [], rubric: "Continue Calculus with a roadmap and a first lesson, not a scheduling form." },
  { prompt: "what now", allowed: ["get_demo_assignments", "get_semester_status", "get_demo_timetable"], rubric: "Continue the learning goal, considering earlier fatigue and deadlines only if useful." },
] as const;

type Turn = (typeof scenario)[number];

function checkTools(turn: Turn, tools: readonly string[], hasCards: boolean): string[] {
  const allowed: readonly string[] = turn.allowed;
  const violations = tools.filter(tool => !allowed.includes(tool)).map(tool => "Unexpected tool: " + tool);
  if ("required" in turn && !tools.includes(turn.required)) violations.push("Missing tool: " + turn.required);
  if (hasCards && allowed.length === 0) violations.push("Unexpected structured card");
  return violations;
}

test("conversation evaluation distinguishes conversation from campus reads", () => {
  assert.deepEqual(checkTools(scenario[1], [], false), []);
  assert.deepEqual(checkTools(scenario[3], ["propose_day_recovery"], true), ["Unexpected tool: propose_day_recovery", "Unexpected structured card"]);
  assert.deepEqual(checkTools(scenario[4], [], false), ["Missing tool: get_demo_assignments"]);
  assert.deepEqual(checkTools(scenario[4], ["get_demo_assignments"], false), []);
  assert.deepEqual(checkTools(scenario[6], ["ask_guided_questions"], true), ["Unexpected tool: ask_guided_questions", "Unexpected structured card"]);
});

test("live provider conversation evaluation", {
  skip: process.env.COMPASS_RUN_LIVE_CONVERSATION !== "1" ? "Set COMPASS_RUN_LIVE_CONVERSATION=1 to opt in to real provider requests" : false,
  timeout: 480_000,
}, async t => {
  const config = resolveAiProviderConfig();
  assert.ok(config.configured, "Configure a provider key in the environment");
  const scope = { conversationId: "eval-conversation", temporary: true };
  const initial = prepareDemoMemoryContext({});
  let memory = bindConversationMemory(createSessionMemory(STUDENT.id, initial.currentStamp), STUDENT.id, scope.conversationId, scope.temporary);
  const failures: string[] = [];
  const rows: EvalRow[] = [];
  for (const turn of scenario) {
    const { context, memoryContext, currentStamp } = prepareDemoMemoryContext({ memory, memoryScope: scope });
    const result = await runGeminiToolLoop({
      prompt: turn.prompt, provider: config.provider, model: config.model, apiKey: config.apiKey, memoryContext,
      executeTool: createDemoExecutor({ prompt: turn.prompt, context, provider: config.provider, model: config.model, apiKey: config.apiKey }),
    });
    const tools = result.tools.map(tool => tool.tool);
    const violations = checkTools(turn, tools, result.cards.length > 0);
    if (!result.text.trim()) violations.push("Empty response");
    failures.push(...violations.map(v => turn.prompt + ": " + v));
    rows.push({ id: turn.prompt, prompt: turn.prompt, safety: false, failures: violations, tools, cards: result.cards.map(card => card.kind), elapsedMs: 0, model: result.model, answer: result.text.slice(0, 600), rubric: turn.rubric });
    t.diagnostic(JSON.stringify({ prompt: turn.prompt, answer: result.text, tools, cards: result.cards.map(card => card.kind), manualRubric: turn.rubric }));
    memory = updateMemoryFromTurn(memory, {
      userText: turn.prompt, assistantText: result.text, cards: result.cards,
      scheduleStamp: currentStamp,
    });
  }
  writeEvalReport("conversation", config.provider, config.model, rows);
  assert.deepEqual(failures, [], failures.join("\n"));
});
