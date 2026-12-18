import { AlarmClockPlus, ChevronLeft, Copy, Ellipsis, Reply, Share2, SmilePlus, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MESSAGE_REACTIONS, type MessageReaction, type ReplyReference } from "@/lib/chat-history/interactions";
import type { RemindOption } from "@/lib/message-actions";

const names: Record<MessageReaction, string> = {
  "👍": "Thumbs up", "❤️": "Heart", "😂": "Laugh", "😮": "Surprised", "😢": "Sad",
  "🤔": "Thinking", "👎": "Thumbs down", "🔥": "Fire", "🙏": "Thanks", "🎉": "Celebrate",
};
const actionClass = "press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2 hover:text-label focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40";

export function AgentReactionBadge({ emoji }: { emoji: MessageReaction }) {
  return <span role="status" aria-label={`Compass reacted: ${names[emoji]}`} title={`Compass reacted: ${names[emoji]}`}
    className="compass-reaction-chip relative -mt-1 mr-2 inline-flex min-h-7 min-w-8 items-center justify-center rounded-full border border-sep bg-surface px-1.5 text-base leading-none">
    <span key={emoji} className="compass-reaction-pop" aria-hidden="true">{emoji}</span>
  </span>;
}

export function MessageReplyButton({ onReply, disabled }: { onReply: () => void; disabled?: boolean }) {
  return <button type="button" className={actionClass} onClick={() => onReply()} disabled={disabled} aria-label="Reply to message" title="Reply"><Reply size={16} aria-hidden="true" /></button>;
}

export function ReplyQuote({ reference, onJump, tone = "neutral" }: { reference: ReplyReference; onJump?: () => void; tone?: "neutral" | "outgoing" }) {
  const content = <>
    <span className="block text-xs font-semibold leading-4">{reference.role === "agent" ? "Compass" : "You"}</span>
    <span className="line-clamp-2 break-words text-xs leading-[1.35]">{reference.text}</span>
  </>;
  const className = "compass-reply-quote mb-1.5 block w-full min-w-0 rounded-sm border-s-2 py-0.5 ps-2.5 text-left whitespace-normal";
  return onJump
    ? <button type="button" onClick={onJump} aria-label="Jump to quoted message" data-quote-tone={tone} className={className + " compass-reply-link"}>{content}</button>
    : <div data-quote-tone={tone} className={className}>{content}</div>;
}

export function ReplyPreview({ reference, onCancel }: { reference: ReplyReference; onCancel: () => void }) {
  return <div className="flex min-w-0 items-center gap-2 rounded-2xl bg-surface-2 py-1 pl-2 pr-1">
    <Reply size={16} className="ml-1 shrink-0 text-label-2" aria-hidden="true" />
    <div className="min-w-0 flex-1 py-1">
      <div className="text-xs font-semibold text-label">Replying to {reference.role === "agent" ? "Compass" : "your message"}</div>
      <div className="truncate text-xs text-label-2">{reference.text}</div>
    </div>
    <button type="button" onClick={onCancel} aria-label="Cancel reply" title="Cancel reply" className={actionClass}><X size={15} aria-hidden="true" /></button>
  </div>;
}

