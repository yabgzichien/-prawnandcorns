export type Scope = "programmes" | "campus-life";
export type Coverage = "found" | "weak" | "none";

export type KnowledgeDoc = { id: string; title: string; url: string; scope: Scope; owner: string; office?: string; fetchedOn: string };
export type KnowledgeChunk = { id: string; docId: string; section: string; text: string };

/** The shape of web/knowledge/index.json, written by scripts/kb-build.ts. */
export type KnowledgeIndex = {
  version: string;
  builtOn: string;
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
  df: Record<string, number>;
  avgLen: number;
  n: number;
};

/** matchedTerms holds the distinct original query terms that hit, so a synonym group counts once. */
/** share: the rarity-weighted part of the question this passage covers, 0 to 1. */
export type Ranked = { id: string; score: number; matchedTerms: string[]; share: number };
export type VectorHit = { id: string; similarity: number };
