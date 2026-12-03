export type GuidedQuestion = {
  id: string;
  prompt: string;
  options?: readonly string[];
  placeholder?: string;
  required?: boolean;
  allowCustom?: boolean;
};

export type GuidedQuestionFlow = {
  id: string;
  questions: readonly GuidedQuestion[];
};

export type GuidedAnswer = { questionId: string; prompt: string; answer: string | null };
export type GuidedState = { index: number; answers: Record<string, string>; reviewing: boolean };

export const startGuidedFlow = (): GuidedState => ({ index: 0, answers: {}, reviewing: false });

export function canAnswer(question: GuidedQuestion, value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 500 &&
    (question.allowCustom !== false || Boolean(question.options?.includes(trimmed)));
}

export function setGuidedAnswer(state: GuidedState, question: GuidedQuestion, value: string): GuidedState {
  return { ...state, answers: { ...state.answers, [question.id]: value.slice(0, 500) } };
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
