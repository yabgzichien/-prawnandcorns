/**
 * The vector half of campus knowledge search: embed the question with Gemini's embedding model through OpenRouter,
 * ask Supabase for the closest passages of the same index version. Server only (uses OPENROUTER_API_KEY). Returns null when switched off,
 * so search stays keyword-only; any failure is thrown and search.ts falls back to keyword.
 */
// Passages and questions must be embedded through the same route: OpenRouter drops Gemini's task type, so its
// vectors differ from direct Gemini ones (cosine 0.89 on a test passage) and the two must not be mixed.
export const EMBED_MODEL = "google/gemini-embedding-001";
export const EMBED_DIMS = 768;

import type { VectorHit } from "./types.ts";
export type { VectorHit };
export type VectorSearch = (query: string, version: string) => Promise<VectorHit[]>;

/** Gemini returns unit vectors only at full size, so a reduced vector is normalised for cosine search. */
export function normalise(values: number[]): number[] {
  const len = Math.hypot(...values) || 1;
  return values.map((v) => v / len);
}

export async function embedTexts(texts: string[], apiKey: string, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<number[][]> {
  const res = await fetcher("https://openrouter.ai/api/v1/embeddings", {
    method: "POST", redirect: "error",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ model: EMBED_MODEL, input: texts, dimensions: EMBED_DIMS }),
    signal,
  });
  if (!res.ok) throw new Error(`Embedding failed with HTTP ${res.status}`);
  const body = (await res.json()) as { data?: { index?: number; embedding?: number[] }[] };
  const out = (body.data ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((e) => normalise(e.embedding ?? []));
  if (out.length !== texts.length || out.some((v) => v.length !== EMBED_DIMS)) throw new Error("Embedding returned an unexpected shape");
  return out;
}

const cache = new Map<string, number[]>();

/** Built from env; null unless KB_EMBEDDINGS_ENABLED=true and both keys exist (production needs Yang's go-ahead). */
export function vectorSearchFromEnv(env: Record<string, string | undefined> = process.env, fetcher: typeof fetch = fetch): VectorSearch | null {
  const apiKey = env.OPENROUTER_API_KEY?.trim();
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (env.KB_EMBEDDINGS_ENABLED !== "true" || !apiKey || !url || !key) return null;
  return async (query, version) => {
    const cacheKey = query.trim().toLowerCase();
    let vec = cache.get(cacheKey);
    if (!vec) {
      [vec] = await embedTexts([query], apiKey, fetcher);
      if (cache.size > 200) cache.clear(); // shortcut: crude cap, fine for a demo's repeated questions
      cache.set(cacheKey, vec);
    }
    const res = await fetcher(`${url}/rest/v1/rpc/match_kb_chunks`, {
      method: "POST", redirect: "error",
      headers: { "content-type": "application/json", apikey: key, authorization: `Bearer ${key}` },
      body: JSON.stringify({ query_embedding: `[${vec.join(",")}]`, match_version: version, match_count: 20 }),
    });
    if (!res.ok) throw new Error(`Supabase match failed with HTTP ${res.status}`);
    const rows = (await res.json()) as { id?: unknown; similarity?: unknown }[];
    return rows.filter((r) => typeof r.id === "string" && typeof r.similarity === "number").map((r) => ({ id: r.id as string, similarity: r.similarity as number }));
  };
}
