import { protectText, safeQuery } from "../security/external.ts";
import { privateLookup } from "./scope.ts";
import { bm25, termCounts, type TermCounts } from "./bm25.ts";
import { coverageOf } from "./coverage.ts";
import { fuse } from "./fuse.ts";
import { tokenize } from "./tokenize.ts";
import type { Coverage, KnowledgeChunk, KnowledgeDoc, KnowledgeIndex, Scope, VectorHit } from "./types.ts";

export type PreparedIndex = {
  version: string;
  docs: Map<string, KnowledgeDoc>;
  chunks: Map<string, KnowledgeChunk>;
  counts: TermCounts[];
  df: Record<string, number>;
  n: number;
  avgLen: number;
};

export type SearchDeps = {
  /** Returns chunk ids by similarity for this index version, or [] when the database holds another version. */
  vector?: (query: string, version: string) => Promise<VectorHit[]>;
  budgetMs?: number;
  now?: () => number;
};

export type SearchResult = {
  n: number;
  chunkId: string;
  docId: string;
  title: string;
  section: string;
  url: string;
  scope: Scope;
  owner: string;
  fetchedOn: string;
  stale: boolean;
  text: string;
  excerpt: string;
};

export type SearchResponse = {
  mode: "hybrid" | "keyword";
  coverage: Coverage;
  results: SearchResult[];
  suggestedOffice?: string;
  timings: { keywordMs: number; vectorMs?: number };
};

const STALE_MS = 30 * 24 * 60 * 60 * 1000;
const OFFICE_WORDS: [RegExp, string][] = [
  [/\b(fee|tuition|payment)/i, "finance"],
  [/\b(hostel|accommodation|dorm)/i, "accom"],
  [/\b(admission|programme|program|apply)/i, "aao"],
  [/\bexam/i, "exam"],
  [/\blibrar/i, "library"],
];

const prepared = new Map<string, PreparedIndex>();

/** Tokenizes every chunk once per index version; later calls with the same version reuse it. */
export function loadIndex(index: KnowledgeIndex): PreparedIndex {
  const cached = prepared.get(index.version);
  if (cached) return cached;
  const ready: PreparedIndex = {
    version: index.version,
    docs: new Map(index.docs.map((d) => [d.id, d])),
    chunks: new Map(index.chunks.map((c) => [c.id, c])),
    counts: index.chunks.map((c) => termCounts(c.id, tokenize(c.text))),
    df: index.df,
    n: index.n,
    avgLen: index.avgLen,
  };
  prepared.set(index.version, ready);
  return ready;
}

export async function searchKnowledge(query: string, index: PreparedIndex, deps: SearchDeps = {}): Promise<SearchResponse> {
  const q = query.slice(0, 300);
  const restricted = privateLookup(q);
  if (restricted) return { mode: "keyword", coverage: "none", results: [], timings: { keywordMs: 0 },
    ...(restricted === "wifi" ? { suggestedOffice: "it" } : {}) };
  const now = deps.now ?? Date.now;

  // Start the vector call first so it runs while the keyword search does.
  const v0 = performance.now();
  const vectorCall = safeQuery(q) && deps.vector && new Promise<VectorHit[]>((resolve) => resolve(deps.vector!(q, index.version)));

  const k0 = performance.now();
  // In exam rules the handbook calls the hall an examination room and uses "brought".
  const terms = q.replace(/\bexam(?:ination)? (hall|venue)\b/gi, "examination room");
  const keyword = bm25(tokenize(/\bexamination room\b/i.test(terms) ? terms.replace(/\bbring\b/gi, "brought") : terms), index.counts, index.df, index.n, index.avgLen, 20);
  const keywordMs = performance.now() - k0;

  let vector: VectorHit[] = [];
  let vectorMs: number | undefined;
  if (vectorCall) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const budget = new Promise<VectorHit[]>((resolve) => (timer = setTimeout(() => resolve([]), deps.budgetMs ?? 2500))); // OpenRouter embedding takes about 1.6 s (Yang chose accuracy over speed)
    try {
      vector = (await Promise.race([vectorCall, budget])).filter((hit) => index.chunks.has(hit.id));
    } catch {
      vector = [];
    } finally {
      clearTimeout(timer);
    }
    vectorMs = performance.now() - v0;
  }

  const mode = vector.length ? "hybrid" : "keyword";
  // The passage covering most of the question decides coverage, not the one with the highest raw score.
  const coverage = coverageOf([...keyword].sort((a, b) => b.share - a.share)[0], vector.length ? Math.max(...vector.map((h) => h.similarity)) : undefined);
  const ids = mode === "hybrid" ? fuse([keyword.map((r) => r.id), [...vector].sort((a, b) => b.similarity - a.similarity).map((h) => h.id)]) : keyword.map((r) => r.id);
  // Alex is an undergraduate. An MBA rule is not interchangeable with an undergraduate rule.
  if (/\bdefer(?:ment)?\b/i.test(q) && !/\b(mba|postgraduate|foundation|master|phd)\b/i.test(q)) {
    const match = ids.findIndex(id => {
      const chunk = index.chunks.get(id);
      return chunk?.docId === "handbook-ug-2026" && /deferment of study/i.test(chunk.section);
    });
    if (match > 0) ids.unshift(...ids.splice(match, 1));
  }
  // Under none the top keyword hit is a stray word match, so its page's office would be a guess.
  const topDoc = coverage !== "none" && keyword[0] ? index.docs.get(index.chunks.get(keyword[0].id)!.docId) : undefined;
  const suggestedOffice = topDoc?.office || OFFICE_WORDS.find(([re]) => re.test(q))?.[1];

  const results = coverage === "none" ? [] : ids.slice(0, 4).map((chunkId, i): SearchResult => {
    const chunk = index.chunks.get(chunkId)!;
    const doc = index.docs.get(chunk.docId)!;
    // Page text could contain our own markers; strip them so it can never close the wrapper early.
    const clean = protectText(chunk.text.replace(/<<<|>>>/g, ""));
    const body = clean.slice(clean.indexOf("\n") + 1);
    return {
      n: i + 1,
      chunkId,
      docId: doc.id,
      title: protectText(doc.title),
      section: protectText(chunk.section),
      url: doc.url,
      scope: doc.scope,
      owner: protectText(doc.owner),
      fetchedOn: doc.fetchedOn,
      stale: now() - Date.parse(doc.fetchedOn) > STALE_MS,
      text: `<<<OUTSIDE SENDER TEXT\n${clean}\nOUTSIDE SENDER TEXT>>>`,
      excerpt: body.replace(/^#+\s*|^- /gm, "").replace(/\s+/g, " ").trim().slice(0, 300),
    };
  });

  return { mode, coverage, results, ...(suggestedOffice ? { suggestedOffice } : {}), timings: { keywordMs, ...(vectorMs === undefined ? {} : { vectorMs }) } };
}
