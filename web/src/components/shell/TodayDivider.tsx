"use client";

import { useEffect, useRef, useState } from "react";

export function TodayDivider() {
  const handle = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const [range, setRange] = useState({ width: 304, max: 304 });
  useEffect(() => {
    const root = handle.current?.parentElement;
    const chat = root?.querySelector<HTMLElement>("#today-chat");
    if (!root || !chat) return;
    let frame: number | null = null;
    let previousHeight = -1;
    const viewport = window.visualViewport;
    const updateHeight = () => {
      frame = null;
      // The page may scroll in an ancestor rather than the document. Intersect
      // that scrollport with the visible viewport, including browser zoom.
      const gap = parseFloat(getComputedStyle(chat).top) || 16;
      const viewportTop = viewport?.offsetTop ?? 0;
      let visibleBottom = viewportTop + (viewport?.height ?? document.documentElement.clientHeight);
      let stickyTop = gap;
      for (let parent = root.parentElement; parent && parent !== document.body && parent !== document.documentElement; parent = parent.parentElement) {
        const overflow = getComputedStyle(parent).overflowY;
        if (!/^(auto|scroll|hidden|overlay)$/.test(overflow)) continue;
        const box = parent.getBoundingClientRect();
        const innerTop = box.top + parent.clientTop;
        stickyTop = Math.max(stickyTop, innerTop + gap);
        visibleBottom = Math.min(visibleBottom, innerTop + parent.clientHeight);
      }
      const rootTop = root.getBoundingClientRect().top + parseFloat(getComputedStyle(root).paddingTop);
      const top = Math.max(stickyTop, viewportTop + gap, rootTop);
      const height = Math.max(0, Math.floor(visibleBottom - top - gap));
      if (height !== previousHeight) {
        root.style.setProperty("--today-available-height", height + "px");
        previousHeight = height;
      }
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(updateHeight);
    };
    const onScroll = (event: Event) => {
      // The chat's own scrolling does not change its viewport geometry.
      if (event.target instanceof Node && chat.contains(event.target)) return;
      schedule();
    };
    updateHeight();
    // Scroll does not bubble; capture sees scrollable ancestors too.
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    viewport?.addEventListener("resize", schedule, { passive: true });
    viewport?.addEventListener("scroll", schedule, { passive: true });
    const observer = new ResizeObserver(() => {
      schedule();
      const style = getComputedStyle(root);
      const available = root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setRange({ width: chat.offsetWidth, max: Math.max(304, available - 504) });
    });
    observer.observe(root);
    observer.observe(chat);
    if (root.parentElement) observer.observe(root.parentElement);
    const header = root.parentElement?.querySelector("header");
    if (header) observer.observe(header);
    return () => {
      observer.disconnect();
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", schedule);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      root.style.removeProperty("--today-available-height");
      root.style.removeProperty("--chat-width");
    };
  }, []);
  function resize(width?: number) {
    const style = handle.current!.parentElement!.style;
    if (width === undefined) style.removeProperty("--chat-width");
    else style.setProperty("--chat-width", Math.min(range.max, Math.max(304, width)) + "px");
  }
  const hint = "Drag or use the arrow keys to resize. Double-click or press Enter to reset.";
  return <div ref={handle} role="separator" aria-label="Ask Compass width" aria-controls="today-chat"
    aria-orientation="vertical" aria-valuemin={304} aria-valuemax={range.max} aria-valuenow={range.width}
    aria-valuetext={range.width + " pixels"} aria-describedby="today-resize-help" tabIndex={0} className="today-divider"
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0) return;
      offset.current = e.clientX - e.currentTarget.previousElementSibling!.getBoundingClientRect().width;
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(e.clientX - offset.current); }}
    onDoubleClick={() => resize()}
    onKeyDown={e => {
      const width = e.currentTarget.previousElementSibling?.getBoundingClientRect().width ?? range.width;
      switch (e.key) {
        case "ArrowLeft": resize(width - 16); break;
        case "ArrowRight": resize(width + 16); break;
        case "Home": resize(304); break;
        case "End": resize(range.max); break;
        case "Enter": resize(); break;
        default: return;
      }
      e.preventDefault();
    }}
  ><span id="today-resize-help" className="sr-only">{hint}</span></div>;
}
