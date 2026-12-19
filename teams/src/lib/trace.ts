/**
 * A short, honest account of how the agent reached an answer. Every line is written by the code that did the
 * work, from values it really computed, so no step can claim a check that did not run.
 */
export type TraceKind = "read" | "constraint" | "option" | "decision" | "check";
export type TraceStep = { kind: TraceKind; text: string; source?: string };

export const TRACE_LABEL: Record<TraceKind, string> = { read: "Read", constraint: "Applied", option: "Considered", decision: "Decided", check: "Checked" };

const step = (kind: TraceKind) => (text: string, source?: string): TraceStep => (source ? { kind, text, source } : { kind, text });
export const traceRead = step("read");
export const traceConstraint = step("constraint");
export const traceOption = step("option");
export const traceDecision = step("decision");
export const traceCheck = step("check");

/** Keeps a trace short enough to read: the first lines that matter, and a count of what was left out. */
export function limitTrace(steps: readonly TraceStep[], max = 14): TraceStep[] {
  if (steps.length <= max) return [...steps];
  const kept = steps.slice(0, max - 1);
  return [...kept, { kind: "decision", text: `${steps.length - kept.length} more steps of the same kind were left out.` }];
}
