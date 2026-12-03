"use client";

import { animate, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const boundedVelocity = (v: number) => Math.max(-5, Math.min(5, v));
const INTENT_SLOP = 6;
// Critically damped enough to settle without an obvious bounce.
const SETTLE_SPRING = { type: "spring", stiffness: 360, damping: 38, mass: 1, restSpeed: .015, restDelta: .001 } as const;
const excluded = 'button, a, input, textarea, select, summary, [role="button"], [contenteditable], dialog, [data-no-history-swipe]';

function canSwipe(target: EventTarget | null, root: HTMLElement) {
  if (!(target instanceof Element) || target.closest(excluded) || window.getSelection()?.isCollapsed === false) return false;
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return false;
  }
  return true;
}

/** One progress value drives the drawer and scrim without React renders during a drag. */
export function useMobileHistorySwipe(root: RefObject<HTMLDivElement | null>, enabled: boolean, open: boolean, setOpen: (open: boolean) => void, inline: boolean) {
  const progress = useMotionValue(0);
  const reduce = useReducedMotion();
  const settleTarget = useRef<number | null>(null);
  const drawerX = useTransform(progress, p => `${(clamp(p) - 1) * 100}%`);
  const scrimOpacity = useTransform(progress, [0, 1], [0, .12]);
  const visibility = useTransform(progress, p => p > 0 ? "visible" : "hidden");

  useLayoutEffect(() => {
    const target = enabled && open ? 1 : 0;
    if (!enabled || reduce) {
      progress.stop();
      settleTarget.current = null;
      progress.set(target);
      return;
    }
    // A gesture already started its own spring. React committing the final
    // open state must not interrupt that spring or discard its velocity.
    if (settleTarget.current === target) return;
    const velocity = boundedVelocity(progress.getVelocity());
    progress.stop();
    settleTarget.current = target;
    animate(progress, target, { ...SETTLE_SPRING, velocity });
  }, [enabled, open, progress, reduce]);

  useEffect(() => () => {
    progress.stop();
    settleTarget.current = null;
  }, [progress]);

  useEffect(() => {
    const el = root.current;
    if (!enabled || !el) return;
    let gesture: { id: number; x: number; y: number; time: number; base: number; width: number; lastX: number; lastTime: number; velocity: number; dragging: boolean } | null = null;
    const settle = (next: boolean, velocity = 0) => {
      const carried = boundedVelocity(velocity);
      const target = next ? 1 : 0;
      settleTarget.current = target;
      if (reduce) progress.set(target);
      else animate(progress, target, { ...SETTLE_SPRING, velocity: carried });
      if (next !== open) setOpen(next);
    };
    const cancel = () => {
      if (gesture?.dragging) settle(open);
      gesture = null;
    };
    const start = (event: TouchEvent) => {
      if (event.touches.length !== 1) { cancel(); return; }
      const t = event.touches[0];
      // Leave the system's edge-back gesture and horizontal content alone.
      if ((!open && t.clientX < 24) || !canSwipe(event.target, el)) return;
      const width = el.querySelector<HTMLElement>("[data-history-drawer]")?.offsetWidth ?? 0;
      if (!width) return;
      const now = performance.now();
      gesture = { id: t.identifier, x: t.clientX, y: t.clientY, time: now, base: progress.get(), width, lastX: t.clientX, lastTime: now, velocity: 0, dragging: false };
    };
    const move = (event: TouchEvent) => {
      if (!gesture) return;
      if (event.touches.length !== 1) { cancel(); return; }
      const t = event.touches[0];
      if (!t || t.identifier !== gesture.id) { cancel(); return; }
      let dx = t.clientX - gesture.x;
      const dy = t.clientY - gesture.y;
      const now = performance.now();
      if (!gesture.dragging) {
        if (Math.abs(dy) > INTENT_SLOP && Math.abs(dy) >= Math.abs(dx)) { gesture = null; return; }
        if (Math.abs(dx) < INTENT_SLOP || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        const current = clamp(progress.get());
        const wrongDirection = (current <= .002 && dx < 0) || (current >= .998 && dx > 0);
        if (wrongDirection || now - gesture.time > 450 || window.getSelection()?.isCollapsed === false || !event.cancelable) { gesture = null; return; }
        progress.stop();
        settleTarget.current = null;
        gesture.base = current;
        // Consume only the intent slop, not the entire first movement.
        gesture.x += Math.sign(dx) * INTENT_SLOP;
        dx = t.clientX - gesture.x;
        gesture.dragging = true;
      }
      if (event.cancelable) event.preventDefault();
      const dt = now - gesture.lastTime;
      if (dt > 0) {
        const instant = (t.clientX - gesture.lastX) / dt;
        gesture.velocity = dt > 100 || Math.sign(instant) !== Math.sign(gesture.velocity)
          ? instant
          : .7 * instant + .3 * gesture.velocity;
      }
      gesture.lastX = t.clientX;
      gesture.lastTime = now;
      progress.set(clamp(gesture.base + dx / gesture.width));
    };
    const end = () => {
      if (!gesture) return;
      if (gesture.dragging) {
        const velocity = performance.now() - gesture.lastTime < 100 ? gesture.velocity : 0;
        const normalized = boundedVelocity(velocity * 1000 / gesture.width);
        const projection = clamp(progress.get()) + Math.max(-.3, Math.min(.3, normalized * .18));
        settle(projection >= .5, normalized);
      }
      gesture = null;
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", cancel);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", cancel);
    };
  }, [root, enabled, open, progress, reduce, setOpen, inline]);

  return { drawerX, scrimOpacity, visibility };
}
