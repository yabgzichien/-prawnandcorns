import { handbookQuestion } from "./scope.ts";
import { tokenize } from "./tokenize.ts";
import type { SearchResponse, SearchResult } from "./search.ts";

// Questions about the university, not the student's own records. Checked before the fee, room, dorm and booking routes.
const PERSONAL = /\b(my|mine|i owe|i booked|i paid|our)\b/i;
const PROGRAMME = /\b(programmes?|programs?|degrees?|bachelor|foundation|mba|dba|diplomas?|master'?s?|phd|postgraduate|undergraduate|majors?|school of|faculty|entry requirements?|admissions?|eligib\w*|intakes?|study (computer|software|data|engineering|medicine|accounting|business|journalism|physics|math\w*))\b/i;
const CAMPUS_LIFE = /\b(student handbook|student helpdesk|accommodation (fees?|rates?|types?|faq|services?|application)|apply (for|to) (a |the )?(hostel|accommodation|dorm\w*|room)|hostel (fees?|rates?|application|types?)|how much (is|does|are) (the )?(tuition|accommodation|hostel))\b/i;

export function isCampusInfoQuestion(raw: string): boolean {
  return handbookQuestion(raw) || (!PERSONAL.test(raw) && (PROGRAMME.test(raw) || CAMPUS_LIFE.test(raw)));
}

/** The one or two sentences of a passage that share the most words with the question. */
export function quotedSentences(query: string, result: SearchResult): string {
  const terms = new Set(tokenize(query));
  const body = result.text.replace(/<<<OUTSIDE SENDER TEXT\n|\nOUTSIDE SENDER TEXT>>>/g, "").split("\n").slice(1).join(" ");
  // Keep a matching list together instead of treating each Roman numeral as a sentence.
  const list = result.text.match(/Permitted items [^:\n]+:\s*((?:- [^\n]+\n?)+)/i);
  if (list && /\b(bring|items?|permitted|allowed)\b/i.test(query)) {
    return list[0].split("\n").filter((line, i) => !i || /^- [ivx]+\./i.test(line)).join(" ").replace(/:\s*- i\.\s*/i, ": ").replace(/\s+(?:- [ivx]+|ill)\.\s+/gi, ", ").trim();
  }
  const sentences = body.replace(/^#+\s*|\s-\s/g, " ").split(/(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => s.length > 20);
  const scored = sentences.map((s, i) => ({ s, i, hits: tokenize(s).filter((t) => terms.has(t)).length }));
  const best = scored.sort((a, b) => b.hits - a.hits || a.i - b.i).slice(0, 2).sort((a, b) => a.i - b.i);
  const text = best.map((b) => b.s).join(" ");
  return (text || result.excerpt).slice(0, 420);
}

/** Offline answer: quote the best passage, never write new claims. */
export function offlineAnswer(query: string, search: SearchResponse): string | null {
  const top = search.results[0];
  if (search.coverage === "none" || !top) return null;
  const quote = quotedSentences(query, top);
  if (/^Permitted items .*include:/i.test(quote) && /examination room/i.test(quote)) {
    const items = quote.slice(quote.indexOf(":") + 1).trim().replace(/, (Student ID|Water bottles)/g, "\n- $1");
    return `**You can bring these into the exam room** [1]\n\n- ${items}\n\nFrom the ${top.title}.`;
  }
  const lead = search.coverage === "weak" ? "This might not be exactly what you asked. " : "";
  return `${lead}Here is what **${top.title}** says [1]:\n\n> ${quote}\n\nThe sources are below. Check the page before you act.`;
}
