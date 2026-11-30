import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { normalizeGeneratedCopy } from "@/lib/agent-presentation";
import { buildCampusContext } from "@/lib/agent-tools/server-context";
import { buildDailyBriefing } from "@/lib/briefing";
import { sanitizeDemoContext } from "@/lib/gemini-tools";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 40_000;
const headers = { "Cache-Control": "no-store" };
const MODEL = () => process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
const FALLBACK_MODEL = () => process.env.GEMINI_FALLBACK_MODEL?.trim() || "";
const configured = () => Boolean(process.env.GEMINI_API_KEY?.trim());

export function GET() {
  return Response.json({ configured: configured(), model: MODEL(), data: "fictional_demo" }, { headers });
}

export async function POST(request: Request) {
  const host = new URL(request.url).hostname;
  if (process.env.GEMINI_ENABLE_REMOTE !== "true" && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return Response.json({ error: "Remote Gemini requests are disabled." }, { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "JSON required." }, { status: 415, headers });
  }
  const origin = request.headers.get("origin");
  if (!isAllowedAgentOrigin(origin, request.url, process.env.GEMINI_ENABLE_REMOTE === "true")) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  }
  if (!configured()) {
    return Response.json({ error: "Gemini API key not configured." }, { status: 503, headers });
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

    const model = MODEL();
    const systemText = [
      "You are XMUM Compass writing a brief 1 to 2 sentence daily briefing insight for a university student.",
      "Use ONLY the provided deterministic JSON facts. Never invent classes, deadlines, times, rooms, or risks.",
      "Highlight what matters most today and one practical next step without changing their schedule automatically.",
      "Use plain sentences only: no decorative middle dots, no bullet glyphs, no em dashes or en dashes.",
    ].join(" ");

    const requestBriefing = async (targetModel: string, signal: AbortSignal) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`;
      const generationConfig = targetModel.startsWith("gemini-2.5-")
        ? { temperature: 0.2, maxOutputTokens: 2048 }
        : { temperature: 0.2, thinkingConfig: { thinkingLevel: "LOW" }, maxOutputTokens: 2048 };
      let res: Response | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (signal.aborted) throw signal.reason ?? new DOMException("Request cancelled", "AbortError");
        res = await fetch(url, {
          method: "POST",
          headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "content-type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemText }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify(factsPayload) }] }],
            generationConfig,
          }),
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
    const fallback = FALLBACK_MODEL();
    if (res && res.status === 503 && fallback && fallback !== model && !signal.aborted) {
      usedModel = fallback;
      res = await requestBriefing(fallback, signal);
    }

    if (!res || !res.ok) {
      return Response.json({ error: `Gemini request failed (${res?.status ?? 502}).` }, { status: 502, headers });
    }
    const payload: unknown = await res.json();
    const parts = (payload as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> })
      ?.candidates?.[0]?.content?.parts;
    const text = Array.isArray(parts)
      ? parts.filter((p) => p.thought !== true).map((p) => p.text ?? "").join(" ").trim()
      : "";
    if (!text) {
      return Response.json({ error: "Gemini returned an empty summary." }, { status: 502, headers });
    }
    return Response.json(
      {
        mode: "gemini",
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
