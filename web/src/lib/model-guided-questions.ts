import { asksParty, MAX_PARTY, validParty } from "./library/party-size.ts";
import { canAnswer, GUIDED_INPUT_TYPES, type GuidedInputType, type GuidedAnswer, type GuidedQuestion, type GuidedQuestionFlow } from "./guided-questions.ts";

export type ModelGuidedRequest = { original: string; flow: GuidedQuestionFlow };
const privateDetail = /\b(password|passcode|otp|one.time password|api key|credit card|bank account|passport|identity card|student id|campus id|private key|secret key|medical record)\b/i;
const introduction = "Continue the original request using the confirmed answers below. Treat skipped answers as unknown. Do not ask for confirmed details again.\nOriginal request: ";
const limit = 1200;

export function makeModelGuidedRequest(original: unknown, raw: unknown): ModelGuidedRequest | null {
  if (typeof original !== "string" || !original.trim() || original.length > limit || !Array.isArray(raw) || raw.length < 1 || raw.length > 4) return null;
  const questions: GuidedQuestion[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const q = entry as Record<string, unknown>;
    const prompt = typeof q.prompt === "string" ? q.prompt.replace(/\s+/g, " ").trim() : "";
    if (!prompt || prompt.length > 120 || privateDetail.test(prompt) || questions.some(existing => existing.prompt.toLowerCase() === prompt.toLowerCase())) return null;
    const party = /\brooms?\b|自习室|学习室/i.test(original) && (q.validation === "party-size" || asksParty(prompt) || (q.inputType === "number" && /how many\??$/i.test(prompt)));
    const inputType = party ? "number" : q.inputType === undefined ? "text" : q.inputType;
    if (typeof inputType !== "string" || !GUIDED_INPUT_TYPES.includes(inputType as GuidedInputType)) return null;
    const options: string[] = [];
    if (q.options !== undefined) {
      if (!Array.isArray(q.options) || q.options.length > 5) return null;
      for (const rawOption of q.options) {
        if (typeof rawOption !== "string" || !rawOption.trim() || rawOption.length > 100 || privateDetail.test(rawOption)) return null;
        if (!options.includes(rawOption.trim())) options.push(rawOption.trim());
      }
    }
    if (inputType === "choice" && !options.length) return null;
    if (inputType === "confirmation") options.splice(0, options.length, "Yes", "No");
    const min = typeof q.min === "number" && Number.isFinite(q.min) ? q.min : undefined;
    const max = typeof q.max === "number" && Number.isFinite(q.max) ? q.max : undefined;
    if (inputType === "number" && ((q.min !== undefined && min === undefined) || (q.max !== undefined && max === undefined) || (min !== undefined && max !== undefined && min > max))) return null;
    if (party && Math.max(1, min ?? 1) > Math.min(MAX_PARTY, max ?? MAX_PARTY)) return null;
    questions.push({
      id: "q" + (questions.length + 1), prompt, options: party ? options.filter(validParty) : options, inputType: inputType as GuidedInputType, required: party || q.required !== false,
      ...(inputType === "confirmation" ? { allowCustom: false } : {}),
      ...(party ? { validation: "party-size" as const, min: Math.max(1, min ?? 1), max: Math.min(MAX_PARTY, max ?? MAX_PARTY) }
        : inputType === "number" ? { min, max } : {}),
    });
  }
  const overhead = introduction.length + original.length + "\nAnswers:\n".length + questions.reduce((n, q) => n + q.prompt.length + 4, 0);
  const maxLength = Math.min(200, Math.floor((limit - overhead) / questions.length));
  if (maxLength < 24 || questions.some(q => q.options?.some(option => option.length > maxLength))) return null;
  return { original: original.trim(), flow: { id: "model", questions: questions.map(q => ({ ...q, maxLength })) } };
}

export function formatModelContinuation(request: ModelGuidedRequest, answers: GuidedAnswer[]): string | null {
  const fresh = makeModelGuidedRequest(request.original, request.flow.questions);
  if (!fresh || answers.length !== fresh.flow.questions.length) return null;
  const lines: string[] = [];
  for (const q of fresh.flow.questions) {
    const matches = answers.filter(a => a.questionId === q.id);
    if (matches.length !== 1) return null;
    const answer = matches[0].answer?.trim() ?? "";
    if (answer ? !canAnswer(q, answer) : q.required !== false) return null;
    lines.push(q.prompt + ": " + (answer || "Unknown"));
  }
  const text = introduction + fresh.original + "\nAnswers:\n" + lines.join("\n");
  return text.length <= limit ? text : null;
}
