import { Reply, SmilePlus, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MESSAGE_REACTIONS, type MessageReaction, type ReplyReference } from "@/lib/chat-history/interactions";

const names: Record<MessageReaction, string> = {
  "👍": "Thumbs up", "❤️": "Heart", "😂": "Laugh", "😮": "Surprised", "😢": "Sad",
  "🤔": "Thinking", "👎": "Thumbs down", "🔥": "Fire", "🙏": "Thanks", "🎉": "Celebrate",
};
const actionClass = "press grid h-11 w-11 shrink-0 place-items-center rounded-lg text-label-2 hover:bg-surface-2 hover:text-label focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40";

export function AgentReactionBadge({ emoji }: { emoji: MessageReaction }) {
  return <span role="status" aria-label={`Compass reacted: ${names[emoji]}`} title={`Compass reacted: ${names[emoji]}`}
    className="relative -mt-1 mr-2 inline-flex min-h-7 min-w-8 items-center justify-center rounded-full border border-sep bg-surface px-1.5 text-base leading-none">
    <span aria-hidden="true">{emoji}</span>
  </span>;
}

export function MessageReplyButton({ onReply, disabled }: { onReply: () => void; disabled?: boolean }) {
  return <button type="button" className={actionClass} onClick={() => onReply()} disabled={disabled} aria-label="Reply to message" title="Reply"><Reply size={16} aria-hidden="true" /></button>;
}

export function ReplyQuote({ reference, onJump }: { reference: ReplyReference; onJump?: () => void }) {
  const content = <>
    <span className="block text-xs font-semibold">{reference.role === "agent" ? "Compass" : "You"}</span>
    <span className="line-clamp-2 break-words text-xs leading-relaxed opacity-85">{reference.text}</span>
  </>;
  return onJump
    ? <button type="button" onClick={onJump} aria-label="Jump to quoted message" className="mb-1 block w-full min-w-0 rounded-lg bg-surface-2 px-3 py-2 text-left text-label hover:bg-surface focus-visible:ring-2 focus-visible:ring-accent">{content}</button>
    : <div className="mb-1 min-w-0 rounded-lg bg-surface-2 px-3 py-2 text-label">{content}</div>;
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

export function MessageReactionControl({ reaction, onReact, disabled }: { reaction?: MessageReaction; onReact: (emoji: MessageReaction) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); setExpanded(false); };
  const visible = open && !disabled;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible) return;
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) { setOpen(false); setExpanded(false); } };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [visible]);
  return <div ref={root} className="relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }} onKeyDown={e => {
    if (e.key === "Escape" && visible) { e.preventDefault(); e.stopPropagation(); close(); trigger.current?.focus(); }
  }}>
    <button ref={trigger} type="button" onClick={() => { if (visible) close(); else setOpen(true); }} className={reaction ? "press flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40" : actionClass} disabled={disabled}
      aria-label={reaction ? `Change reaction: ${names[reaction]}` : "React to response"} aria-expanded={visible} aria-controls={visible ? panelId : undefined} title={reaction ? names[reaction] : "React"}>
      {reaction ?? <SmilePlus size={16} aria-hidden="true" />}
    </button>
    {visible && <div id={panelId} role="group" aria-label="Choose reaction" className="absolute bottom-full left-0 z-20 mb-1 flex w-max max-w-[min(16rem,calc(100vw-5rem))] flex-wrap gap-0.5 rounded-2xl border border-sep bg-surface p-1 shadow-lg" data-no-history-swipe>
      {MESSAGE_REACTIONS.slice(0, expanded ? undefined : 6).map(emoji => <button key={emoji} type="button" aria-label={reaction === emoji ? `Remove ${names[emoji]} reaction` : `React: ${names[emoji]}`} aria-pressed={reaction === emoji} title={names[emoji]} onClick={() => { onReact(emoji); close(); trigger.current?.focus(); }} className={`press grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent ${reaction === emoji ? "bg-accent-soft ring-1 ring-accent" : ""}`}>{emoji}</button>)}
      {!expanded && <button type="button" onClick={() => setExpanded(true)} className="press grid h-10 w-10 place-items-center rounded-xl text-label-2 hover:bg-surface-2" aria-label="More reactions" title="More reactions">+</button>}
    </div>}
  </div>;
}

/** Keep gestures on ordinary message text, never on interactive cards or the screen edge. */
export function MessageGestureSurface({ children, onReply, disabled, reaction, onReact, onCopy }: {
  children: ReactNode; onReply: () => void; disabled?: boolean;
  reaction?: MessageReaction; onReact?: (emoji: MessageReaction) => void; onCopy?: () => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; drag: boolean; long: boolean; cancelled: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressMenu = useRef(0);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const clearTimer = () => { if (timer.current !== null) { clearTimeout(timer.current); timer.current = null; } };
  const reset = () => {
    clearTimer();
    gesture.current = null;
    surface.current?.style.removeProperty("transform");
    surface.current?.style.removeProperty("transition");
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
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [menu]);

  return <>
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
          // Touch input already has implicit pointer capture. Moving capture from a
          // descendant to this wrapper emits lostpointercapture and can cancel the swipe.
        }
        if (active.drag && surface.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          surface.current.style.transform = `translateX(${Math.max(0, Math.min(64, dx * .75))}px)`;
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
    >{children}</div>
    {menu && !disabled && <div ref={menuRef} popover="manual" role="group" aria-label="Message actions" data-no-history-swipe
      className="fixed z-[100] w-max max-w-[calc(100vw-24px)] rounded-2xl border border-sep bg-surface p-1.5 shadow-xl text-label"
      style={{ inset: "auto", margin: 0, left: menu.x, top: menu.y }}>
      {onReact && <div className="grid grid-cols-5 gap-0.5" role="group" aria-label="Quick reactions">
        {MESSAGE_REACTIONS.map(emoji => <button key={emoji} type="button" aria-label={reaction === emoji ? `Remove ${names[emoji]} reaction` : `React: ${names[emoji]}`} aria-pressed={reaction === emoji} onClick={() => { onReact(emoji); setMenu(null); }} className={`press grid h-10 w-10 place-items-center rounded-xl text-xl hover:bg-surface-2 ${reaction === emoji ? "bg-accent-soft" : ""}`}>{emoji}</button>)}
      </div>}
      <button type="button" onClick={() => { setMenu(null); onReply(); }} className="press flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2"><Reply size={16} aria-hidden="true" /> Reply</button>
      {onCopy && <button type="button" onClick={() => { setMenu(null); onCopy(); }} className="press flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm hover:bg-surface-2">Copy text</button>}
    </div>}
  </>;
}
