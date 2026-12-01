import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_OPENROUTER_FALLBACK_MODEL,
  DEFAULT_OPENROUTER_MODEL,
  isValidModelId,
  resolveAiProviderConfig,
  resolveRequestModelAndFallback,
  toJsonSchema,
} from "../src/lib/ai-provider.ts";

test("resolveAiProviderConfig prioritizes OPENROUTER_API_KEY and falls back to GEMINI_API_KEY", () => {
  const orConfig = resolveAiProviderConfig({
    OPENROUTER_API_KEY: "or-key",
    OPENROUTER_MODEL: "google/gemini-2.5-flash",
    OPENROUTER_FALLBACK_MODEL: "google/gemini-2.5-flash-lite",
    GEMINI_API_KEY: "gem-key",
  });
  assert.equal(orConfig.configured, true);
  assert.equal(orConfig.provider, "openrouter");
  assert.equal(orConfig.model, "google/gemini-2.5-flash");
  assert.equal(orConfig.fallbackModel, "google/gemini-2.5-flash-lite");

  const gemConfig = resolveAiProviderConfig({
    GEMINI_API_KEY: "gem-key",
    GEMINI_MODEL: "gemini-2.5-flash",
  });
  assert.equal(gemConfig.configured, true);
  assert.equal(gemConfig.provider, "gemini");
  assert.equal(gemConfig.model, "gemini-2.5-flash");

  const empty = resolveAiProviderConfig({});
  assert.equal(empty.configured, false);
  assert.equal(empty.provider, "gemini");
});

test("isValidModelId validates OpenRouter and Gemini identifiers safely", () => {
  assert.equal(isValidModelId("google/gemini-2.5-flash", "openrouter"), true);
  assert.equal(isValidModelId("google/gemini-2.5-flash-lite", "openrouter"), true);
  assert.equal(isValidModelId("google/../secret", "openrouter"), false);
  assert.equal(isValidModelId("gemini-2.5-flash", "openrouter"), false);
  assert.equal(isValidModelId("gemini-2.5-flash", "gemini"), true);
  assert.equal(isValidModelId("bad/model", "gemini"), false);
});

test("resolveRequestModelAndFallback maps UI model choices when OpenRouter is active", () => {
  const config = resolveAiProviderConfig({ OPENROUTER_API_KEY: "or-key" });

  assert.deepEqual(resolveRequestModelAndFallback(undefined, config), {
    model: DEFAULT_OPENROUTER_MODEL,
    fallbackModel: DEFAULT_OPENROUTER_FALLBACK_MODEL,
  });
  assert.deepEqual(resolveRequestModelAndFallback("gemini-2.5-flash", config), {
    model: "google/gemini-2.5-flash",
    fallbackModel: "google/gemini-2.5-flash-lite",
  });
  assert.deepEqual(resolveRequestModelAndFallback("gemini-4-hydrogen", config), {
    model: "google/gemini-2.5-pro",
    fallbackModel: "google/gemini-2.5-flash",
  });
  assert.equal(resolveRequestModelAndFallback("unknown-model", config), null);
});

test("toJsonSchema converts nested uppercase Gemini schema types and strictness", () => {
  const converted = toJsonSchema(
    {
      type: "OBJECT",
      properties: {
        facts: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: {
              summary: { type: "STRING" },
            },
            required: ["summary"],
          },
        },
      },
      required: ["facts"],
    },
    true,
  );

  assert.equal(converted.type, "object");
  assert.equal(converted.additionalProperties, false);
  const facts = (converted.properties as Record<string, Record<string, unknown>>).facts;
  assert.equal(facts.type, "array");
  const item = facts.items as Record<string, unknown>;
  assert.equal(item.type, "object");
  assert.equal(item.additionalProperties, false);
  assert.equal((item.properties as Record<string, Record<string, unknown>>).summary.type, "string");
});
