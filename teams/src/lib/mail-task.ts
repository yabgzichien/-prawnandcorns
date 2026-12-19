import { demoFetch } from "@/lib/demo-fetch";
import type { Draft } from "./email.ts";
import { getTask, putTask, removeTasks, subscribeTasks } from "./task-store.ts";
import { reviewMessage } from "./communication.ts";

export type MailTask = {
  kind: "email";
  id: string;
  conversationId: string;
  need: string;
  draft: Draft;
  revision: number;
  proposal: { subject: string; body: string; basedOn: number } | null;
};

const consented = new Set<string>();
export const subscribeMailTasks = subscribeTasks;
export function getMailTask(id: string | null): MailTask | null { const task = getTask(id); return task?.kind === "email" ? task : null; }
export function setMailTaskConsent(id: string, enabled: boolean) { if (enabled) consented.add(id); else consented.delete(id); }
export const hasMailTaskConsent = (id: string) => Boolean(getMailTask(id)) && consented.has(id);
export function isMailEditRequest(prompt: string): boolean {
  // Explicit new campus actions are not trapped in the email workspace.
  return /\b(?:rewrite|rephrase|polish|shorten|summari[sz]e|proofread|translate|refine|more (?:polite|courteous|professional|natural|formal|concise|friendly)|less (?:formal|wordy)|make (?:it|this|the email)|(?:change|set|update|edit) (?:the )?(?:subject|body|message|email|draft|deadline|date)|(?:add|remove|delete|replace) (?:the |a |an |that |this |my )?(?:paragraph|sentence|line|greeting|closing|reason|word|detail)|send (?:it|this|the email|now)|what does (?:this|the email) mean)\b/i.test(prompt) || /(?:修改|改写|润色|简短|礼貌|翻译|邮件主题|这封邮件|发出去|ringkaskan|terjemahkan|ubah subjek)/i.test(prompt);
}
export function stageMailProposal(id: string, conversationId: string, revision: number, next: Pick<Draft, "subject" | "body">): boolean {
  const task = getMailTask(id);
  if (!task || task.conversationId !== conversationId || task.revision !== revision || next.subject.length > 240 || next.body.length > 5000 || reviewMessage(next.subject, next.body).length || (next.subject === task.draft.subject && next.body === task.draft.body)) return false;
  putTask({ ...task, proposal: { ...next, basedOn: revision } });
  return true;
}

export function createMailTask(conversationId: string, need: string, draft: Draft): MailTask {
  const id = globalThis.crypto.randomUUID();
  const task: MailTask = { kind: "email", id, conversationId, need, draft: { ...draft, to: { ...draft.to } }, revision: 0, proposal: null };
  putTask(task);
  return task;
}

export function editMailTask(id: string, patch: Partial<Pick<Draft, "subject" | "body">>): void {
  const task = getMailTask(id);
  if (!task) return;
  const draft = { ...task.draft, ...patch };
  if (draft.subject === task.draft.subject && draft.body === task.draft.body) return;
  putTask({ ...task, draft, revision: task.revision + 1, proposal: null });
}

