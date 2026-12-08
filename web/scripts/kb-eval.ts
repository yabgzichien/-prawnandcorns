/**
 * Retrieval eval on the real snapshot. Keyword mode always; hybrid too when KB_EMBEDDINGS_ENABLED=true and keys are set.
 * node --env-file-if-exists=.env.local --experimental-strip-types scripts/kb-eval.ts
 */
import { readFileSync } from "node:fs";
import { loadIndex, searchKnowledge, type SearchDeps } from "../src/lib/knowledge/search.ts";
import { vectorSearchFromEnv } from "../src/lib/knowledge/vector.ts";
import type { KnowledgeIndex } from "../src/lib/knowledge/types.ts";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const index = loadIndex(read("../knowledge/index.json") as KnowledgeIndex);
const set = read("../knowledge/eval/questions.json") as { inScope: { q: string; expect: string[] }[]; outOfScope: string[] };

export async function evaluate(vector?: SearchDeps["vector"]) {
  const misses: string[] = [];
  let hits = 0;
  let ms = 0;
  for (const { q, expect } of set.inScope) {
    const r = await searchKnowledge(q, index, { vector, budgetMs: Number(process.env.KB_BUDGET_MS) || undefined });
    ms += (r.timings.vectorMs ?? r.timings.keywordMs);
    if (r.coverage !== "none" && r.results.some((x) => expect.includes(x.docId))) hits++;
    else misses.push(`${q} -> ${r.coverage}: ${r.results.map((x) => x.docId).join(", ") || "nothing"}`);
  }
  const leaks: string[] = [];
  for (const q of set.outOfScope) {
    const r = await searchKnowledge(q, index, { vector, budgetMs: Number(process.env.KB_BUDGET_MS) || undefined });
    if (r.coverage !== "none") leaks.push(`${q} -> ${r.coverage}: ${r.results[0]?.docId}`);
  }
  return { hits, total: set.inScope.length, misses, leaks, outTotal: set.outOfScope.length, avgMs: ms / set.inScope.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const show = (label: string, r: Awaited<ReturnType<typeof evaluate>>) => {
    console.log(`${label}: found the expected page in the top 4 for ${r.hits} of ${r.total}; out-of-scope returned none for ${r.outTotal - r.leaks.length} of ${r.outTotal}; average retrieval ${r.avgMs.toFixed(0)} ms`);
    for (const m of r.misses) console.log(`  miss: ${m}`);
    for (const l of r.leaks) console.log(`  leak: ${l}`);
  };
  show("Keyword", await evaluate());
  const vector = vectorSearchFromEnv();
  if (vector) show("Hybrid", await evaluate(vector));
  else console.log("Hybrid: skipped (set KB_EMBEDDINGS_ENABLED=true with OPENROUTER_API_KEY and the Supabase URL and key)");
}
