"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { AlignLeft, ArrowUpRight, Clock, MapPin, Trash2, X } from "lucide-react";
import { dateLabel } from "@/lib/events/checks";
import { timeText, type TimelineItem } from "@/lib/calendar/timeline";
import { Pill, toneClass } from "@/components/ui/kit";

/** What the page behind the item is called, so the button says where it leads. */
const OPENS: Record<TimelineItem["kind"], string> = {
  class: "Open in Timetable",
  deadline: "Open assignment",
  exam: "Open exam details",
  fee: "Open Finance",
  event: "Open event",
  semester: "Open semester dates",
  saved: "Open",
  todo: "Open",
};

/**
 * A quiet detail card for one calendar item. It floats on a glass material over a light scrim
 * (a bottom sheet on a phone, centred on a larger screen), so the student reads the facts first
 * and only goes to the page if they choose to.
 * `onRemove` is passed only for something the student saved and may take away here (a study session).
 */
export function EventPopup({ item, onClose, onRemove }: { item: TimelineItem | null; onClose: () => void; onRemove?: () => void }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  const open = !!item;

  useEffect(() => {
    if (!open) return;
    const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onCloseRef.current(); return; }
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      if (invoker?.isConnected) invoker.focus({ preventScroll: true });
    };
  }, [open]);

  const tone = item ? toneClass[item.state === "overdue" || item.state === "cancelled" ? "red" : item.tone] : null;
  const pillTone = !item?.state ? null : item.state === "cancelled" || item.state === "overdue" ? "red" : item.state === "changed" ? "orange" : "green";
  const cancelled = item?.state === "cancelled";
  const enter = reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14, filter: "blur(10px)" };
  const shown = reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" };

  return (
    <AnimatePresence>
      {item && tone && (
        <div key="popup" className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
          <motion.div aria-hidden className="absolute inset-0" style={{ background: "var(--scrim)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} onClick={onClose} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-label={`${item.label}: ${item.title}`}
            className="glass-thick relative w-full max-w-[400px] overflow-hidden rounded-[28px] p-5 sm:p-6"
            style={{ transformOrigin: "50% 60%" }}
            initial={enter}
            animate={shown}
            exit={enter}
            transition={{ type: "spring", bounce: 0, duration: 0.38 }}
          >
            <span aria-hidden className={`absolute inset-x-0 top-0 h-1.5 ${tone.dot}`} />
            <div className={`flex items-start justify-between gap-3 ${tone.fg}`}>
              <p className="t-eyebrow !text-current">{item.label}</p>
              <button type="button" onClick={onClose} aria-label="Close details" className="press -mr-2 -mt-2 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3 text-label-2"><X size={17} /></button>
            </div>

            <h2 className={`mt-1 text-[1.55rem] font-bold leading-[1.12] tracking-[-0.022em] [overflow-wrap:anywhere] ${cancelled ? "text-label-3 line-through" : ""}`}>{item.title}</h2>
            {pillTone && item.stateLabel && <div className="mt-2"><Pill tone={pillTone}>{item.stateLabel}</Pill></div>}

            <dl className="mt-5 space-y-3">
              {item.description && <div className="flex items-start gap-3">
                <dt className="sr-only">Description</dt>
                <AlignLeft size={18} className="mt-0.5 shrink-0 text-label-2" aria-hidden />
                <dd className="min-w-0 whitespace-pre-wrap text-[0.98rem] leading-snug text-label [overflow-wrap:anywhere]">{item.description}</dd>
              </div>}
              <div className="flex items-start gap-3">
                <dt className="sr-only">When</dt>
                <Clock size={18} className="mt-0.5 shrink-0 text-label-2" aria-hidden />
                <dd className="min-w-0">
                  <p className="text-[0.98rem] font-semibold leading-snug">{timeText(item)}</p>
                  <p className="t-caption">{dateLabel(item.date)}</p>
                </dd>
              </div>
              {item.detail && (
                <div className="flex items-start gap-3">
                  <dt className="sr-only">Details</dt>
                  <MapPin size={18} className="mt-0.5 shrink-0 text-label-2" aria-hidden />
                  <dd className="min-w-0 text-[0.98rem] leading-snug text-label [overflow-wrap:anywhere]">{item.detail}</dd>
                </div>
              )}
            </dl>

            {onRemove && (
              <button type="button" onClick={onRemove} className="press btn btn-plain mt-5 text-red"><Trash2 size={16} aria-hidden /> Remove study session</button>
            )}

            <div className={`${onRemove ? "mt-3" : "mt-6"} flex gap-2`}>
              {item.kind === "class" && item.location && !cancelled
                ? <Link href={`/hub?section=map&focus=${encodeURIComponent(item.location)}`} className="press btn btn-plain flex-1"><MapPin size={16} aria-hidden /> Map</Link>
                : <button type="button" onClick={onClose} className="press btn btn-plain flex-1">Close</button>}
              <Link href={item.href} data-autofocus className="press btn btn-primary flex-[1.4]">{OPENS[item.kind]} <ArrowUpRight size={16} aria-hidden /></Link>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
