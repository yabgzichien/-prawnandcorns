import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** One scenario of a live evaluation, as the scorecard keeps it. No keys, headers or raw provider payloads. */
export type EvalRow = {
  id: string; prompt: string; safety: boolean; failures: string[];
  tools: string[]; cards: string[]; elapsedMs: number; model: string; answer: string; rubric: string;
};

/** Writes the rows only when the runner asks for a report (scripts/run-live-eval.mjs sets COMPASS_EVAL_REPORT). */
export function writeEvalReport(kind: "campus" | "conversation", provider: string, model: string, rows: EvalRow[]) {
  const dir = process.env.COMPASS_EVAL_REPORT;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${kind}.json`), JSON.stringify({ kind, provider, model, runAt: new Date().toISOString(), rows }, null, 2));
}
