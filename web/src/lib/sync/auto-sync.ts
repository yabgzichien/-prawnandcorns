export const AUTO_SYNC_INTERVAL = 3 * 60 * 1000;
const CHECK_INTERVAL = 15 * 1000;

type AutoSyncEnvironment = {
  now: () => number;
  lastSyncAt: () => number;
  canSync: () => boolean;
  every: (callback: () => void, interval: number) => () => void;
  onResume: (callback: () => void) => () => void;
};

/** Browser-only polling. A fresh manual read postpones polling; resuming a stale tab checks immediately. */
export function startAutoSync(sync: () => void, env: AutoSyncEnvironment): () => void {
  let lastAttempt = env.now();
  const check = () => {
    if (!env.canSync()) return;
    const now = env.now();
    const lastRead = env.lastSyncAt();
    const recent = Math.max(lastAttempt, Number.isFinite(lastRead) && lastRead <= now ? lastRead : 0);
    if (now < lastAttempt) lastAttempt = now;
    if (now - recent < AUTO_SYNC_INTERVAL) return;
    lastAttempt = now;
    sync();
  };
  const stopTimer = env.every(check, CHECK_INTERVAL);
  const stopResume = env.onResume(check);
  return () => { stopTimer(); stopResume(); };
}
