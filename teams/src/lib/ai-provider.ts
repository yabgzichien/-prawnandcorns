import {
  DEFAULT_LIGHT_FALLBACK_MODEL,
  fallbackForGeminiModel,
  isSelectableGeminiModel,
  type SelectableGeminiModel,
} from "./gemini-model-selection.ts";

export type AiProvider = "openrouter" | "gemini";

export const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
export const DEFAULT_OPENROUTER_MODEL = "google/gemini-3.1-flash-lite";
export const DEFAULT_OPENROUTER_FALLBACK_MODEL = "google/gemini-2.5-flash-lite";

export const OPENROUTER_MODEL_MAP: Record<SelectableGeminiModel, string> = {
  "gemini-2.5-flash": DEFAULT_OPENROUTER_MODEL,
  "gemini-4-hydrogen": "google/gemini-2.5-pro",
};

export type AiProviderConfig = {
  configured: boolean;
  provider: AiProvider;
  apiKey: string;
  model: string;
  fallbackModel: string;
};

export function isValidModelId(model: string, provider: AiProvider): boolean {
  if (!model || model.includes("..")) return false;
  if (provider === "openrouter") {
    return /^[a-z0-9][a-z0-9._-]{0,50}\/[a-z0-9][a-z0-9._:-]{0,80}$/i.test(model);
  }
  return /^[a-z0-9][a-z0-9.-]{0,80}$/i.test(model);
}

export function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "http://localhost:3491",
    "X-Title": "XMUM Compass",
  };
}

const GEMINI_TYPE_MAP: Record<string, string> = {
  OBJECT: "object",
  STRING: "string",
  NUMBER: "number",
  INTEGER: "integer",
  BOOLEAN: "boolean",
  ARRAY: "array",
};

export function toJsonSchema(node: unknown, strict = false): Record<string, unknown> {
  if (!node || typeof node !== "object" || Array.isArray(node)) {
    return { type: "object", properties: {} };
  }
  const src = node as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof src.type === "string") {
    const upper = src.type.toUpperCase();
    out.type = GEMINI_TYPE_MAP[upper] ?? src.type.toLowerCase();
  }
  if (typeof src.description === "string") {
    out.description = src.description;
  }
  if (Array.isArray(src.enum)) {
    out.enum = src.enum;
  }
  if (src.properties && typeof src.properties === "object" && !Array.isArray(src.properties)) {
    const props: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(src.properties as Record<string, unknown>)) {
      props[key] = toJsonSchema(val, strict);
    }
    out.properties = props;
  }
  if (src.items !== undefined) {
    out.items = toJsonSchema(src.items, strict);
  }
  if (Array.isArray(src.required)) {
    out.required = src.required;
  }
  if (strict && out.type === "object") {
    out.additionalProperties = false;
  }
  return out;
}

export function extractJsonPayload(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

export function extractOpenRouterText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (!part || typeof part !== "object") return "";
      const block = part as { type?: unknown; text?: unknown };
      if (block.type === "reasoning" || block.type === "thinking") return "";
      return typeof block.text === "string" ? block.text : "";
    })
    .join("");
}

// Preserve existing client identifiers and migrate only the confirmed retired OpenRouter model.
function normalizeOpenRouterModel(model: string): string {
  return model === "google/gemini-2.5-flash" ? DEFAULT_OPENROUTER_MODEL : model;
}

export function resolveAiProviderConfig(
  env: Record<string, string | undefined> = process.env,
): AiProviderConfig {
  const openRouterKey = env.OPENROUTER_API_KEY?.trim() || "";
  if (openRouterKey) {
    return {
      configured: true,
      provider: "openrouter",
      apiKey: openRouterKey,
      model: normalizeOpenRouterModel(env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL),
      fallbackModel: normalizeOpenRouterModel(env.OPENROUTER_FALLBACK_MODEL?.trim() || DEFAULT_OPENROUTER_FALLBACK_MODEL),
    };
  }

  const geminiKey = env.GEMINI_API_KEY?.trim() || "";
  const geminiModel = env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const geminiFallback = env.GEMINI_FALLBACK_MODEL?.trim() || DEFAULT_LIGHT_FALLBACK_MODEL;
  if (geminiKey) {
    return {
      configured: true,
      provider: "gemini",
      apiKey: geminiKey,
      model: geminiModel,
      fallbackModel: geminiFallback,
    };
  }

  return {
    configured: false,
    provider: "gemini",
    apiKey: "",
    model: geminiModel,
    fallbackModel: geminiFallback,
  };
}

function resolveProviderFallback(model: string, configuredFallback: string, provider: AiProvider): string {
  if (provider === "openrouter") {
    const candidate = configuredFallback.trim();
    if (
      isValidModelId(candidate, "openrouter") &&
      candidate !== model &&
      !(model === DEFAULT_OPENROUTER_MODEL && candidate === "google/gemini-2.5-pro")
    ) {
      return candidate;
    }
    if (model === "google/gemini-2.5-pro") return DEFAULT_OPENROUTER_MODEL;
    if (model !== DEFAULT_OPENROUTER_FALLBACK_MODEL) return DEFAULT_OPENROUTER_FALLBACK_MODEL;
    return "";
  }
  return isSelectableGeminiModel(model) ? fallbackForGeminiModel(model, configuredFallback) : configuredFallback;
}

export function resolveRequestModelAndFallback(
  requested: unknown,
  config: AiProviderConfig,
): { model: string; fallbackModel: string } | null {
  if (requested === undefined || requested === "") {
    return {
      model: config.model,
      fallbackModel: resolveProviderFallback(config.model, config.fallbackModel, config.provider),
    };
  }
  if (!isSelectableGeminiModel(requested)) return null;

  if (config.provider === "openrouter") {
    const mappedModel = OPENROUTER_MODEL_MAP[requested];
    const fallbackModel = requested === "gemini-4-hydrogen"
      ? DEFAULT_OPENROUTER_MODEL
      : resolveProviderFallback(mappedModel, config.fallbackModel, "openrouter");
    return { model: mappedModel, fallbackModel };
  }

  return {
    model: requested,
    fallbackModel: fallbackForGeminiModel(requested, config.fallbackModel),
  };
}
