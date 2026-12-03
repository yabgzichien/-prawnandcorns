export type GuidedQuestion = { id: string; label: string; example: string; optional?: boolean };

/** Offline guidance is deliberately conservative: the student's words remain the source of truth. */
export function emailQuestions(need: string): GuidedQuestion[] {
  const text = need.trim();
  if (!text) return [];
  const questions: GuidedQuestion[] = [];
  const action = /\b(ask|request|confirm|check|clarify|explain|enquire|inquire|resolve|fix|receipt|refund|appeal|extension|extend|change|apply|report|book|cancel|cannot|can't|unable|not working|failed|clash)\b/i;
  if (!action.test(text)) questions.push({ id: "request", label: "What would you like the office to do?", example: "Confirm the amount due, or explain the payment process" });
  if (/\b(extension|extend|more time|postpone)\b/i.test(text) && !/\b(until|by|to)\s+(?:\d{1,2}[ /.-]|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d)|\b(?:available|possible|proposed)\s+(?:extension\s+)?dates\b/i.test(text)) {
    questions.push({ id: "deadline", label: "When would you like the new deadline to be?", example: "31 December 2026, or ask what dates are possible" });
  }
  if (/\b(assignment|coursework|class clash|two classes)\b/i.test(text) && !/\b[A-Z]{2,5}\s?\d{3,4}\b/i.test(text)) questions.push({ id: "course", label: "Which module or assignment is affected?", example: "SWE204 Assignment 1", optional: true });
  return questions;
}

export function needsSymptom(description: string): boolean {
  return /\b(not working|broken|faulty|does not work|doesn't work)\b/i.test(description) && !/\b(leak\w*|not cooling|no power|flicker\w*|sparks?|noise|blocked|overflow\w*)\b/i.test(description);
}

export function needsOnset(description: string): boolean {
  return !/\b(since|started|began|yesterday|today|this morning|last night|for \d+ (?:days?|hours?|weeks?))\b|\b\d{4}-\d{2}-\d{2}\b/i.test(description);
}

export function addGuidedAnswers(need: string, questions: GuidedQuestion[], answers: Record<string, string>): string {
  const details = questions.flatMap(q => {
    const value = answers[q.id]?.trim();
    if (!value) return [];
    if (q.id === "deadline") return [/^(?:not sure|unknown|ask|what dates)/i.test(value) ? "Could you please advise on the available extension dates?" : "I would like to request a new deadline of " + value.replace(/[.!?]+$/, "") + "."];
    if (q.id === "request") return [/^(?:could|can|would|please|i)\b/i.test(value) ? value : /^(?:confirm|check|explain|provide|clarify|send|review|advise|help)\b/i.test(value) ? "Could you please " + value.charAt(0).toLowerCase() + value.slice(1).replace(/[.!?]+$/, "") + "?" : "My request is: " + value];
    return ["This concerns " + value.replace(/[.!?]+$/, "") + "."];
  });
  return [need.trim(), ...details].filter(Boolean).join("\n");
}

/** A mechanical final check, not a claim that an arbitrary message is semantically correct. */
export function reviewMessage(subject: string, body: string): string[] {
  const issues: string[] = [];
  if (!subject.trim()) issues.push("Add a subject or title.");
  if (!body.trim()) issues.push("Add your message.");
  if (/\[(?:block and room number|(?:your |insert |enter |add |provide )[^\]]+|name|date|room|reason|amount|deadline)\]|\{\{[^}]+\}\}|<insert[^>]*>/i.test(subject + "\n" + body)) issues.push("Replace the remaining placeholder with confirmed information.");
  return issues;
}

export function resolveTicketLocation(description: string, block: string, room: string): string {
  if (!block.trim() || !room.trim()) return description;
  const location = block.trim().toUpperCase() + "-" + room.trim().toUpperCase();
  return description.replace(/\[block and room number\]/gi, location).replace(/(staying in )(?:(?:D[1-5]|LY[1-9])-\d{2,4}[A-Z]?)(?=\.)/i, (_, prefix) => prefix + location);
}

/** Do not silently submit a different room from the one described in the text. */
export function reviewTicketMessage(title: string, description: string, block: string, room: string): string[] {
  const issues = reviewMessage(title, description);
  const location = block.trim().toUpperCase() + "-" + room.trim().toUpperCase();
  if (!/^(?:D[1-5]|LY[1-9])-\d{2,4}[A-Z]?$/.test(location)) issues.push("Enter a valid block and room number.");
  const rooms = (title + "\n" + description).matchAll(/\b(D[1-5]|LY[1-9])\b\s*[-,]?\s*(?:room\s*|rm\.?\s*|#)?(\d{2,4}[A-Za-z]?)\b/gi);
  if ([...rooms].some(m => (m[1] + "-" + m[2]).toUpperCase() !== location)) issues.push("The title or description mentions a different room. Check the location before submitting.");
  return issues;
}
