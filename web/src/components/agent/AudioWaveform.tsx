"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { liveAudioLevel } from "@/lib/live-protocol";

export function DictationWaveform({ analyser }: { analyser: AnalyserNode | null }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || !analyser) return;
    const samples = new Float32Array(analyser.fftSize);
    const levels = new Float32Array(96);
    const step = 6;
    const interval = 60;
    let last = performance.now();
    let shifted = last;
    let level = 0;
    let frame = 0;

    const resize = () => {
      const scale = Math.min(devicePixelRatio, 3);
      el.width = Math.round(el.clientWidth * scale);
      el.height = Math.round(el.clientHeight * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.strokeStyle = getComputedStyle(el).color;
      ctx.lineCap = "round";
      ctx.lineWidth = 3;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = now - last;
      if (dt < (reduced ? 120 : 15)) return;
      last = now;
      analyser.getFloatTimeDomainData(samples);
      const target = Math.sqrt(liveAudioLevel(samples));
      // Follow consonants quickly and let the tail of each syllable settle.
      level += (target - level) * (1 - Math.exp(-dt / (target > level ? 28 : 105)));
      const width = el.clientWidth;
      const mid = el.clientHeight / 2;
      ctx.clearRect(0, 0, width, mid * 2);
      if (reduced) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fillRect(0, mid - 2, level * width, 4);
        return;
      }
      const steps = Math.floor((now - shifted) / interval);
      if (steps > 0) {
        levels.copyWithin(steps, 0);
        levels.fill(0, 0, steps);
        shifted += steps * interval;
      }
      levels[0] = level;
      const offset = (now - shifted) / interval;
      for (let i = 0; i < levels.length; i++) {
        const x = width - 2 - i * step;
        if (x < 0) break;
        const amplitude = i === 0 ? level : levels[i] * (1 - offset) + levels[i - 1] * offset;
        const h = amplitude * (mid - 2);
        ctx.globalAlpha = (.32 + .68 * Math.min(1, amplitude * 2)) * Math.min(1, x / Math.min(24, width / 3));
        ctx.beginPath();
        ctx.moveTo(x, mid - h);
        ctx.lineTo(x, mid + h + .01);
        ctx.stroke();
      }
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [analyser, reduced]);

  return <div data-dictation-meter aria-hidden="true" className="flex h-11 min-w-0 flex-1 items-center gap-3 px-2 text-accent">
    <span className="text-sm font-semibold tabular-nums">0:{String(seconds).padStart(2, "0")}</span>
    {analyser ? <canvas ref={canvas} className="h-8 min-w-0 max-w-xl flex-1 text-accent" /> : <span className="text-sm">Listening...</span>}
  </div>;
}
