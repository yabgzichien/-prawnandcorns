/** Small per-process circuit breaker for optional reaction requests.
 * This is not a distributed or per-user rate limiter. No identifying data stored.
 */
export function createReactionBudget(options: { limit?: number; windowMs?: number; concurrency?: number; now?: () => number } = {}) {
  const { limit = 8, windowMs = 60_000, concurrency = 2, now = Date.now } = options;
  const starts: number[] = [];
  let active = 0;
  return {
    acquire(): (() => void) | undefined {
      const time = now();
      while (starts.length && starts[0] <= time - windowMs) starts.shift();
      if (active >= concurrency || starts.length >= limit) return;
      starts.push(time);
      active++;
      let released = false;
      return () => { if (!released) { active--; released = true; } };
    },
  };
}

export const reactionBudget = createReactionBudget();
