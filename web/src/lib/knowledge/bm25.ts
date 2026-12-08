import { expand } from "./synonyms.ts";
import type { Ranked } from "./types.ts";

export type TermCounts = { id: string; tf: Map<string, number>; len: number };

const K1 = 1.2;
const B = 0.75;

export function termCounts(id: string, tokens: string[]): TermCounts {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  return { id, tf, len: tokens.length };
}

export function bm25(queryTerms: string[], docs: TermCounts[], df: Record<string, number>, n: number, avgLen: number, limit = 20): Ranked[] {
  const idf = (form: string) => { const d = df[form] ?? 0; return Math.log(1 + (n - d + 0.5) / (d + 0.5)); };
  // A word the pages never use weighs the most, so a question about something absent cannot look covered.
  const terms = [...new Set(queryTerms)].map((term) => { const forms = expand(term); return { term, forms, weight: Math.min(...forms.map(idf)) }; });
  const totalWeight = terms.reduce((sum, t) => sum + t.weight, 0) || 1;
  const ranked: Ranked[] = [];
  for (const doc of docs) {
    let score = 0;
    const matched: string[] = [];
    let covered = 0;
    for (const { term, forms, weight } of terms) {
      // A synonym group scores as its best form, so "fee" does not outscore a page by also matching "payment".
      let best = 0;
      for (const form of forms) {
        const f = doc.tf.get(form);
        if (!f) continue;
        // The 1 + ... form of idf keeps it positive on a corpus this small.
        best = Math.max(best, (idf(form) * f * (K1 + 1)) / (f + K1 * (1 - B + (B * doc.len) / avgLen)));
      }
      if (best) {
        score += best;
        matched.push(term);
        covered += weight;
      }
    }
    if (score > 0) ranked.push({ id: doc.id, score, matchedTerms: matched, share: covered / totalWeight });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}
