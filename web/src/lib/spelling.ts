/** Typo tolerance for the fixed rules that answer when no AI model is in use. */

/** Edits between two words, counting two swapped neighbouring letters as one. */
export function typoDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The known word that was probably meant, or null. Short words must be exact, since one letter changes their meaning. */
export function closestWord(word: string, known: readonly string[]): string | null {
  if (known.includes(word)) return word;
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const candidate of known) {
    const allowed = candidate.length <= 4 ? 0 : candidate.length <= 7 ? 1 : 2;
    if (candidate[0] !== word[0]) continue;
    const distance = typoDistance(word, candidate);
    if (distance <= allowed && distance < bestDistance) { best = candidate; bestDistance = distance; }
  }
  return best;
}

const CAMPUS_WORDS = [
  "assignment", "assignments", "deadline", "deadlines", "timetable", "schedule", "class", "classes", "lecture", "exams",
  "library", "booking", "bookings", "finance", "balance", "course", "courses", "elective", "electives", "events", "clubs",
  "today", "tomorrow", "upcoming",
] as const;

/** Misspelt campus words put right; everything else is left as typed. */
export function fixCampusTypos(text: string): string {
  return text.replace(/[A-Za-z]{4,}/g, (word) => {
    const lower = word.toLowerCase();
    const meant = closestWord(lower, CAMPUS_WORDS);
    return meant && meant !== lower ? meant : word;
  });
}
