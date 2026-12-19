/** Removes any [n] the model wrote that does not match a source returned in this request, and says so. */
export function checkCitations(text: string, validNs: number[]): { text: string; removed: number } {
  let removed = 0;
  const kept = text.replace(/\s*\[(\d+)\]/g, (match, n: string) => {
    if (validNs.includes(Number(n))) return match;
    removed++;
    return "";
  });
  if (!removed) return { text, removed };
  const note = removed === 1 ? "One reference did not match a source and was removed." : `${removed} references did not match a source and were removed.`;
  return { text: `${kept}\n\n${note}`, removed };
}
