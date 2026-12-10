import { isAllowedAgentOrigin } from "./agent-origin.ts";

type Env = Record<string, string | undefined>;
type RemoteAccess = { mode: "remote"; origin: string; budgetUrl: string; budgetToken: string };
export type ReviewAccess = RemoteAccess | { mode: "local" } | { mode: "disabled"; reason: "deployment_disabled" | "missing_protection" };

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];
const DEFAULT = "AI review is unavailable. Your draft is unchanged.";

/**
 * Loopback hosts keep the original local-only behavior. A public deployment is
 * blocked unless COMMUNICATION_REVIEW_ENABLE_REMOTE is exactly "true", and then it
 * also needs one allowed browser origin and the shared Upstash usage budget.
 * Anything missing fails closed so a half-configured site never reaches the provider.
 */
export function resolveReviewAccess(request: Request, env: Env): ReviewAccess {
  // A deployed proxy may report a loopback request URL, so a Vercel environment is never "local".
  if (!env.VERCEL_ENV && LOOPBACK.includes(new URL(request.url).hostname)) return { mode: "local" };
  if (env.COMMUNICATION_REVIEW_ENABLE_REMOTE !== "true" || env.VERCEL_ENV === "preview") return { mode: "disabled", reason: "deployment_disabled" };
  const budgetToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  try {
    const origin = new URL(env.COMMUNICATION_REVIEW_ALLOWED_ORIGIN || "");
    const budgetUrl = new URL(env.UPSTASH_REDIS_REST_URL || "");
    if (origin.protocol !== "https:" || origin.origin !== env.COMMUNICATION_REVIEW_ALLOWED_ORIGIN ||
        budgetUrl.protocol !== "https:" || !budgetUrl.hostname.endsWith(".upstash.io") ||
        budgetUrl.username || budgetUrl.password || budgetUrl.search || budgetUrl.hash || budgetUrl.pathname !== "/" || !budgetToken) {
      return { mode: "disabled", reason: "missing_protection" };
    }
    return { mode: "remote", origin: origin.origin, budgetUrl: budgetUrl.origin, budgetToken };
  } catch {
    return { mode: "disabled", reason: "missing_protection" };
  }
}

export function allowedReviewOrigin(request: Request, access: ReviewAccess): boolean {
  if (access.mode === "disabled") return false;
  const origin = request.headers.get("origin");
  // Remote browsers always send Origin; a missing one is not accepted for public calls.
  if (access.mode === "remote") return origin === access.origin;
  return isAllowedAgentOrigin(origin, request.url, false);
}

// One shared, atomic budget for the whole public demo across Vercel instances.
// No user identifiers or draft text are stored; only two counters with expiry.
const BUDGET = `
local minute = tonumber(redis.call("GET", KEYS[1]) or "0")
local day = tonumber(redis.call("GET", KEYS[2]) or "0")
if minute >= 10 or day >= 200 then return 0 end
if redis.call("INCR", KEYS[1]) == 1 then redis.call("EXPIRE", KEYS[1], 60) end
if redis.call("INCR", KEYS[2]) == 1 then redis.call("EXPIRE", KEYS[2], 86400) end
return 1
`;

export async function reserveReviewCall(access: RemoteAccess, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<boolean> {
  const response = await fetcher(access.budgetUrl, {
    method: "POST",
    headers: { Authorization: "Bearer " + access.budgetToken, "Content-Type": "application/json" },
    body: JSON.stringify(["EVAL", BUDGET, 2, "{compass-review}:minute", "{compass-review}:day"]),
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw new Error("Review usage protection unavailable");
  const data = await response.json() as { result?: unknown };
  if (data.result !== 0 && data.result !== 1) throw new Error("Review usage protection unavailable");
  return data.result === 1;
}

/** Messages the server sends, keyed by a stable code so the panel never has to guess from a status. */
export const REVIEW_ERRORS = {
  deployment_disabled: { status: 403, message: "AI review is turned off on this site. The local wording check still works." },
  not_configured: { status: 503, message: "AI review is not set up on this site. The local wording check still works." },
  rate_limited: { status: 429, message: "AI review has reached its usage limit for now. Try again later or use the local wording check." },
  protection_unavailable: { status: 503, message: "AI review is paused because usage protection is unavailable. Try again later or use the local wording check." },
  provider_error: { status: 502, message: "The AI provider could not review this draft. Your draft is unchanged. Try again." },
  invalid_request: { status: 400, message: "Use fictional demo text and confirm before requesting AI review." },
} as const;
export type ReviewErrorCode = keyof typeof REVIEW_ERRORS;

export function reviewErrorResponse(code: ReviewErrorCode, headers: HeadersInit): Response {
  const { status, message } = REVIEW_ERRORS[code];
  return Response.json({ error: message, code }, { status, headers });
}

/** The panel shows only text from this fixed list, never raw server text, so it cannot display injected content. */
export function reviewFailureMessage(body: unknown): string {
  const code = body && typeof body === "object" ? (body as { code?: unknown }).code : undefined;
  if (typeof code === "string" && Object.prototype.hasOwnProperty.call(REVIEW_ERRORS, code)) return REVIEW_ERRORS[code as ReviewErrorCode].message;
  return DEFAULT;
}
