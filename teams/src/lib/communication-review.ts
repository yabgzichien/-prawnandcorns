import { reviewMessage } from "./communication.ts";
import type { GuidedQuestion } from "./guided-questions.ts";

export type ReviewInput = {
  kind: "email" | "aska";
  recipient: string;
  subject: string;
  body: string;
  context: string;
  instruction?: string;
  answers: { question: string; answer: string }[];
};
export type ReviewIssue = { code: string; message: string };
export type CommunicationReview = {
  source: "local" | "ai";
  issues: ReviewIssue[];
  questions: GuidedQuestion[];
  suggestion: { subject: string; body: string } | null;
};

const record = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
const bounded = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

export function parseReviewInput(raw: unknown): ReviewInput | null {
  const v = record(raw);
  if (!v || v.consent !== true || (v.kind !== "email" && v.kind !== "aska") || !bounded(v.recipient, 180) || !bounded(v.subject, 240) || !bounded(v.body, 5000) || typeof v.context !== "string" || v.context.length > 3000 || !Array.isArray(v.answers) || v.answers.length > 6) return null;
  if (v.instruction !== undefined && (v.kind !== "email" || !bounded(v.instruction, 500))) return null;
  const answers: ReviewInput["answers"] = [];
  for (const item of v.answers) {
    const a = record(item);
    if (!a || !bounded(a.question, 240) || !bounded(a.answer, 500)) return null;
    answers.push({ question: a.question, answer: a.answer });
  }
  return { kind: v.kind, recipient: v.recipient, subject: v.subject, body: v.body, context: v.context, answers, ...(typeof v.instruction === "string" ? { instruction: v.instruction } : {}) };
}

export function localCommunicationReview(input: ReviewInput): CommunicationReview {
  const issues: ReviewIssue[] = reviewMessage(input.subject, input.body).map(message => ({ code: "required", message }));
  const body = input.body;
  const push = (code: string, message: string) => issues.push({ code, message });
  if (/\b(asap|as soon as possible|sometime|whenever|later|soon|next week|this issue|that issue|that thing|something wrong)\b/i.test(body)) push("vague", "Check vague references or timing. Give the office a specific issue or date if you know it.");
  if (/\b(today|tomorrow|yesterday|next (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i.test(body)) push("date", "Relative dates may become unclear when the message is read later. Use a confirmed calendar date if relevant.");
  if (/\b(attached|attachment|enclosed)\b/i.test(body) && !/\b(no attachment|not attached)\b/i.test(body)) push("attachment", "Check that the stated attachment is actually included before sending.");
  if (/\b(urgent|immediately)\b/i.test(body)) push("urgency", "Check whether the urgency is accurate and whether the recipient needs a specific response time.");
  if (input.kind === "email" && !/\?|\b(request|ask|please|confirm|would like|could you|can you|need|unable|cannot|can't)\b/i.test(body)) push("request", "Make the intended outcome or question explicit.");
  if (/\b(kindly do the needful|please revert back)\b/i.test(body)) push("wording", "Use a direct request rather than an indirect or formulaic phrase.");
  return { source: "local", issues, questions: [], suggestion: null };
}

// Guard numerical identifiers, dates, times and amounts. Semantic equivalence still requires human review.
const numericFacts = (text: string): string[] => [...new Set(text.match(/\d+(?:[.,:]\d+)*/g) ?? [])].sort();

export function parseCommunicationReview(raw: unknown, input: ReviewInput): CommunicationReview | null {
  const v = record(raw);
  if (!v || !Array.isArray(v.issues) || !Array.isArray(v.questions) || !("suggestion" in v)) return null;
  const local = localCommunicationReview(input);
  const aiIssues: ReviewIssue[] = [];
  for (const value of v.issues.slice(0, 5)) {
    if (bounded(value, 300)) aiIssues.push({ code: "ai", message: value.trim() });
  }
  const questions: GuidedQuestion[] = [...new Set(v.questions.filter(q => bounded(q, 240)).map(q => q.trim()))].slice(0, 3).map((prompt, index) => ({
    id: "review-" + index, prompt, required: false, allowCustom: true,
  }));
  const candidate = record(v.suggestion);
  let suggestion: CommunicationReview["suggestion"] = null;
  if (!questions.length && candidate && bounded(candidate.subject, input.kind === "aska" ? 100 : 240) && bounded(candidate.body, input.kind === "aska" ? 900 : 5000) && !reviewMessage(candidate.subject, candidate.body).length) {
    const original = numericFacts(input.subject + "\n" + input.body);
    const allowed = numericFacts(input.subject + "\n" + input.body + "\n" + input.context + "\n" + input.answers.map(a => a.answer).join("\n"));
    const proposed = numericFacts(candidate.subject + "\n" + candidate.body);
    if (original.every(n => proposed.includes(n)) && proposed.every(n => allowed.includes(n))) {
      suggestion = { subject: candidate.subject.trim(), body: candidate.body.trim() };
    }
  }
  return { source: "ai", issues: [...local.issues, ...aiIssues], questions, suggestion };
}
