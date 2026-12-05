"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function TodayDivider({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const handle = useRef<HTMLDivElement>(null);
  const offset = useRef(0);
  const label = collapsed ? "Expand Compass chat" : "Collapse Compass chat";
  const [range, setRange] = useState({ width: 304, max: 304 });
  useEffect(() => {
    const root = handle.current?.parentElement;
    const chat = root?.querySelector<HTMLElement>("#today-chat");
    if (!root || !chat) return;
    const observer = new ResizeObserver(() => {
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
      root.style.removeProperty("--chat-width");
    };
  }, []);
  function resize(width?: number) {
    const style = handle.current!.parentElement!.style;
    if (width === undefined) style.removeProperty("--chat-width");
    else style.setProperty("--chat-width", Math.min(range.max, Math.max(304, width)) + "px");
  }
  const hint = "Drag or use the arrow keys to resize. Double-click or press Enter to reset.";
  return <><div ref={handle} role="separator" aria-label="Ask Compass width" aria-controls="today-chat"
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
  ><span id="today-resize-help" className="sr-only">{hint}</span></div>
    <button type="button" className="today-chat-toggle" aria-expanded={!collapsed} aria-controls="today-chat"
      aria-label={label} title={label} onClick={onToggle}>
      {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
    </button></>;
}
