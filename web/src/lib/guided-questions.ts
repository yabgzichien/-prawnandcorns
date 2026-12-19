import { validParty } from "./library/party-size.ts";

export const GUIDED_INPUT_TYPES = ["text", "choice", "date", "time", "number", "confirmation"] as const;
export type GuidedInputType = typeof GUIDED_INPUT_TYPES[number];

export type GuidedQuestion = {
  id: string;
  prompt: string;
  options?: readonly string[];
  placeholder?: string;
  required?: boolean;
  allowCustom?: boolean;
  maxLength?: number;
  inputType?: GuidedInputType;
  min?: number;
  max?: number;
  validation?: "party-size" | "hostel-room" | "extension-date";
};

export type GuidedQuestionFlow = {
  id: string;
  questions: readonly GuidedQuestion[];
};

export type GuidedAnswer = { questionId: string; prompt: string; answer: string | null };
export type GuidedState = { index: number; answers: Record<string, string>; reviewing: boolean };

export const startGuidedFlow = (): GuidedState => ({ index: 0, answers: {}, reviewing: false });

/** Calendar values are date-only ISO strings, never converted through local time. */
export function isGuidedDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function formatGuidedDate(value: string): string {
  return isGuidedDate(value)
    ? new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(value + "T00:00:00Z"))
    : value;
}

export function canAnswer(question: GuidedQuestion, value: string): boolean {
  const trimmed = value.trim();
  if (question.validation === "party-size" && !validParty(trimmed)) return false;
  const option = Boolean(question.options?.includes(trimmed));
  if (!option || question.validation === "party-size") {
    if (question.inputType === "date" && !isGuidedDate(trimmed)) return false;
    if (question.inputType === "time" && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return false;
    if (question.inputType === "confirmation") return false;
    if (question.inputType === "number") {
      if (!/^-?\d+(?:\.\d+)?$/.test(trimmed)) return false;
      const numeric = Number(trimmed);
      if (!Number.isFinite(numeric) || (question.min !== undefined && numeric < question.min) || (question.max !== undefined && numeric > question.max)) return false;
    }
  }
  if (question.validation === "hostel-room" && !/^(?:D[1-5]|LY[1-9])[- ]+\d{2,4}[A-Z]?$/i.test(trimmed)) return false;
  if (question.validation === "extension-date" && !question.options?.includes(trimmed)) {
    if (!/^(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4})$/i.test(trimmed) || !Number.isFinite(Date.parse(trimmed))) return false;
  }
  return trimmed.length > 0 && trimmed.length <= (question.maxLength ?? 500) &&
    (question.allowCustom !== false || Boolean(question.options?.includes(trimmed)));
}

export function setGuidedAnswer(state: GuidedState, question: GuidedQuestion, value: string): GuidedState {
  return { ...state, answers: { ...state.answers, [question.id]: value.slice(0, question.maxLength ?? 500) } };
}

export function nextGuidedQuestion(flow: GuidedQuestionFlow, state: GuidedState, skip = false): GuidedState {
  const question = flow.questions[state.index];
  if (!question || state.reviewing || (skip ? question.required !== false : !canAnswer(question, state.answers[question.id] ?? ""))) return state;
  const answers = skip ? { ...state.answers, [question.id]: "" } : state.answers;
  return state.index + 1 === flow.questions.length
    ? { ...state, answers, reviewing: true }
    : { index: state.index + 1, answers, reviewing: false };
}

export function previousGuidedQuestion(state: GuidedState): GuidedState {
  if (state.reviewing) return { ...state, reviewing: false };
  return { ...state, index: Math.max(0, state.index - 1) };
}

export function collectGuidedAnswers(flow: GuidedQuestionFlow, state: GuidedState): GuidedAnswer[] | null {
  if (!state.reviewing || !flow.questions.length) return null;
  const result: GuidedAnswer[] = [];
  for (const question of flow.questions) {
    const answer = (state.answers[question.id] ?? "").trim();
    if (!canAnswer(question, answer) && (answer || question.required !== false)) return null;
    result.push({ questionId: question.id, prompt: question.prompt, answer: answer || null });
  }
  return result;
}
