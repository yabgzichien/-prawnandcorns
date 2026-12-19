import type { Coverage, Ranked } from "./types.ts";

// Tuned on the real snapshot (46 pages) with knowledge/eval/questions.json on 8 Dec 2026. Raw BM25 scores grow
// with the corpus and did not separate off-topic questions, so the keyword rule uses `share`: the rarity-weighted
// part of the question the best passage covers. In-scope questions covered 0.43 to 1.0; off-topic ones 0 to 0.63,
// none at 0.75 or more. Keyword search cannot tell "phone number of my lecturer" (0.62) from a real question at that
// level, so those stay weak, never found. The similarity floors are starting values until hybrid is measured.
// Re-measured on 8 Dec 2026 with four handbook PDFs added (50 pages, 450 passages, 43 in-scope questions): thresholds
// unchanged. In-scope lows are now 0.46 (attendance, MBA duration) while weak leaks sit at 0.58 to 0.63, so no SHARE
// value separates them; keyword mode gets 40 of 43, off-topic 0 found and 4 of 6 none. Two older questions (hostel room
// types, where to find the handbook) now lose their page to handbook passages outside the BM25 top 10, which no
// threshold or chunk size fixes. Added synonyms exam/examination and phd/ph/doctoral ("examination", "Ph.D.").
export const SIM_FOUND = 0.72;
export const SIM_WEAK = 0.6;
export const SHARE_FOUND = 0.75;
export const SHARE_WEAK = 0.4;

/** topSimilarity is undefined in keyword mode, so only the keyword conditions apply. */
export function coverageOf(topKeyword: Ranked | undefined, topSimilarity?: number): Coverage {
  const sim = topSimilarity ?? 0;
  const share = topKeyword?.share ?? 0;
  const terms = topKeyword?.matchedTerms.length ?? 0;
  if (sim >= SIM_FOUND || (terms >= 2 && share >= SHARE_FOUND)) return "found";
  if (sim >= SIM_WEAK || (terms >= 2 && share >= SHARE_WEAK)) return "weak";
  return "none";
}
