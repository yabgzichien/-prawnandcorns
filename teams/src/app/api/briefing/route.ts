import { authorize, connection } from "@/lib/cloud";
import { EXTERNAL_RULE, modelJSON } from "@/lib/security/external";
import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { normalizeGeneratedCopy } from "@/lib/agent-presentation";
import {
  OPENROUTER_API_URL,
  extractOpenRouterText,
  openRouterHeaders,
  resolveAiProviderConfig,
  resolveRequestModelAndFallback,
} from "@/lib/ai-provider";
import { buildCampusContext } from "@/lib/agent-tools/server-context";
import { buildDailyBriefing } from "@/lib/briefing";
import { sanitizeDemoContext } from "@/lib/gemini-tools";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 40_000;
const headers = { "Cache-Control": "no-store" };

export function GET() {
  const config = resolveAiProviderConfig();
  return Response.json(
    { configured: config.configured, provider: config.provider, model: config.model, data: "fictional_demo" },
    { headers },
  );
}

export async function POST(request: Request) {
  const remoteEnabled = process.env.GEMINI_ENABLE_REMOTE === "true" || request.headers.get("host") === process.env.TEAMS_HOST;
  const accessStatus = authorize(request, connection(process.env));
  if (accessStatus !== 200) return new Response(null, { status: accessStatus });
  const host = new URL(request.url).hostname;
  if (!remoteEnabled && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return Response.json({ error: "Remote Gemini requests are disabled." }, { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "JSON required." }, { status: 415, headers });
  }
  const origin = request.headers.get("origin");
  if (!isAllowedAgentOrigin(origin, request.url, remoteEnabled)) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  }
  const config = resolveAiProviderConfig();
  if (!config.configured) {
    return Response.json({ error: "AI API key not configured." }, { status: 503, headers });
  }

  try {
    const raw: unknown = await readJsonBodyWithinLimit(request, MAX_BODY);
    const body = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const context = sanitizeDemoContext(body.context);
    const campusCtx = buildCampusContext(context);
    const briefing = buildDailyBriefing({
      classes: campusCtx.data.classes,
      assignments: campusCtx.data.assignments,
      studySessions: context.studySessions,
      personalEvents: context.personalEvents,
      bookings: context.library.bookings,
      notices: campusCtx.data.notices,
      submitted: context.submitted,
      changesCount: campusCtx.changes.length,
      liveMoodle: campusCtx.data.live.includes("moodle"),
      now: campusCtx.now,
    });

    const factsPayload = {
      date: briefing.dateLabel,
      semester: briefing.semesterLabel,
      state: briefing.stateKind,
      metrics: briefing.metrics,
      nextCommitment: briefing.nextCommitment,
      urgentTask: briefing.urgentTask,
      changesToday: briefing.changesToday.map((c) => c.title),
      conflicts: briefing.conflicts.map((c) => `${c.label} vs ${c.withLabel}`),
      freeOpportunity: briefing.freeOpportunity,
    };

    const resolved = resolveRequestModelAndFallback(undefined, config)!;
    const model = resolved.model;
    const fallback = resolved.fallbackModel;
    const systemText = [
      EXTERNAL_RULE,
      "You are XMUM Compass writing a brief 1 to 2 sentence daily briefing insight for a university student.",
      "Use ONLY the provided deterministic JSON facts. Never invent classes, deadlines, times, rooms, or risks.",
      "Highlight what matters most today and one practical next step without changing their schedule automatically.",
      "Use plain sentences only: no decorative middle dots, no bullet glyphs, no em dashes or en dashes.",
    ].join(" ");

    const requestBriefing = async (targetModel: string, signal: AbortSignal) => {
      const url = config.provider === "openrouter"
        ? OPENROUTER_API_URL
        : `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;
      const reqHeaders = config.provider === "openrouter"
        ? openRouterHeaders(config.apiKey)
        : { "x-goog-api-key": config.apiKey, "content-type": "application/json" };
      const reqBody = config.provider === "openrouter"
        ? JSON.stringify({
            model: targetModel,
            messages: [
              { role: "system", content: systemText },
              { role: "user", content: modelJSON(factsPayload) },
            ],
            temperature: 0.2,
            max_tokens: 2048,
          })
        : JSON.stringify({
            systemInstruction: { parts: [{ text: systemText }] },
            contents: [{ role: "user", parts: [{ text: modelJSON(factsPayload) }] }],
            generationConfig: targetModel.startsWith("gemini-2.5-")
              ? { temperature: 0.2, maxOutputTokens: 2048 }
              : { temperature: 0.2, thinkingConfig: { thinkingLevel: "LOW" }, maxOutputTokens: 2048 },
          });

      let res: Response | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (signal.aborted) throw signal.reason ?? new DOMException("Request cancelled", "AbortError");
        res = await fetch(url, {
          method: "POST", redirect: "error",
          headers: reqHeaders,
          body: reqBody,
          signal,
          cache: "no-store",
        });
        if (res.status !== 503 || attempt === 2) break;
        await new Promise<void>((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
      }
      return res;
    };

    const deadline = AbortSignal.timeout(25_000);
    const signal = AbortSignal.any([request.signal, deadline]);
    let usedModel = model;
    let res = await requestBriefing(model, signal);
    if (res && (res.status === 503 || res.status === 429) && fallback && fallback !== model && !signal.aborted) {
      usedModel = fallback;
      res = await requestBriefing(fallback, signal);
    }

    const providerLabel = config.provider === "openrouter" ? "OpenRouter" : "Gemini";
    if (!res || !res.ok) {
      return Response.json({ error: `${providerLabel} request failed (${res?.status ?? 502}).` }, { status: 502, headers });
    }
    const payload: unknown = await res.json();
    const text = config.provider === "openrouter"
      ? extractOpenRouterText((payload as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content).trim()
      : (() => {
          const parts = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> })
            ?.candidates?.[0]?.content?.parts;
          return Array.isArray(parts)
            ? parts.filter((p) => p.thought !== true).map((p) => p.text ?? "").join(" ").trim()
            : "";
        })();
    if (!text) {
      return Response.json({ error: `${providerLabel} returned an empty summary.` }, { status: 502, headers });
    }
    return Response.json(
      {
        mode: "gemini",
        provider: config.provider,
        model: usedModel,
        fingerprint: briefing.fingerprint,
        summary: normalizeGeneratedCopy(text).slice(0, 420),
      },
      { headers },
    );
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) return Response.json({ error: "Request too large." }, { status: 413, headers });
    if (error instanceof SyntaxError) return Response.json({ error: "Invalid JSON." }, { status: 400, headers });
    return Response.json({ error: "Unable to generate briefing summary." }, { status: 502, headers });
  }
}
