import { answerDocument } from "@/lib/document-answer";
import { sanitizeAddressName, sanitizeAgentName } from "@/lib/agent-profile";
import { isSocialReactionCandidate, sanitizeInteractionContext, sanitizeReactionFeedback } from "@/lib/chat-history/interactions";
import { reviewOneMail } from "@/lib/security/mail";
import { createReactionBudget, reactionBudget } from "@/lib/reaction-budget";
import { runReactionFollowUp } from "@/lib/reaction-follow-up";
import { runGeminiWithFallback } from "@/lib/gemini-agent";
import { campusKnowledgeSearch } from "@/lib/knowledge/server";
import { createDemoExecutor, prepareDemoMemoryContext } from "@/lib/gemini-tools";
import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";
import { GEMINI_MODEL_CHOICES } from "@/lib/gemini-model-selection";
import { resolveAiProviderConfig, resolveRequestModelAndFallback } from "@/lib/ai-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Study sessions, reminders, change ids, event ids and bounded session memory fit inside this.
const documentBudget = createReactionBudget();
const mailBudget = createReactionBudget();
const MAX_BODY = 48_000;

const headers = { "Cache-Control": "no-store" };

export function GET() {
  const config = resolveAiProviderConfig();
  return Response.json(
    {
      configured: config.configured,
      provider: config.provider,
      model: config.model,
      fallbackModel: config.fallbackModel,
      selectableModels: GEMINI_MODEL_CHOICES,
      data: "fictional_demo",
    },
    { headers },
  );
}

