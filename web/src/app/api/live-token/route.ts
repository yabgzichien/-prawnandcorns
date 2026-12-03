import { livePreferences } from "@/lib/agent-profile";
import { readJsonBodyWithinLimit } from "@/lib/request-body";
import { isAllowedAgentOrigin } from "@/lib/agent-origin";
import { issueLiveToken, liveKey, liveModel } from "@/lib/live-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };
// This prototype has no authenticated remote token issuance or per-user quota.
// Disable it in production even when a reverse proxy normalizes the request URL.
const local = (request: Request) => process.env.NODE_ENV === "development"
  && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);

export function GET(request: Request) {
  const allowed = local(request);
  const configured = allowed && Boolean(liveKey(process.env));
  return Response.json({ configured, localOnly: true, model: liveModel(process.env), ...(configured ? {} : { reason: allowed ? "missing_key" : "deployment_disabled" }) }, { headers });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!local(request) || !origin || !isAllowedAgentOrigin(origin, request.url, false)) {
    return Response.json({ error: "Live calls are restricted to the local Compass preview." }, { status: 403, headers });
  }
  const key = liveKey(process.env);
  if (!key) return Response.json({ error: "Set GEMINI_LIVE_API_KEY in web/.env.local first." }, { status: 503, headers });
  let preferences;
  try { preferences = livePreferences(request.body ? await readJsonBodyWithinLimit(request, 1024) : undefined); }
  catch { return Response.json({ error: "Invalid voice preferences." }, { status: 400, headers }); }
  try {
    return Response.json(await issueLiveToken(key, liveModel(process.env), AbortSignal.any([request.signal, AbortSignal.timeout(12000)]), fetch, preferences), { headers });
  } catch (error) {
    return Response.json({ error: error instanceof Error && error.message.startsWith("Live quota") ? error.message : "Gemini Live is unavailable. Check the API key, model access and quota." }, { status: 502, headers });
  }
}
