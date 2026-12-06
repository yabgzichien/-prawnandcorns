import { isAllowedAgentOrigin } from "./agent-origin.ts";
import { liveKey } from "./live-protocol.ts";

type Env = Record<string, string | undefined>;
// budgetUrl/budgetToken are absent only when GEMINI_LIVE_ALLOW_UNMETERED=true is set explicitly.
type RemoteAccess = { mode: "remote"; origin: string; key: string; budgetUrl?: string; budgetToken?: string };
type LiveAccess = RemoteAccess | { mode: "local"; key: string } | { mode: "disabled"; reason: string };

export function resolveLiveAccess(request: Request, env: Env): LiveAccess {
  if (env.NODE_ENV === "development" && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname)) {
    const key = liveKey(env);
    return key ? { mode: "local", key } : { mode: "disabled", reason: "missing_key" };
  }
  if (env.GEMINI_LIVE_ENABLE_REMOTE !== "true" || env.VERCEL_ENV === "preview") {
    return { mode: "disabled", reason: "deployment_disabled" };
  }
  // Never fall back to the text-chat key for public voice calls.
  const key = env.GEMINI_LIVE_API_KEY?.trim();
  if (!key) return { mode: "disabled", reason: "missing_key" };
  const budgetToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  try {
    const origin = new URL(env.GEMINI_LIVE_ALLOWED_ORIGIN || "");
    // Explicit opt-in to run without Redis: only when neither Redis value is set.
    // A per-instance in-memory cap applies instead (see reserveLiveCall).
    if (env.GEMINI_LIVE_ALLOW_UNMETERED === "true" && !env.UPSTASH_REDIS_REST_URL && !budgetToken) {
      if (origin.protocol !== "https:" || origin.origin !== env.GEMINI_LIVE_ALLOWED_ORIGIN) return { mode: "disabled", reason: "missing_protection" };
      return { mode: "remote", origin: origin.origin, key };
    }
    const budgetUrl = new URL(env.UPSTASH_REDIS_REST_URL || "");
    if (origin.protocol !== "https:" || origin.origin !== env.GEMINI_LIVE_ALLOWED_ORIGIN ||
        budgetUrl.protocol !== "https:" || !budgetUrl.hostname.endsWith(".upstash.io") ||
        budgetUrl.username || budgetUrl.password || budgetUrl.search || budgetUrl.hash || budgetUrl.pathname !== "/" || !budgetToken) {
      return { mode: "disabled", reason: "missing_protection" };
    }
    return { mode: "remote", origin: origin.origin, key, budgetUrl: budgetUrl.origin, budgetToken };
  } catch {
    return { mode: "disabled", reason: "missing_protection" };
  }
}

export function allowedLiveOrigin(request: Request, access: Exclude<LiveAccess, { mode: "disabled" }>): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return access.mode === "remote" ? origin === access.origin : isAllowedAgentOrigin(origin, request.url, false);
}

// Shared atomic token-issuance budget. No user identifiers or audio are stored.
// This limits the entire public demo, including across Vercel instances.
const BUDGET = `
local minute = tonumber(redis.call("GET", KEYS[1]) or "0")
local day = tonumber(redis.call("GET", KEYS[2]) or "0")
if minute >= 8 or day >= 120 then return 0 end
if redis.call("INCR", KEYS[1]) == 1 then redis.call("EXPIRE", KEYS[1], 60) end
if redis.call("INCR", KEYS[2]) == 1 then redis.call("EXPIRE", KEYS[2], 86400) end
return 1
`;

// Best-effort cap per server instance, used only when Redis is not configured.
// Each Vercel instance counts separately, so the real global ceiling is higher.
const localCalls: number[] = [];
function reserveLocally(now: number): boolean {
  while (localCalls.length && now - localCalls[0] >= 86_400_000) localCalls.shift();
  if (localCalls.length >= 120 || localCalls.filter(t => now - t < 60_000).length >= 8) return false;
  localCalls.push(now);
  return true;
}

export async function reserveLiveCall(access: RemoteAccess, signal: AbortSignal, fetcher: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  if (!access.budgetUrl || !access.budgetToken) return reserveLocally(now);
  const response = await fetcher(access.budgetUrl, {
    method: "POST",
    headers: { Authorization: "Bearer " + access.budgetToken, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", BUDGET, 2, "{compass-live}:minute", "{compass-live}:day"]),
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Live usage protection unavailable");
  const data = await response.json() as { result?: unknown };
  if (data.result !== 0 && data.result !== 1) throw new Error("Live usage protection unavailable");
  return data.result === 1;
}
