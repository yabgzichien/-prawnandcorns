"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from "motion/react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { project, useMediaQuery } from "@/lib/hooks";

/**
 * Responsive sheet.
 * - Phone: bottom sheet over a scrim. Drag the grabber to dismiss; the release velocity is projected
 *   (Apple's deceleration model) so a flick closes it, a slow drag snaps back. It exits the way it came in.
 * - Desktop: a floating side panel with NO scrim, so the page behind stays usable (parallel, non-blocking task).
 */
export function Sheet({
  open,
  onClose,
  onEscape,
  label,
  children,
  wide = false,
  modalOnDesktop = false,
  expanded = false,
  edgeToEdgeOnMobile = false,
  panelWidthClass,
  surfaceClassName,
  fitContent = false,
  desktopEntrance = "right",
}: {
  open: boolean;
  onClose: () => void;
  /** Return true when a nested surface consumes Escape instead of dismissing this sheet. */
  onEscape?: () => boolean;
  label: string;
  children: ReactNode;
  wide?: boolean;
  modalOnDesktop?: boolean;
  expanded?: boolean;
  edgeToEdgeOnMobile?: boolean;
  panelWidthClass?: string;
  surfaceClassName?: string;
  /** Short forms use a content-sized modal on desktop and a compact sheet on mobile. */
  fitContent?: boolean;
  /** Keep the entrance consistent with the invoking surface. */
  desktopEntrance?: "left" | "right";
}) {
  const desktop = useMediaQuery("(min-width: 1024px)");
  const controls = useDragControls();
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onEscapeRef = useRef(onEscape);
  useLayoutEffect(() => { onCloseRef.current = onClose; onEscapeRef.current = onEscape; }, [onClose, onEscape]);

  // Remember the invoking control, including touch interactions where the
  // browser does not necessarily focus a button before opening the sheet.
  useEffect(() => {
    if (open) return;
    const remember = (event: Event) => {
      const el = event.target;
      // React may auto-focus an input during the opening commit, before this
      // sheet's ref/effects have cleaned up their closed-state listeners.
      if (!(el instanceof HTMLElement) || el.closest('[role="dialog"]') || dialogRef.current?.contains(el)) return;
      const control = el.closest<HTMLElement>('button, a[href], input, [tabindex]');
      if (control) returnFocusRef.current = control;
    };
    document.addEventListener("pointerdown", remember, true);
    document.addEventListener("focusin", remember, true);
    return () => {
      document.removeEventListener("pointerdown", remember, true);
      document.removeEventListener("focusin", remember, true);
    };
  }, [open]);

  // Going between the side panel and full screen swaps between two sets of CSS (inset against left and width), which the
  // browser cannot interpolate, so the panel would jump. Remember the panel's box and animate from it to the new one.
  const boxRef = useRef<{ left: number; top: number; width: number; height: number } | null>(null);
  const expandedBefore = useRef(expanded);
  const resizeAnimation = useRef<Animation | null>(null);
  useEffect(() => {
    const el = dialogRef.current;
    if (!open || !el) return;
    const read = () => { boxRef.current = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }; };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);
  useLayoutEffect(() => {
    if (expandedBefore.current === expanded) return;
    expandedBefore.current = expanded;
    const el = dialogRef.current;
    const from = boxRef.current;
    if (!open || !el || !from || !desktop || reduceMotion) return;
    resizeAnimation.current?.cancel();
    const to = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
    const box = (b: typeof to) => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px` });
    boxRef.current = to;
    resizeAnimation.current = el.animate([box(from), box(to)], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
  }, [expanded, open, desktop, reduceMotion]);

  const showScrim = !desktop || modalOnDesktop || (desktop && expanded);
  const off = desktop ? (fitContent ? { opacity: 0, scale: 0.98 } : { x: desktopEntrance === "left" ? "-108%" : "108%", y: 0 }) : { x: 0, y: "104%" };

  // With a scrim the page is behind a modal, so scrolling must stay inside the sheet and never move the page under it.
  useEffect(() => {
    if (!open || !showScrim) return;
    const html = document.documentElement;
    const { overflow, paddingRight } = html.style;
    const gutter = window.innerWidth - html.clientWidth;
    html.style.overflow = "hidden";
    if (gutter > 0) html.style.paddingRight = `${gutter}px`;
    return () => { html.style.overflow = overflow; html.style.paddingRight = paddingRight; };
  }, [open, showScrim]);

  const restoreFocus = () => {
    // Another dialog opened while this one closed (for example the assistant after the first-run sheet): leave focus there.
    if (document.querySelector('[role="dialog"]')) return;
    const invoker = returnFocusRef.current;
    const accessibleName = invoker?.getAttribute("aria-label");
    // The mobile Ask launcher is conditionally rendered, so its original DOM
    // node may no longer be connected when the exit animation finishes.
    const restored = invoker?.isConnected ? invoker : accessibleName
      ? [...document.querySelectorAll<HTMLElement>("button, a[href]")]
        .find((el) => el.getAttribute("aria-label") === accessibleName && el.getClientRects().length > 0)
      : null;
    restored?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (!open) return;
    const root = dialogRef.current;
    const focusable = () => root ? [...root.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((el) => !el.closest("[inert]") && el.getClientRects().length > 0) : [];
    const frame = requestAnimationFrame(() => {
      if (showScrim && root && !root.contains(document.activeElement)) (focusable()[0] ?? root).focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        let hasOpenPopover = false;
        try {
          hasOpenPopover = Boolean(document.querySelector(":popover-open"));
        } catch {}
        if (e.defaultPrevented || hasOpenPopover || document.querySelector("dialog[open]")) return;
        e.preventDefault();
        // A held Escape must not dismiss multiple nested surfaces.
        if (e.repeat || onEscapeRef.current?.()) return;
        onCloseRef.current();
      } else if (e.key === "Tab" && showScrim && root) {
        const items = focusable();
        if (!items.length) { e.preventDefault(); root.focus(); return; }
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
          e.preventDefault(); first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, showScrim]);

  const onDragEnd = (_: PointerEvent, info: PanInfo) => {
    const projected = info.offset.y + project(info.velocity.y);
    if (projected > 160) onClose();
  };

  return (
    <AnimatePresence onExitComplete={() => { if (!open) restoreFocus(); }}>
      {open && (
        <>
          {showScrim && (
            <motion.div key="scrim" aria-hidden className="fixed inset-0 z-40" style={{ background: "var(--scrim)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} onClick={onClose} />
          )}
          <motion.div
            key="sheet"
            ref={dialogRef}
            role="dialog"
            aria-modal={showScrim}
            aria-label={label}
            tabIndex={-1}
            className={`glass-thick fixed z-50 flex flex-col overflow-hidden transition-[width,left,right] duration-200 motion-reduce:transition-none ${
              desktop
                ? expanded
                  ? "inset-2 rounded-[24px] sm:inset-3"
                  : fitContent
                    ? `inset-0 m-auto h-fit max-h-[calc(100dvh-32px)] max-w-[calc(100vw-32px)] rounded-2xl ${panelWidthClass ?? "w-[460px]"}`
                    : `bottom-3 ${desktopEntrance === "left" ? "left-3" : "right-3"} top-3 rounded-[28px] ${panelWidthClass ?? (wide ? "w-[560px]" : "w-[440px]")}`
                : edgeToEdgeOnMobile
                  ? "inset-0 h-[100dvh] w-[100vw] rounded-none"
                  : `inset-x-0 bottom-0 max-h-[92dvh] ${fitContent ? "" : "min-h-[50dvh]"} rounded-t-[28px]`
            }${surfaceClassName ? ` ${surfaceClassName}` : ""}`}
            initial={reduceMotion ? false : off}
            animate={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            exit={reduceMotion ? { opacity: 0, x: 0, y: 0 } : off}
            transition={reduceMotion ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.5 }}
            drag={desktop || edgeToEdgeOnMobile ? false : "y"}
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.7 }}
            onDragEnd={onDragEnd}
          >
            {!desktop && !edgeToEdgeOnMobile && (
              <div onPointerDown={(e) => controls.start(e)} className="flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2.5" aria-hidden>
                <span className="h-[5px] w-9 rounded-full bg-label-3" />
              </div>
            )}
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
