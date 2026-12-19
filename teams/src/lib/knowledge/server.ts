import index from "../../../knowledge/index.json";
import { loadIndex, searchKnowledge, type SearchResponse } from "./search.ts";
import type { KnowledgeIndex } from "./types.ts";
import { vectorSearchFromEnv } from "./vector.ts";

/** Server-side campus knowledge search over the committed snapshot; hybrid when embeddings are switched on. */
export function campusKnowledgeSearch(query: string): Promise<SearchResponse> {
  return searchKnowledge(query, loadIndex(index as KnowledgeIndex), { vector: vectorSearchFromEnv() ?? undefined });
}
