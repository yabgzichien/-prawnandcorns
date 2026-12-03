import type { AgentContext, AgentEvent, AgentCard } from "./agent";
import { presentGeminiAnswer } from "./agent-presentation";
import { campusRequest } from "./agent-tools/request";
import type { SelectableGeminiModel } from "./gemini-model-selection";

const SUPPORTED_CARDS = new Set([
  "smart-gap", "what-if", "day-recovery", "study-plan", "updates", "email", "aska", "leave",
  "rooms", "bookings", "my-clubs", "documents", "event", "event-fit", "plan-entry",
  "ge-plan", "exams", "suggest", "goal-plan", "advice", "preference", "model-questions",
]);

function isSupportedCard(card: unknown): card is AgentCard {
  return Boolean(card && typeof card === "object" && "kind" in card && SUPPORTED_CARDS.has(String((card as { kind: unknown }).kind)));
}

/** The client never talks directly to Google. Only this same-origin route is called. */
export async function* runGeminiAgent(prompt: string, context: AgentContext, signal?: AbortSignal, model?: SelectableGeminiModel, originalPrompt?: string): AsyncGenerator<AgentEvent> {
  yield { type: "plan", steps: ["Ask Gemini to choose safe demo-data tools", "Run read-only tools and verify deterministic scheduling", "Present an answer and request approval before saving"] };
  yield { type: "step", index: 0 };
  const response = await fetch("/api/agent", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt, originalPrompt, model, stream: true, context: campusRequest(context) }),
    signal, cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  if (response.ok && contentType.includes("application/x-ndjson") && response.body) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const streamedCards: AgentCard[] = [];
    let activeModel: string = model || "Gemini";
    let fallbackFrom: string | undefined;
    let sawToolOrText = false;
    let sawDone = false;

    const handleLine = function* (rawLine: string): Generator<AgentEvent> {
      const line = rawLine.trim();
      if (!line) return;
      let ev: Record<string, unknown>;
      try {
        ev = JSON.parse(line) as Record<string, unknown>;
      } catch {
        return;
      }
      if (ev.type === "error") {
        throw new Error(typeof ev.error === "string" ? ev.error : "Unable to complete the AI request.");
      }
      if (ev.type === "reset") {
        streamedCards.length = 0;
        return;
      }
      if (ev.type === "tool" && typeof ev.id === "string" && typeof ev.tool === "string") {
        if (!sawToolOrText) { sawToolOrText = true; yield { type: "step", index: 1 }; }
        yield {
          type: "tool",
          id: ev.id,
          tool: ev.tool,
          input: typeof ev.input === "string" ? ev.input : "Fictional demo data",
          status: ev.status === "running" ? "running" : "done",
          output: typeof ev.output === "string" ? ev.output : undefined,
          elapsedMs: typeof ev.elapsedMs === "number" ? ev.elapsedMs : undefined,
        };
      } else if (ev.type === "card" && isSupportedCard(ev.card)) {
        streamedCards.push(ev.card);
        yield { type: "card", card: ev.card };
      } else if (ev.type === "text" && typeof ev.text === "string") {
        if (!sawToolOrText) { sawToolOrText = true; yield { type: "step", index: 1 }; }
        yield { type: "text", text: presentGeminiAnswer(ev.text, streamedCards, activeModel, fallbackFrom) };
      } else if (ev.type === "final") {
        if (typeof ev.model === "string") activeModel = ev.model;
        if (typeof ev.fallbackFrom === "string") fallbackFrom = ev.fallbackFrom;
        if (typeof ev.text === "string") {
          yield { type: "text", text: presentGeminiAnswer(ev.text, streamedCards, activeModel, fallbackFrom) };
        }
        yield { type: "step", index: 2 };
      } else if (ev.type === "done") {
        sawDone = true;
        yield { type: "done" };
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl = buffer.indexOf("\n");
      while (nl !== -1) {
        yield* handleLine(buffer.slice(0, nl));
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf("\n");
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) yield* handleLine(buffer);
    if (!sawDone) yield { type: "done" };
    return;
  }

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
    if (isSupportedCard(card)) yield { type: "card", card };
  }
  yield { type: "step", index: 2 };
  yield { type: "done" };
}
