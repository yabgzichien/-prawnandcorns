import { demoFetch } from "@/lib/demo-fetch";
import { modelJSON } from "./security/external.ts";
import { sanitizeMessageReaction, sanitizeMessageSegments, sanitizeReplyReference, resolveDirectedReply, type ReplyReference, type ConversationInteractionContext } from "./chat-history/interactions";
import type { AgentContext, AgentEvent, AgentCard } from "./agent";
import { presentGeminiAnswer } from "./agent-presentation";
import { checkCitations } from "./knowledge/cite";
import { campusRequest } from "./agent-tools/request";
import type { SelectableGeminiModel } from "./gemini-model-selection";

// A new card must opt in here. Workspace actions and browser-only flows stay local.
const liveCards = {
  "schedule": true, "class": true, "room": true, "deadlines": true, "fees": true,
  "clubs": true, "event-status": true, "smart-gap": true, "what-if": true, "day-recovery": true,
  "study-plan": true, "updates": true, "email": true, "aska": true, "leave": true,
  "day-off": true, "rooms": true, "bookings": true, "my-clubs": true, "documents": true,
  "event": true, "event-fit": true, "upcoming-events": true, "plan-entry": true, "ge-plan": true,
  "exams": true, "suggest": true, "goal-plan": true, "advice": true, "preference": true,
  "model-questions": true, "sources": true,
  "layout": false, "tool": false, "guided-questions": false, "due-today": false,
} as const satisfies Record<AgentCard["kind"], boolean>;

/** Drops any [n] the model wrote that no public-page passage in this answer carries (spec 6.6). */
function checkedCitations(text: string, cards: AgentCard[]): string {
  const valid = cards.flatMap((c) => (c.kind === "sources" ? c.search.results.map((r) => r.n) : []));
  return cards.some((c) => c.kind === "sources") ? checkCitations(text, valid).text : text;
}

function isSupportedCard(card: unknown): card is AgentCard {
  if (!card || typeof card !== "object" || !("kind" in card) || typeof card.kind !== "string") return false;
  return liveCards[card.kind as AgentCard["kind"]] === true;
}

/** The client never talks directly to Google. Only this same-origin route is called. */
export async function* runGeminiAgent(prompt: string, context: AgentContext, signal?: AbortSignal, model?: SelectableGeminiModel, originalPrompt?: string, interactions?: ConversationInteractionContext, allowSocialReaction = false, addressName?: string, agentName?: string): AsyncGenerator<AgentEvent> {
  yield { type: "plan", steps: ["Ask Gemini to choose safe demo-data tools", "Run read-only tools and verify deterministic scheduling", "Present an answer and request approval before saving"] };
  yield { type: "step", index: 0 };
  const response = await demoFetch("/api/agent", {
    method: "POST", redirect: "error",
    headers: { "content-type": "application/json" },
    body: modelJSON({ prompt, originalPrompt, model, stream: true, context: campusRequest(context), interactions, allowSocialReaction, ...(addressName ? { addressName } : {}), ...(agentName ? { agentName } : {}) }),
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
    let finalReaction: ReturnType<typeof sanitizeMessageReaction>;
    let finalSegments: string[] | undefined;
    let finalDirected: ReplyReference | undefined;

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
        sawToolOrText = false;
        yield { type: "reset" };
        finalReaction = undefined;
        finalSegments = undefined;
        finalDirected = undefined;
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
        // A proxy can deliver the final result without the earlier card frames.
        if (Array.isArray(ev.cards)) {
          const seen = new Set(streamedCards.map(card => JSON.stringify(card)));
          for (const card of ev.cards) {
            if (!isSupportedCard(card) || seen.has(JSON.stringify(card))) continue;
            seen.add(JSON.stringify(card));
            streamedCards.push(card);
            yield { type: "card", card };
          }
        }
        finalReaction = allowSocialReaction && !streamedCards.length && Array.isArray(ev.tools) && !ev.tools.length && Array.isArray(ev.cards) && !ev.cards.length ? sanitizeMessageReaction(ev.agentReaction) : undefined;
        const segments = sanitizeMessageSegments(ev.messageSegments);
        finalSegments = !ev.fallbackFrom && !streamedCards.length && Array.isArray(ev.cards) && !ev.cards.length && !finalReaction && segments?.join("\n\n") === ev.text ? segments : undefined;
        const supplied = sanitizeReplyReference(ev.directedReply, 400);
        const candidate = resolveDirectedReply(interactions?.replyCandidates, supplied?.messageId);
        finalDirected = !interactions?.reply && !ev.fallbackFrom && !finalReaction && !finalSegments && !streamedCards.length && Array.isArray(ev.cards) && !ev.cards.length && supplied?.text === candidate?.text ? candidate : undefined;
        if (typeof ev.model === "string") activeModel = ev.model;
        if (typeof ev.fallbackFrom === "string") fallbackFrom = ev.fallbackFrom;
        if (typeof ev.text === "string") {
          yield { type: "text", text: presentGeminiAnswer(checkedCitations(ev.text, streamedCards), streamedCards, activeModel, fallbackFrom) };
        }
        yield { type: "step", index: 2 };
      } else if (ev.type === "done") {
        if (sawDone) return;
        sawDone = true;
        if (finalReaction) yield { type: "social-reaction", emoji: finalReaction };
        if (finalSegments) yield { type: "message-segments", segments: finalSegments };
        if (finalDirected) yield { type: "directed-reply", reference: finalDirected };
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
    if (!sawDone) {
      if (finalReaction || finalSegments || finalDirected) throw new Error("Incomplete AI response. Please retry.");
      yield { type: "done" };
    }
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
  const reaction = allowSocialReaction && !cards.length && !rows.length ? sanitizeMessageReaction(result.agentReaction) : undefined;
  if (reaction) yield { type: "social-reaction", emoji: reaction };
  const segments = sanitizeMessageSegments(result.messageSegments);
  if (!reaction && !result.fallbackFrom && !cards.length && segments && segments.join("\n\n") === result.text) yield { type: "message-segments", segments };
  const supplied = sanitizeReplyReference(result.directedReply, 400);
  const candidate = resolveDirectedReply(interactions?.replyCandidates, supplied?.messageId);
  if (!interactions?.reply && !reaction && !segments && !result.fallbackFrom && !cards.length && candidate && supplied?.text === candidate.text) yield { type: "directed-reply", reference: candidate };
  yield { type: "step", index: 2 };
  yield { type: "done" };
}
