import type { AgentCard } from "./agent.ts";
import { detectDormIssue, draftTicket, parseLocation } from "./aska.ts";
import { emailQuestions, needsOnset, needsSymptom } from "./communication.ts";
import { composeEmail, extractNeed, routeDepartment } from "./email.ts";
import { DEPARTMENTS, type Department } from "./data/life.ts";
import { COURSES } from "./data/academics.ts";
import { canAnswer, formatGuidedDate, type GuidedAnswer, type GuidedQuestion, type GuidedQuestionFlow } from "./guided-questions.ts";

export type GuidedCommunication = {
  kind: "email" | "aska";
  original: string;
  need: string;
  recipient?: string;
  flow: GuidedQuestionFlow;
};

const lecturer: Department = { id: "lecturer", name: "Course lecturer (demo)", email: "lecturer@demo.invalid", handles: "Course enquiries", keywords: [] };
const recipients = [...DEPARTMENTS, lecturer];
const extension = /\b(extension|extend|more time|postpone)\b/i;
const assignment = /\b(assignment|coursework)\b/i;
const specificReason = /\b(because|due to|reason is|owing to)\s+\S/i;
const genericRecipient = /\b(?:my|the|course)\s+lecturer\b/i;
const possibleDates = "Ask what dates are possible";

export function prepareGuidedCommunication(raw: string): GuidedCommunication | null {
  const original = raw.trim();
  if (!original || original.length > 4000) return null;
  // Do not intercept questions about procedures or urgent faults.
  if (/^(?:how|where|why|what is|what are)\b/i.test(original)) return null;
  const issue = detectDormIssue(original);
  if (issue?.urgent) return null;
  if (issue && !/^(?:show|list|find|check|tell me about)\b/i.test(original)) {
    const questions: GuidedQuestion[] = [];
    if (!parseLocation(original)) questions.push({ id: "location", prompt: "Which block and room are you staying in?", placeholder: "Example: D3-512", validation: "hostel-room" });
    if (needsSymptom(original)) {
      const options = issue.kind === "aircon" ? ["Not cooling", "Water leaking", "Will not turn on"] : undefined;
      questions.push({ id: "symptom", prompt: "What exactly is happening?", options, placeholder: "Describe the problem" });
    }
    if (needsOnset(original)) questions.push({ id: "onset", prompt: "When did the problem start?", inputType: "date", options: ["Today", "Yesterday", "More than a week ago"], required: false });
    return { kind: "aska", original, need: original, flow: { id: "aska", questions } };
  }

  const isExtension = extension.test(original) && assignment.test(original);
  const asksForDraft = /\b(?:write|draft|compose|prepare|send)\b.*\b(?:e-?mail|mail|letter|message)\b|^\s*(?:please\s+|help me\s+)?email\b/i.test(original);
  const asksForExtension = isExtension && /\b(request|ask|apply|help me|need|want)\b/i.test(original);
  if (!asksForDraft && !asksForExtension) return null;

  const need = extractNeed(original).replace(/^help me\s+/i, "").replace(/^email\s+(?:the\s+)?academic affairs(?: office)?\s+(?:to\s+)?/i, "");
  const explicit = recipients.find(d => original.toLowerCase().includes(d.name.toLowerCase())) ?? (/\bacademic affairs\b/i.test(original) ? DEPARTMENTS.find(d => d.id === "aao") : undefined);
  const routeText = original.replace(/\b(e-?mail|mail|message|write|draft|compose|prepare)\b/gi, "");
  const inferred = routeDepartment(routeText);
  const routed = explicit ?? (genericRecipient.test(original) ? lecturer : inferred.length === 1 ? inferred[0].dept : undefined);
  const missing = emailQuestions(need);
  const questions: GuidedQuestion[] = [];
  if (!routed) questions.push({
    id: "recipient", prompt: "Who should receive this email?",
    options: isExtension ? [lecturer.name, "Academic Affairs Office"] : recipients.map(d => d.name),
    allowCustom: false,
  });
  if (missing.some(q => q.id === "course")) questions.push({
    id: "course", prompt: "Which module or assignment is affected?", options: COURSES.slice(0, 3).map(c => c.code + " " + c.title),
    placeholder: "Module code and assignment", required: isExtension,
  });
  if (isExtension && !specificReason.test(original)) questions.push({
    id: "reason", prompt: "Why do you need an extension?", options: ["Overlapping deadlines", "Personal circumstances", "Health reasons"], required: false,
  });
  if (missing.some(q => q.id === "request")) questions.push({ id: "request", prompt: "What would you like them to do?", placeholder: "Describe your request" });
  if (missing.some(q => q.id === "deadline")) questions.push({
    id: "deadline", prompt: "When would you like the new deadline to be?", options: [possibleDates],
    inputType: "date", placeholder: "Choose a date",
  });
  return { kind: "email", original, need, recipient: routed?.id, flow: { id: "email", questions } };
}

export function finishGuidedCommunication(request: GuidedCommunication, answers: GuidedAnswer[]): Extract<AgentCard, { kind: "email" | "aska" }> | null {
  // Rebuild from the original request, not from stored or client-supplied question metadata.
  const fresh = prepareGuidedCommunication(request.original);
  if (!fresh || fresh.kind !== request.kind || answers.length !== fresh.flow.questions.length) return null;
  const values: Record<string, string> = {};
  for (const q of fresh.flow.questions) {
    const matches = answers.filter(a => a.questionId === q.id);
    if (matches.length !== 1) return null;
    const value = matches[0].answer?.trim() ?? "";
    if (value ? !canAnswer(q, value) : q.required !== false) return null;
    values[q.id] = value;
  }
  if (fresh.kind === "aska") {
    const loc = values.location ? parseLocation(values.location) : parseLocation(fresh.original);
    const details = [fresh.original, values.location && "Location: " + values.location, values.symptom && "Observed issue: " + values.symptom, values.onset && "Started: " + formatGuidedDate(values.onset)].filter(Boolean).join("\n");
    const draft = draftTicket(details, loc ?? {});
    return draft ? { kind: "aska", draft } : null;
  }
  const to = recipients.find(d => d.id === fresh.recipient || d.name === values.recipient);
  if (!to) return null;
  const need = [
    fresh.need,
    values.request && "My request is: " + values.request,
    values.course && "This concerns " + values.course,
    values.reason && "Reason for the request: " + values.reason,
    values.deadline && (values.deadline === possibleDates ? "Could you please advise on the possible extension dates?" : "I would like to request an extension until " + formatGuidedDate(values.deadline)),
  ].filter(Boolean).join("\n");
  const draft = composeEmail(to, need);
  if (to.id === "lecturer") draft.body = draft.body.replace("Dear Course lecturer (demo) team,", "Dear Lecturer,");
  return { kind: "email", draft, need, clarified: true };
}
