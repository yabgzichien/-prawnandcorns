import { authorize, connection } from "@/lib/cloud";
import { livePreferences } from "@/lib/agent-profile";
import { readJsonBodyWithinLimit } from "@/lib/request-body";
import { allowedLiveOrigin, reserveLiveCall, resolveLiveAccess } from "@/lib/live-access";
import { issueLiveToken, liveModel } from "@/lib/live-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;
const headers = { "Cache-Control": "no-store" };

export function GET(request: Request) {
  const access = resolveLiveAccess(request, process.env);
  return Response.json({ configured: access.mode !== "disabled", localOnly: access.mode !== "remote", model: liveModel(process.env), ...(access.mode === "disabled" ? { reason: access.reason } : {}) }, { headers });
}

export async function POST(request: Request) {
  const accessStatus = authorize(request, connection(process.env));
  if (accessStatus !== 200) return new Response(null, { status: accessStatus });
  const access = resolveLiveAccess(request, process.env);
  if (access.mode === "disabled") {
    return Response.json({ error: access.reason === "deployment_disabled" ? "Voice calling is disabled on this deployment." : "Voice calling is not configured." }, { status: access.reason === "deployment_disabled" ? 403 : 503, headers });
  }
  if (!allowedLiveOrigin(request, access)) return Response.json({ error: "Cross-origin requests are not allowed." }, { status: 403, headers });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ error: "JSON required." }, { status: 415, headers });
  let preferences;
  try { preferences = livePreferences(await readJsonBodyWithinLimit(request, 1024)); }
  catch { return Response.json({ error: "Invalid voice preferences." }, { status: 400, headers }); }
  if (access.mode === "remote") {
    try {
      if (!await reserveLiveCall(access, AbortSignal.any([request.signal, AbortSignal.timeout(2500)]))) {
        return Response.json({ error: "The demo voice call limit has been reached. Try again later or use text chat." }, { status: 429, headers });
      }
    } catch {
      return Response.json({ error: "Voice usage protection is temporarily unavailable. Try text chat." }, { status: 503, headers });
    }
  }
  try {
    return Response.json(await issueLiveToken(access.key, liveModel(process.env), AbortSignal.any([request.signal, AbortSignal.timeout(10000)]), fetch, preferences), { headers });
  } catch (error) {
    return Response.json({ error: error instanceof Error && error.message.startsWith("Live quota") ? error.message : "Gemini Live is unavailable. Check the API key, model access and quota." }, { status: 502, headers });
  }
}
