let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx || sharedCtx.state === "closed") {
      sharedCtx = new Ctor();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function scheduleTone(ctx: AudioContext, freq: number, startOffset: number, duration: number, peak = 0.055) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffset;
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Synthesize gentle Web Audio cues for starting and ending a voice call. */
export function playCallTone(kind: "start" | "end"): void {
  let ctx = getAudioContext();
  if (!ctx || typeof ctx.createOscillator !== "function" || typeof ctx.createGain !== "function") return;
  const play = (activeCtx: AudioContext) => {
    try {
      if (kind === "start") {
        scheduleTone(activeCtx, 440, 0, 0.12);
        scheduleTone(activeCtx, 554.37, 0.13, 0.16);
      } else {
        scheduleTone(activeCtx, 480, 0, 0.11);
        scheduleTone(activeCtx, 320, 0.11, 0.16);
      }
    } catch {
      // Ignore audio context restrictions in muted/headless environments.
    }
  };
  try {
    // On iOS Safari / PWA, getUserMedia in LiveClient can put an existing AudioContext into
    // "interrupted" or "suspended" state; resume before scheduling so t0 uses live currentTime.
    if (ctx.state !== "running" && typeof ctx.resume === "function") {
      void ctx.resume().then(() => play(ctx!)).catch(() => {
        try {
          void ctx?.close().catch(() => {});
          sharedCtx = null;
          ctx = getAudioContext();
          if (ctx) void ctx.resume().then(() => play(ctx!)).catch(() => {});
        } catch {}
      });
      return;
    }
    play(ctx);
  } catch {
    // Ignore audio context restrictions in muted/headless environments.
  }
}
