/** Explicit model choices for the localhost-only Gemini demo.
 * These are selectable identifiers, not a promise that a given API key has access.
 */
export const DEFAULT_LIGHT_FALLBACK_MODEL = "gemini-2.5-flash-lite";

export const GEMINI_MODEL_CHOICES = [
  { id: "gemini-2.5-flash", label: "Flash (faster)" },
  { id: "gemini-4-hydrogen", label: "Hydrogen (slower)" },
] as const;

export type SelectableGeminiModel = (typeof GEMINI_MODEL_CHOICES)[number]["id"];

export function isSelectableGeminiModel(value: unknown): value is SelectableGeminiModel {
  return typeof value === "string" && GEMINI_MODEL_CHOICES.some((choice) => choice.id === value);
}

/** A client can override the model only with an explicit allowlisted identifier.
 * Omitted model uses the server's existing configuration for compatibility.
 */
export function resolveGeminiModel(requested: unknown, configuredModel: string): string | null {
  if (requested === undefined) return configuredModel;
  return isSelectableGeminiModel(requested) ? requested : null;
}

/** Hydrogen falls back to Flash. Flash falls back to an explicit lighter model
 * (defaulting to Flash Lite) and never silently escalates to Hydrogen.
 */
export function fallbackForGeminiModel(model: SelectableGeminiModel, configuredFallback?: string): string {
  if (model === "gemini-4-hydrogen") return "gemini-2.5-flash";
  const candidate = configuredFallback?.trim() ?? "";
  if (
    /^[a-z0-9][a-z0-9.-]{0,80}$/i.test(candidate) &&
    candidate !== model &&
    candidate !== "gemini-4-hydrogen"
  ) {
    return candidate;
  }
  return DEFAULT_LIGHT_FALLBACK_MODEL;
}
