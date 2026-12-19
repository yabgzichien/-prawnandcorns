import { assessCommitment, type AssessInput } from "../advice/commitment.ts";

/** All options run the same deterministic planner. No saved state changes. */
export function compareCommitment(input: AssessInput, reducedHours: number) {
  const fullHours = Math.max(0, Math.min(40, input.request.hoursPerWeek));
  const compare = (hours: number, include: boolean) => {
    const result = assessCommitment({ ...input, request: { ...input.request, hoursPerWeek: hours, ...(include ? {} : { date: "", start: "", end: "" }) } });
    return { hours, verdict: result.verdict, minimumSlack: Math.min(...result.weeks.map(w => w.slackAfter)), weeks: result.weeks, collisions: result.collisions, pressure: result.pressure };
  };
  return { full: compare(fullHours, true), reduced: compare(Math.min(fullHours, Math.max(0.5, reducedHours)), true), none: compare(0, false) };
}