export function proposeMailEdit(id: string, conversationId: string, prompt: string): string {
  const task = getMailTask(id);
  if (!task || task.conversationId !== conversationId) return "Return to the conversation that opened this email before requesting changes. Your draft is unchanged.";
  const { subject, body } = task.draft;
  const explicitSubject = prompt.match(/^\s*(?:please\s+)?(?:change|set|update) (?:the )?subject to[:\s]+(.+?)\s*$/i);
  const next = { subject, body };
  if (explicitSubject) {
    next.subject = explicitSubject[1].replace(/^["']|["']$/g, "").trim();
  } else if (/\b(shorter|shorten|more concise|less wordy)\b/i.test(prompt)) {
    // Only trim exact, non-factual courtesy sentences. Keep confirmed details and identity.
    next.body = body.replace(/^I hope (?:this email finds you well|you are well)\.\s*\n+/gim, "").replace(/^Thank you for your help\.\s*\n+/gim, "");
  } else if (/\b(more polite|more courteous|more professional)\b/i.test(prompt)) {
    if (!/\bthank you\b/i.test(body)) next.body = body.trimEnd() + "\n\nThank you for your consideration.";
  } else {
    return "This workspace can currently suggest a shorter email, a more courteous closing, or a specific subject change. For other changes, edit the draft or open Check wording. Nothing was sent.";
  }
  if (next.subject.length > 240 || next.body.length > 5000 || reviewMessage(next.subject, next.body).length) return "That change needs a valid subject and message. Your draft is unchanged.";
  if (next.subject === subject && next.body === body) return "I could not make a safe change without removing or changing your information. Your draft is unchanged.";
  stageMailProposal(id, conversationId, task.revision, next);
  return "I've prepared a suggested edit. Close the assistant to review and apply it in your email workspace. Nothing has been sent.";
}

export function applyMailProposal(id: string, revision: number): boolean {
  const task = getMailTask(id);
  if (!task?.proposal || task.revision !== revision || task.proposal.basedOn !== revision) return false;
  editMailTask(id, { subject: task.proposal.subject, body: task.proposal.body });
  return true;
}

export function discardMailProposal(id: string): void {
  const task = getMailTask(id);
  if (!task?.proposal) return;
  putTask({ ...task, proposal: null });
}

export function clearMailTasks(): void { removeTasks(t => t.kind === "email"); consented.clear(); }


// Model access is opt-in per task. Local rules remain available without transmitting a draft.
export async function requestMailEdit(id: string, conversationId: string, prompt: string, signal: AbortSignal, modelReady: boolean): Promise<string> {
  const task = getMailTask(id);
  if (!task || task.conversationId !== conversationId) return "Return to the conversation that opened this email before requesting changes. Your draft is unchanged.";
  if (signal.aborted) return "";
  if (/^\s*(?:please\s+)?(?:send|submit|deliver)\b/i.test(prompt) || /(?:发出去|发送邮件)/.test(prompt)) return "Please review and use Send email yourself. Nothing was sent.";
  // Exact subject edits do not need a model round trip.
  if (/^\s*(?:please\s+)?(?:change|set|update) (?:the )?subject to[:\s]+/i.test(prompt) || !modelReady || !hasMailTaskConsent(id)) {
    const result = proposeMailEdit(id, conversationId, prompt);
    return !hasMailTaskConsent(id) && result.startsWith("This workspace") ? "Enable AI wording in your email workspace for more flexible edits, or edit the draft directly. Nothing was sent." : result;
  }
  try {
    const response = await demoFetch("/api/communication-review", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal,
      body: JSON.stringify({ kind: "email", recipient: task.draft.to.name, subject: task.draft.subject, body: task.draft.body, context: task.need.slice(0, 3000), instruction: prompt.slice(0, 500), answers: [], consent: true }),
    });
    if (!response.ok) throw new Error("Review unavailable");
    const result = await response.json();
    if (signal.aborted) return "";
    const current = getMailTask(id);
    if (!current || current.revision !== task.revision || !hasMailTaskConsent(id)) return "The draft or AI permission changed while I was working. Please ask again. Nothing was changed.";
    if (Array.isArray(result.questions) && result.questions.length) return "I need a little more information: " + result.questions.map((q: { prompt?: string }) => q.prompt).filter(Boolean).slice(0, 3).join(" ") + " Your draft is unchanged.";
    if (result.suggestion && typeof result.suggestion.subject === "string" && typeof result.suggestion.body === "string" && stageMailProposal(id, conversationId, task.revision, result.suggestion)) return "I've prepared a suggested edit. Close the assistant to review and apply it in your email workspace. Nothing has been sent.";
    return "I could not prepare a safe wording change. Please review the draft or edit the details directly. Nothing was changed.";
  } catch {
    if (signal.aborted) return "";
    if (getMailTask(id)?.revision !== task.revision) return "The draft changed while I was working. Please ask again.";
    return "AI wording is unavailable. Your draft is unchanged. You can edit it directly or try again.";
  }
}
