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
    let frame = 0;
    let previousTop = -1;
    const updateHeight = () => {
      const rootTop = root.getBoundingClientRect().top + parseFloat(getComputedStyle(root).paddingTop);
      const top = Math.max(16, Math.round(rootTop));
      if (top !== previousTop) {
        root.style.setProperty("--today-visible-top", top + "px");
        previousTop = top;
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateHeight);
    };
    updateHeight();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    const observer = new ResizeObserver(() => {
      schedule();
      const style = getComputedStyle(root);
      const available = root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setRange({ width: chat.offsetWidth, max: Math.max(304, available - 504) });
    });
    observer.observe(root);
    observer.observe(chat);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      root.style.removeProperty("--today-visible-top");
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