export async function POST(request: Request) {
  const host = new URL(request.url).hostname;
  if (process.env.GEMINI_ENABLE_REMOTE !== "true" && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return Response.json({ error: "Remote Gemini requests are disabled for this local-only prototype." }, { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "JSON required." }, { status: 415, headers });
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return Response.json({ error: "Request too large." }, { status: 413, headers });
  // Next may normalize request.url to localhost even if a local browser uses
  // 127.0.0.1; allow only matching-port loopback aliases in local preview.
  const origin = request.headers.get("origin");
  if (!isAllowedAgentOrigin(origin, request.url, process.env.GEMINI_ENABLE_REMOTE === "true")) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  }

  const config = resolveAiProviderConfig();
  if (!config.configured) return Response.json({ error: "AI API key not configured. Use Demo mode or set OPENROUTER_API_KEY or GEMINI_API_KEY in web/.env.local." }, { status: 503, headers });

  try {
    const raw: unknown = await readJsonBodyWithinLimit(request, MAX_BODY);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return Response.json({ error: "Invalid request." }, { status: 400, headers });
    const body = raw as Record<string, unknown>;
    if (body.kind === "mail-preview") {
      const release = mailBudget.acquire();
      if (!release) return Response.json({ available: false }, { status: 429, headers });
      try {
        const result = await reviewOneMail(body, { apiKey: config.apiKey, model: config.model, provider: config.provider, signal: request.signal });
        return Response.json(result ?? { available: false }, { status: result ? 200 : 400, headers });
      } finally { release(); }
    }
    if (body.kind === "reaction-feedback") {
      const feedback = sanitizeReactionFeedback(body.feedback);
      const resolved = resolveRequestModelAndFallback(body.model, config);
      if (!feedback || !resolved) return Response.json({ error: "Invalid reaction feedback." }, { status: 400, headers });
      // No campus context or tool executor is constructed for this request.
      const release = reactionBudget.acquire();
      if (!release) return Response.json({ text: "", saved: false }, { headers });
      try {
        const result = await runReactionFollowUp({ feedback, provider: config.provider, apiKey: config.apiKey, model: resolved.model, signal: request.signal });
        return Response.json({ ...result, saved: false }, { headers });
      } finally { release(); }
    }
    let prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (prompt.length < 1 || prompt.length > 1200) return Response.json({ error: "Enter a question of at most 1200 characters." }, { status: 400, headers });
    const resolved = resolveRequestModelAndFallback(body.model, config);
    if (resolved === null) return Response.json({ error: "Unsupported Gemini model selection." }, { status: 400, headers });
    if (body.kind === "document") {
      if (typeof body.text !== "string" || !body.text.trim() || body.text.length > 10000 || typeof body.truncated !== "boolean")
        return Response.json({ error: "Invalid document text." }, { status: 400, headers });
      const release = documentBudget.acquire();
      if (!release) return Response.json({ error: "Try again shortly." }, {status:429, headers});
      try {
        const text = await answerDocument({
          question: prompt, text: body.text, truncated: body.truncated, model: resolved.model,
          provider: config.provider, apiKey: config.apiKey, signal: request.signal,
        });
        return Response.json({ text, saved: false }, {headers});
      } finally { release(); }
    }
    const { context, memoryContext, discardedMemory } = prepareDemoMemoryContext(body.context);
    context.campus = { ...context.campus, custom: [] };
    const originalPrompt = typeof body.originalPrompt === "string" ? body.originalPrompt.trim() : "";
    if (discardedMemory && originalPrompt && originalPrompt.length <= 1200) prompt = originalPrompt;
    const interactions = sanitizeInteractionContext(body.interactions);
    const addressName = sanitizeAddressName(body.addressName);
    const agentName = sanitizeAgentName(body.agentName);
    const allowSocialReaction = body.allowSocialReaction === true && !interactions?.reply && isSocialReactionCandidate(prompt);
    const { model, fallbackModel } = resolved;
    const wantsStream = body.stream === true;
    const safeErrorPattern = /^(?:(?:Gemini|OpenRouter) (?:request failed \(HTTP \d+\)|returned|did not|exceeded|reached|API key)|Invalid (?:Gemini|OpenRouter)|Enter a question)/;

    if (!wantsStream) {
      const result = await runGeminiWithFallback({
        prompt, apiKey: config.apiKey, provider: config.provider, model, fallbackModel, memoryContext, interactions, allowSocialReaction, addressName, agentName,
        signal: request.signal,
        executeTool: createDemoExecutor({ prompt, context, apiKey: config.apiKey, provider: config.provider, model: config.model, signal: request.signal, searchKnowledge: campusKnowledgeSearch }),
      });
      return Response.json({ ...result, saved: false, mode: "gemini", data: "fictional_demo" }, { headers });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (chunk: Record<string, unknown>) => {
          if (request.signal.aborted) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(chunk)}\n`));
          } catch {}
        };
        try {
          const result = await runGeminiWithFallback({
            prompt,
            apiKey: config.apiKey,
            provider: config.provider,
            model,
            fallbackModel,
            memoryContext,
            interactions,
            addressName,
            agentName,
            allowSocialReaction,
            stream: true,
            signal: request.signal,
            executeTool: createDemoExecutor({ prompt, context, apiKey: config.apiKey, provider: config.provider, model: config.model, signal: request.signal, searchKnowledge: campusKnowledgeSearch }),
            onEvent: (ev) => send(ev as unknown as Record<string, unknown>),
          });
          send({ type: "final", ...result, saved: false, mode: "gemini", data: "fictional_demo" });
          send({ type: "done" });
        } catch (error) {
          if (!request.signal.aborted) {
            const rawMsg = error instanceof Error ? error.message : "AI could not complete the request.";
            const safeMsg = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
              ? "AI did not respond before the request timeout. Please retry or select Demo mode."
              : safeErrorPattern.test(rawMsg)
                ? rawMsg
                : "Unable to complete the AI request. Try again or switch to Demo mode.";
            send({ type: "error", error: safeMsg });
          }
        } finally {
          try { controller.close(); } catch {}
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return Response.json({ error: "Request too large." }, { status: 413, headers });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid JSON." }, { status: 400, headers });
    if (error instanceof TypeError && error.message.includes("encoded data")) return Response.json({ error: "Invalid JSON encoding." }, { status: 400, headers });
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return Response.json({ error: "AI did not respond before the request timeout. Please retry or select Demo mode." }, { status: 504, headers });
    }
    const message = error instanceof Error ? error.message : "AI could not complete the request.";
    // Keep upstream responses, credentials, and stack traces away from the browser.
    const safe = /^(?:(?:Gemini|OpenRouter) (?:request failed \(HTTP \d+\)|returned|did not|exceeded|reached|API key)|Invalid (?:Gemini|OpenRouter)|Enter a question)/.test(message)
      ? message : "Unable to complete the AI request. Try again or switch to Demo mode.";
    return Response.json({ error: safe }, { status: 502, headers });
  }
}
