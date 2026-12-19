import {
  extractJsonPayload,
  extractOpenRouterText,
  OPENROUTER_API_URL,
  resolveAiProviderConfig,
  resolveRequestModelAndFallback,
  isValidModelId,
} from "./ai-provider.ts";
import type { makePrompt } from "./team.ts";

export function connection(env: Record<string, string | undefined>) {
  const config = resolveAiProviderConfig(env);
  const local =
    !env.VERCEL && !config.configured && env.TEAMS_USE_CLOUD !== "1";
  const ready =
    config.configured &&
    isValidModelId(config.model, config.provider);
  return {
    config,
    host: env.TEAMS_HOST,
    ready,
    local,
    model: local
      ? "Apple on-device"
      : config.provider === "openrouter"
        ? "OpenRouter"
        : "Gemini",
  };
}
// Per warm server instance only. This limits bursts, not total provider spend.
const clients = new Map<string, number>();
let windowEnd = 0;
let requests = 0;
function allowRequest(req: Request) {
  const now = Date.now();
  if (now >= windowEnd) {
    windowEnd = now + 60000;
    clients.clear();
    requests = 0;
  }
  const client = req.headers.get("x-vercel-forwarded-for")?.split(",")[0].trim() || "unknown";
  const count = clients.get(client) || 0;
  if (count >= 24 || requests >= 60) return false;
  clients.set(client, count + 1);
  requests++;
  return true;
}

export function authorize(req: Request, state: ReturnType<typeof connection>) {
  const origin = req.headers.get("origin");
  if (
    !origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return 403;
  const host = req.headers.get("host");
  const loopback =
    ["http://localhost:3788", "http://127.0.0.1:3788"].includes(origin) &&
    origin === "http://" + host;
  if (state.local) return loopback ? 200 : 403;
  if (!loopback && (!host || origin !== "https://" + host)) return 403;
  if (!state.ready) return 503;
  if (!loopback && (!state.host || host !== state.host)) return 403;
  if (req.headers.get("sec-fetch-site") && req.headers.get("sec-fetch-site") !== "same-origin") return 403;
  return allowRequest(req) ? 200 : 429;
}

export async function cloudTurn(
  input: ReturnType<typeof makePrompt>,
  config: ReturnType<typeof resolveAiProviderConfig>,
  signal: AbortSignal,
  request = fetch,
) {
  const open = config.provider === "openrouter";
  const instructions =
    input.instructions +
    ' Output JSON only with keys "reply" (integer), "text" (string), "mention" (string).';
  const headers = new Headers({ "Content-Type": "application/json" });
  if (open) headers.set("Authorization", "Bearer " + config.apiKey);
  else headers.set("x-goog-api-key", config.apiKey);
  const models = resolveRequestModelAndFallback(undefined, config)!;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(45000)]);
  for (const model of new Set([models.model, models.fallbackModel])) {
    if (!model || !isValidModelId(model, config.provider)) continue;
    const res = await request(
      open
        ? OPENROUTER_API_URL
        : "https://generativelanguage.googleapis.com/v1beta/models/" +
            encodeURIComponent(model) +
            ":generateContent",
      {
        method: "POST",
        headers,
        signal: deadline,
        cache: "no-store",
        redirect: "error",
        body: JSON.stringify(
          open
            ? {
                model,
                messages: [
                  { role: "system", content: instructions },
                  { role: "user", content: input.prompt },
                ],
                response_format: { type: "json_object" },
                max_tokens: 600,
                provider: { max_price: { prompt: 1, completion: 4 } },
              }
            : {
                systemInstruction: { parts: [{ text: instructions }] },
                contents: [{ role: "user", parts: [{ text: input.prompt }] }],
                generationConfig: {
                  responseMimeType: "application/json",
                  maxOutputTokens: 1000,
                },
              },
        ),
      },
    );
    if ([404, 429, 502, 503].includes(res.status)) continue;
    if (!res.ok) throw Error("Provider unavailable");
    const data = await res.json();
    const text = open
      ? extractOpenRouterText(data.choices[0].message.content)
      : data.candidates[0].content.parts
          .filter((p: { thought?: boolean }) => !p.thought)
          .map((p: { text?: string }) => p.text ?? "")
          .join("");
    return JSON.parse(extractJsonPayload(text));
  }
  throw Error("No available model");
}
