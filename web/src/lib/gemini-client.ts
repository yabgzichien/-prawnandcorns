import type { AgentContext, AgentEvent, AgentCard } from "./agent";
import { presentGeminiAnswer } from "./agent-presentation";
import { campusRequest } from "./agent-tools/request";
import type { SelectableGeminiModel } from "./gemini-model-selection";

/** The client never talks directly to Google. Only this same-origin route is called. */
export async function* runGeminiAgent(prompt: string, context: AgentContext, signal?: AbortSignal, model?: SelectableGeminiModel): AsyncGenerator<AgentEvent> {
  yield { type: "plan", steps: ["Ask Gemini to choose safe demo-data tools", "Run read-only tools and verify deterministic scheduling", "Present an answer and request approval before saving"] };
  yield { type: "step", index: 0 };
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt, model, context: campusRequest(context) }),
    signal, cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => ({}));
  const result = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
  if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : `Gemini request failed (${response.status}).`);
  if (result.mode !== "gemini" || typeof result.text !== "string") throw new Error("Unexpected Gemini server response.");

  yield { type: "step", index: 1 };
  const rows = Array.isArray(result.tools) ? result.tools : [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    if (typeof row.tool === "string" && typeof row.id === "string") yield {
      type: "tool", id: row.id, tool: row.tool, input: typeof row.input === "string" ? row.input : "Fictional demo data", status: "done", output: typeof row.output === "string" ? row.output : undefined, elapsedMs: typeof row.elapsedMs === "number" ? row.elapsedMs : undefined,
    };
  }
  const cards = Array.isArray(result.cards) ? result.cards as AgentCard[] : [];
  yield {
    type: "text",
    text: presentGeminiAnswer(result.text, cards, typeof result.model === "string" ? result.model : "Gemini", typeof result.fallbackFrom === "string" ? result.fallbackFrom : undefined),
  };
  for (const card of cards) {
    if (card && (card.kind === "smart-gap" || card.kind === "day-recovery" || card.kind === "study-plan" || card.kind === "updates" || card.kind === "email" || card.kind === "aska" || card.kind === "leave" || card.kind === "rooms" || card.kind === "my-bookings" || card.kind === "documents" || card.kind === "event" || card.kind === "event-fit" || card.kind === "plan-entry" || card.kind === "ge-plan" || card.kind === "exams" || card.kind === "goal-plan" || card.kind === "advice" || card.kind === "preference")) yield { type: "card", card };
  }
  yield { type: "step", index: 2 };
  yield { type: "done" };
}
