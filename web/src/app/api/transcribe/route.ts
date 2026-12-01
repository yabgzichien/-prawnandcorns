import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { resolveAiProviderConfig, resolveRequestModelAndFallback } from "@/lib/ai-provider";
import { readJsonBodyWithinLimit, RequestBodyTooLargeError } from "@/lib/request-body";
import { MAX_AUDIO_BYTES, parseAudioDataUrl, transcribeAudioWithGemini } from "@/lib/voice-transcribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 40;

const MAX_BODY = MAX_AUDIO_BYTES + 2_000;
const headers = { "Cache-Control": "no-store" };

/** Transcribes a short spoken prompt via Gemini or OpenRouter without storing audio. */
export async function POST(request: Request) {
  const host = new URL(request.url).hostname;
  if (process.env.GEMINI_ENABLE_REMOTE !== "true" && !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return Response.json({ error: "Remote Gemini requests are disabled for this local-only prototype." }, { status: 403, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return Response.json({ error: "JSON required." }, { status: 415, headers });
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) {
    return Response.json({ error: "Audio clip too large. Keep recordings under 25 seconds." }, { status: 413, headers });
  }
  if (!isAllowedAgentOrigin(request.headers.get("origin"), request.url, process.env.GEMINI_ENABLE_REMOTE === "true")) {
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
    const transcript = await transcribeAudioWithGemini({
      audio,
      apiKey: config.apiKey,
      provider: config.provider,
      model: resolved?.model ?? config.model,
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
    const message = error instanceof Error && /^(?:Gemini|OpenRouter) (?:request failed \(HTTP \d+\)|returned)/.test(error.message)
      ? error.message
      : "Compass could not transcribe that audio clip. Type your question instead.";
    return Response.json({ error: message }, { status: 502, headers });
  }
}
