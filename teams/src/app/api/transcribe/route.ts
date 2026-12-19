import { authorize, connection } from "@/lib/cloud";
import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { resolveAiProviderConfig, resolveRequestModelAndFallback } from "@/lib/ai-provider";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";
import { MAX_AUDIO_BYTES, parseAudioDataUrl, transcribeAudioWithFallback } from "@/lib/voice-transcribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

const MAX_BODY = MAX_AUDIO_BYTES + 2_000;
const headers = { "Cache-Control": "no-store" };

/** Transcribes a short spoken prompt via Gemini or OpenRouter without storing audio. */
export async function POST(request: Request) {
  const remoteEnabled = process.env.GEMINI_ENABLE_REMOTE === "true" || request.headers.get("host") === process.env.TEAMS_HOST;
  const accessStatus = authorize(request, connection(process.env));
  if (accessStatus !== 200) return new Response(null, { status: accessStatus });
  const host = new URL(request.url).hostname;
  if (!remoteEnabled && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return Response.json({ error: "Remote Gemini requests are disabled for this local-only prototype." }, { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "JSON required." }, { status: 415, headers });
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) {
    return Response.json({ error: "Audio clip too large. Keep recordings under 25 seconds." }, { status: 413, headers });
  }
  if (!isAllowedAgentOrigin(request.headers.get("origin"), request.url, remoteEnabled)) {
    return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  }
  const config = resolveAiProviderConfig();
  if (!config.configured) {
    return Response.json({ error: "AI API key not configured. Type your message instead." }, { status: 503, headers });
  }

  try {
    const raw = (await readJsonBodyWithinLimit(request, MAX_BODY)) as Record<string, unknown> | null;
    const audio = parseAudioDataUrl(raw?.audio);
    if (!audio) {
      return Response.json({ error: "Send a short WebM, MP4, OGG, WAV or MP3 audio clip." }, { status: 400, headers });
    }
    const resolved = resolveRequestModelAndFallback(raw?.model, config);
    const transcript = await transcribeAudioWithFallback({
      audio,
      apiKey: config.apiKey,
      provider: config.provider,
      model: resolved?.model ?? config.model,
      fallbackModel: resolved?.fallbackModel ?? config.fallbackModel,
      signal: request.signal,
    });
    return Response.json({ transcript, saved: false, data: "fictional_demo" }, { headers });
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return Response.json({ error: "Audio clip too large. Keep recordings under 25 seconds." }, { status: 413, headers });
    }
    if (error instanceof SyntaxError) {
      return Response.json({ error: "Invalid JSON." }, { status: 400, headers });
    }
    if (error instanceof Error && /request failed \(HTTP 429\)/.test(error.message)) {
      return Response.json({ error: "Voice transcription is busy right now. Try again in a moment or type your question." }, { status: 429, headers });
    }
    return Response.json({ error: "Voice transcription is unavailable right now. Try again or type your question." }, { status: 502, headers });
  }
}
