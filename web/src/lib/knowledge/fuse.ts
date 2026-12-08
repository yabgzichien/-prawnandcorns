/** Reciprocal rank fusion: each list adds 1 / (k + rank) to an id, so ids high in several lists win. */
export function fuse(lists: string[][], k = 60): string[] {
  const scores = new Map<string, number>();
  for (const list of lists) list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (k + i + 1)));
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