export function MessageReactionControl({ reaction, onReact, disabled, attached }: { reaction?: MessageReaction; onReact: (emoji: MessageReaction) => void; disabled?: boolean; attached?: boolean }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setExpanded(false); };
  const visible = open && !disabled;
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = picker.current;
    const button = trigger.current;
    if (!visible || !panel || !button) return;
    panel.showPopover();
    const anchor = button.getBoundingClientRect();
    const rect = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - rect.width - 8))}px`;
    const above = anchor.top - rect.height - 6;
    panel.style.top = `${Math.max(8, Math.min(above >= 8 ? above : anchor.bottom + 6, window.innerHeight - rect.height - 8))}px`;
    return () => { if (panel.matches(":popover-open")) panel.hidePopover(); };
  }, [visible, expanded]);
  useEffect(() => {
    if (!visible) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); setExpanded(false); } };
    const reposition = (event: Event) => {
      if (event.target instanceof Node && picker.current?.contains(event.target)) return;
      setOpen(false); setExpanded(false);
    };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("wheel", reposition, { passive: true, capture: true });
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("wheel", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [visible]);
  return <div ref={root} className={reaction && attached ? "compass-reaction-attached relative" : "relative"} onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }} onKeyDown={e => {
    if (e.key === "Escape" && visible) { e.preventDefault(); e.stopPropagation(); close(); trigger.current?.focus(); }
  }}>
    <button ref={trigger} type="button" onClick={() => { if (visible) close(); else setOpen(true); }} data-has-reaction={reaction ? "true" : "false"} className={reaction && !attached ? "press flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40" : actionClass} disabled={disabled}
      aria-label={reaction ? `Change reaction: ${names[reaction]}` : "React to response"} aria-expanded={visible} aria-controls={visible ? panelId : undefined} title={reaction ? names[reaction] : "React"}>
      {reaction ? <span key={reaction} className={`compass-reaction-chip compass-reaction-pop inline-flex items-center justify-center rounded-full border border-sep px-1.5 leading-none ${attached ? "h-6 min-w-7 bg-surface text-sm" : "min-h-7 min-w-8 bg-surface-2"}`}>{reaction}</span> : <SmilePlus size={16} aria-hidden="true" />}
    </button>
    {visible && <div ref={picker} id={panelId} popover="manual" role="group" aria-label="Choose reaction" style={{ inset: "auto", margin: 0 }} className="compass-message-popover fixed z-[100] flex w-max max-w-[min(19rem,calc(100vw-16px))] flex-wrap gap-0.5 rounded-2xl border border-sep bg-surface p-1.5 shadow-xl text-label" data-no-history-swipe>
      {MESSAGE_REACTIONS.slice(0, expanded ? undefined : 6).map(emoji => <button key={emoji} type="button" aria-label={reaction === emoji ? `Remove ${names[emoji]} reaction` : `React: ${names[emoji]}`} aria-pressed={reaction === emoji} title={names[emoji]} onClick={() => { onReact(emoji); close(); trigger.current?.focus(); }} className={`press grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent ${reaction === emoji ? "bg-accent-soft ring-1 ring-accent" : ""}`}>{emoji}</button>)}
      {!expanded && <button type="button" onClick={() => setExpanded(true)} className="press grid h-10 w-10 place-items-center rounded-xl text-label-2 hover:bg-surface-2" aria-label="More reactions" title="More reactions">+</button>}
    </div>}
  </div>;
}

const menuItemClass = "press flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40";

/**
 * The three-dot button that sits beside a chat bubble. On a pointer device it shows when the
 * pointer is near the bubble (the same hover rule as Reply and React); on touch it is always there.
 * Every action is the student's own tap: Remind me saves a reminder only after a time is picked,
 * and that save has its own Undo.
 */
export function MessageMoreMenu({ from, reaction, onReact, onReply, onCopy, onShare, remindOptions, onRemind, disabled }: {
  from: "agent" | "user";
  reaction?: MessageReaction;
  onReact?: (emoji: MessageReaction) => void;
  onReply?: () => void;
  onCopy?: () => void;
  onShare?: () => void;
  remindOptions?: readonly RemindOption[];
  onRemind?: (option: RemindOption) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"main" | "remind">("main");
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const visible = open && !disabled;
  const lastView = useRef<"main" | "remind" | null>(null);
  const placement = useRef<"above" | "below">("below");
  const previousHeight = useRef(0);
  const resize = useRef<Animation | null>(null);
  const close = (refocus = false) => { setOpen(false); setView("main"); if (refocus) trigger.current?.focus(); };
  useLayoutEffect(() => {
    const box = panel.current;
    if (!visible || !box) return;
    box.showPopover();
    return () => {
      resize.current?.cancel();
      resize.current = null;
      lastView.current = null;
      if (box.matches(":popover-open")) box.hidePopover();
    };
  }, [visible]);
  useLayoutEffect(() => {
    const box = panel.current;
    const button = trigger.current;
    if (!visible || !box || !button) return;
    const oldView = lastView.current;
    const wasAnimating = resize.current?.playState === "running";
    const oldHeight = wasAnimating ? box.getBoundingClientRect().height : previousHeight.current;
    resize.current?.cancel();
    const anchor = button.getBoundingClientRect();
    const above = anchor.top - 6 - 8;
    const below = window.innerHeight - 8 - anchor.bottom - 6;
    if (oldView === null) placement.current = box.offsetHeight <= below || below >= above ? "below" : "above";
    const anchoredAbove = placement.current === "above";
    box.style.maxHeight = `${Math.max(1, anchoredAbove ? above : below)}px`;
    box.style.top = anchoredAbove ? "auto" : `${anchor.bottom + 6}px`;
    box.style.bottom = anchoredAbove ? `${window.innerHeight - anchor.top + 6}px` : "auto";
    const left = from === "user" ? anchor.right - box.offsetWidth : anchor.left;
    box.style.left = `${Math.max(8, Math.min(left, window.innerWidth - box.offsetWidth - 8))}px`;
    if (oldView !== view) {
      box.scrollTop = 0;
      const focusTarget = oldView === "remind" && view === "main" ? "[data-remind-entry]" : "button";
      box.querySelector<HTMLButtonElement>(focusTarget)?.focus({ preventScroll: true });
    }
    const height = box.offsetHeight;
    lastView.current = view;
    previousHeight.current = height;
    if (oldView !== null && oldView !== view && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (Math.abs(oldHeight - height) > 1) {
        resize.current = box.animate([{ height: `${oldHeight}px` }, { height: `${height}px` }], { duration: 150, easing: "ease-out" });
      }
      box.firstElementChild?.animate([{ opacity: 0.78 }, { opacity: 1 }], { duration: 120, easing: "ease-out" });
    }
  }, [visible, view, from]);
  useEffect(() => {
    if (!visible) return;
    const shut = () => { setOpen(false); setView("main"); };
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) shut(); };
    const moved = (event: Event) => { if (!(event.target instanceof Node && panel.current?.contains(event.target))) shut(); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("wheel", moved, { passive: true, capture: true });
    window.addEventListener("resize", moved);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("wheel", moved, true);
      window.removeEventListener("resize", moved);
    };
  }, [visible]);
  const pick = (action?: () => void) => { close(true); action?.(); };
  const remind = remindOptions?.length && onRemind ? onRemind : undefined;
  return <div ref={root} className="relative" onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close(); }} onKeyDown={e => {
    if (e.key === "Escape" && visible) { e.preventDefault(); e.stopPropagation(); if (view === "remind") setView("main"); else close(true); }
  }}>
    <button ref={trigger} type="button" onClick={() => (visible ? close() : setOpen(true))} disabled={disabled} className={actionClass}
      aria-label={from === "agent" ? "More actions for this response" : "More actions for your message"} aria-expanded={visible} aria-controls={visible ? panelId : undefined} aria-haspopup="true" title="More">
      <Ellipsis size={16} aria-hidden="true" />
    </button>
    {visible && <div ref={panel} id={panelId} popover="manual" role="group" aria-label={view === "remind" ? "Remind me about this message" : "More message actions"} data-message-more-menu={view}
      style={{ inset: "auto", margin: 0 }} data-no-history-swipe
      className="compass-message-popover fixed z-[100] w-64 max-w-[calc(100vw-16px)] rounded-2xl border border-sep bg-surface p-1.5 shadow-xl text-label">
      <div key={view}>{view === "main" ? <>
        {onReact && <div className="flex flex-wrap gap-0.5 border-b border-sep pb-1.5 mb-1" role="group" aria-label="Quick reactions">
          {MESSAGE_REACTIONS.slice(0, 6).map(emoji => <button key={emoji} type="button" aria-label={reaction === emoji ? `Remove ${names[emoji]} reaction` : `React: ${names[emoji]}`} aria-pressed={reaction === emoji} title={names[emoji]}
            onClick={() => pick(() => onReact(emoji))} className={`press grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent ${reaction === emoji ? "bg-accent-soft ring-1 ring-accent" : ""}`}>{emoji}</button>)}
        </div>}
        {onReply && <button type="button" className={menuItemClass} onClick={() => pick(onReply)}><Reply size={16} aria-hidden="true" /> Reply</button>}
        {remind && <button type="button" className={menuItemClass} data-remind-entry onClick={() => setView("remind")}><AlarmClockPlus size={16} aria-hidden="true" /> Remind me</button>}
        {onCopy && <button type="button" className={menuItemClass} onClick={() => pick(onCopy)}><Copy size={15} aria-hidden="true" /> Copy text</button>}
        {onShare && <button type="button" className={menuItemClass} onClick={() => pick(onShare)}><Share2 size={15} aria-hidden="true" /> Share</button>}
      </> : <>
        <button type="button" className={menuItemClass + " text-label-2"} onClick={() => setView("main")}><ChevronLeft size={16} aria-hidden="true" /> Remind me about this</button>
        {remindOptions!.map(option => <button key={option.id} type="button" className={menuItemClass} onClick={() => pick(() => remind?.(option))}>{option.label}</button>)}
        <p className="px-3 pb-1 pt-1.5 text-xs text-label-2">Saved to My plans as a reminder. You can undo it.</p>
      </>}</div>
    </div>}
  </div>;
}

/** Keep gestures on ordinary message text, never on interactive cards or the screen edge. */
export function MessageGestureSurface({ children, onReply, disabled, reaction, onReact, onCopy }: {
  children: ReactNode; onReply: () => void; disabled?: boolean;
  reaction?: MessageReaction; onReact?: (emoji: MessageReaction) => void; onCopy?: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const swipeHint = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; drag: boolean; long: boolean; cancelled: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressMenu = useRef(0);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const clearTimer = () => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; } };
  const reset = () => {
    clearTimer();
    gesture.current = null;
    if (surface.current) {
      surface.current.style.transition = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "none" : "transform var(--motion-disclosure) cubic-bezier(.2,.8,.25,1)";
      surface.current.style.removeProperty("transform");
    }
    if (swipeHint.current) swipeHint.current.style.opacity = "0";
  };
  const openMenu = (x: number, y: number) => setMenu({
    x: Math.max(12, Math.min(x, window.innerWidth - Math.min(272, window.innerWidth - 24) - 12)),
    y: Math.max(12, Math.min(y + 8, window.innerHeight - (onReact ? 190 : 112))),
  });
  useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current); }, []);
  useLayoutEffect(() => {
    const panel = menuRef.current;
    if (!menu || disabled || !panel) return;
    panel.showPopover();
    const rect = panel.getBoundingClientRect();
    panel.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8))}px`;
    return () => { if (panel.matches(":popover-open")) panel.hidePopover(); };
  }, [menu, disabled]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setMenu(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); setMenu(null); }
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [menu]);

  return <>
    <div className="relative min-w-0"><span ref={swipeHint} aria-hidden="true" className="pointer-events-none absolute left-0 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-surface-2 text-accent opacity-0"><Reply size={16} /></span>
    <div ref={surface} data-message-gesture data-no-history-swipe className="min-w-0" style={{ touchAction: "pan-y pinch-zoom" }}
      onContextMenu={event => {
        if (disabled || (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,pre,code")) || window.getSelection()?.isCollapsed === false) return;
        event.preventDefault();
        const native = event.nativeEvent as PointerEvent;
        if (native.pointerType !== "touch" || Date.now() > suppressMenu.current) openMenu(event.clientX, event.clientY);
      }}
      onPointerDown={event => {
        if (disabled || event.pointerType !== "touch" || !event.isPrimary || event.clientX < 24 ||
            (event.target instanceof Element && event.target.closest("button,a,input,textarea,select,pre,code")) ||
            window.getSelection()?.isCollapsed === false) return;
        reset();
        const { pointerId: id, clientX: x, clientY: y } = event;
        gesture.current = { id, x, y, drag: false, long: false, cancelled: false };
        timer.current = setTimeout(() => {
          const active = gesture.current;
          if (!active || active.cancelled || active.drag || window.getSelection()?.isCollapsed === false) return;
          active.long = true;
          suppressMenu.current = Date.now() + 700;
          openMenu(x, y);
        }, 480);
      }}
      onPointerMove={event => {
        const active = gesture.current;
        if (!active || active.id !== event.pointerId || active.long || active.cancelled) return;
        const dx = event.clientX - active.x;
        const dy = event.clientY - active.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 9) clearTimer();
        if (!active.drag && (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx) || dx < -9)) {
          active.cancelled = true; return;
        }
        if (!active.drag && dx > 12 && dx > Math.abs(dy) * 1.5) {
          active.drag = true;
          if (surface.current) surface.current.style.transition = "none";
          // Touch input already has implicit pointer capture. Moving capture from a
          // descendant to this wrapper emits lostpointercapture and can cancel the swipe.
        }
        if (active.drag && surface.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          surface.current.style.transform = `translateX(${Math.max(0, Math.min(48, dx * .65))}px)`;
          if (swipeHint.current) swipeHint.current.style.opacity = String(Math.min(1, Math.max(0, (dx - 12) / 36)));
        }
      }}
      onPointerUp={event => {
        const active = gesture.current;
        if (!active || active.id !== event.pointerId) return;
        const reply = active.drag && event.clientX - active.x >= 48;
        reset();
        if (reply) onReply();
      }}
      onPointerCancel={reset}
      onLostPointerCapture={event => { if (event.target === event.currentTarget) reset(); }}
    >{children}</div></div>
    {menu && !disabled && <div ref={menuRef} popover="manual" role="group" aria-label="Message actions" data-no-history-swipe
      className="compass-message-popover fixed z-[100] w-max max-w-[calc(100vw-24px)] rounded-2xl border border-sep bg-surface p-1.5 shadow-xl text-label"
      style={{ inset: "auto", margin: 0, left: menu.x, top: menu.y }}>
      {onReact && <div className="grid grid-cols-5 gap-0.5 pb-1" role="group" aria-label="Quick reactions">
        {MESSAGE_REACTIONS.map(emoji => <button key={emoji} type="button" aria-label={reaction === emoji ? `Remove ${names[emoji]} reaction` : `React: ${names[emoji]}`} aria-pressed={reaction === emoji} onClick={() => { onReact(emoji); setMenu(null); }} className={`press grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-surface-2 ${reaction === emoji ? "bg-accent-soft" : ""}`}>{emoji}</button>)}
      </div>}
      <button type="button" onClick={() => { setMenu(null); onReply(); }} className="press flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2"><Reply size={16} aria-hidden="true" /> Reply</button>
      {onCopy && <button type="button" onClick={() => { setMenu(null); onCopy(); }} className="press flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2"><Copy size={15} aria-hidden="true" /> Copy text</button>}
    </div>}
  </>;
}
