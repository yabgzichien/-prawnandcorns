/** A per-request budget shared by model attempts. No persistence or I/O. */
export type RunBudgetLimits = Readonly<{
  totalMs: number;
  maxAttempts: number;
  maxModelTurns: number;
  maxToolCalls: number;
}>;

export class RunBudgetExceeded extends Error {
  readonly limit: "attempts" | "model-turns" | "tool-calls";
  constructor(limit: RunBudgetExceeded["limit"]) {
    super(`Agent run exceeded its ${limit} budget.`);
    this.name = "RunBudgetExceeded";
    this.limit = limit;
  }
}

const positiveInteger = (value: number, label: string) => {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`Invalid ${label}.`);
};

export function createRunBudget(limits: RunBudgetLimits, options: { signal?: AbortSignal; now?: () => number } = {}) {
  for (const [key, value] of Object.entries(limits)) positiveInteger(value, key);
  const { totalMs, maxAttempts, maxModelTurns, maxToolCalls } = limits;
  const now = options.now ?? (() => performance.now());
  const deadline = now() + totalMs;
  const timeout = AbortSignal.timeout(totalMs);
  const runSignal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let attempts = 0, modelTurns = 0, toolCalls = 0, generation = 0;
  let current: AbortController | undefined;
  const remainingMs = () => Math.max(0, Math.ceil(deadline - now()));
  const assertRunActive = () => {
    runSignal.throwIfAborted();
    if (remainingMs() === 0) throw new DOMException("Agent run deadline exceeded.", "TimeoutError");
  };
  const snapshot = () => ({ remainingMs: remainingMs(), attempts, modelTurns, toolCalls });

  function startAttempt(requestedMs: number) {
    positiveInteger(requestedMs, "attempt duration");
    assertRunActive();
    if (attempts >= maxAttempts) throw new RunBudgetExceeded("attempts");
    if (modelTurns >= maxModelTurns) throw new RunBudgetExceeded("model-turns");
    const attemptMs = Math.min(requestedMs, remainingMs());
    current?.abort(new DOMException("Agent attempt superseded.", "AbortError"));
    const controller = new AbortController();
    current = controller;
    const attemptGeneration = ++generation;
    attempts++;
    const attemptDeadline = now() + attemptMs;
    const signal = AbortSignal.any([runSignal, controller.signal, AbortSignal.timeout(attemptMs)]);
    const assertActive = () => {
      assertRunActive();
      if (attemptGeneration !== generation) throw new DOMException("Agent attempt superseded.", "AbortError");
      signal.throwIfAborted();
      if (now() >= attemptDeadline) throw new DOMException("Agent attempt deadline exceeded.", "TimeoutError");
    };
    return {
      signal, timeoutMs: attemptMs, assertActive,
      beforeModelTurn() {
        assertActive();
        if (modelTurns >= maxModelTurns) throw new RunBudgetExceeded("model-turns");
        modelTurns++;
      },
      reserveToolBatch(count: number) {
        positiveInteger(count, "tool batch size");
        assertActive();
        if (count > maxToolCalls - toolCalls) throw new RunBudgetExceeded("tool-calls");
        toolCalls += count;
      },
      close() { controller.abort(new DOMException("Agent attempt closed.", "AbortError")); },
    };
  }
  return { signal: runSignal, snapshot, startAttempt };
}
