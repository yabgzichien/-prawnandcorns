const STOPWORDS = new Set(
  "a about an and any are as at be by can could do does for from get had has have how i if in into is it its know many me much my need of on or our please should so tell than that the their them then there these they this to want was we were what when where which who why will with would you your".split(" "),
);

// Crude plural folding. Short words and -ss/-us/-is endings (class, campus, analysis) are left alone.
export function stem(word: string): string {
  if (word.length <= 3 || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("sses")) return word.slice(0, -2);
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/([a-z])-(?=[a-z])/g, "$1") // "pre-university" and "e-mail" become one word on both sides
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOPWORDS.has(w))
    .map(stem);
}
