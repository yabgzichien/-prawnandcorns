"use client";

import { useLayoutEffect, useRef } from "react";
import { useMediaQuery } from "@/lib/hooks";
import { Check, Info, ShieldCheck } from "lucide-react";
import { ACCESS_NOTICE, SERVICE_USE } from "@/lib/campus-access";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { SYSTEM_LABEL, type SystemId } from "@/lib/world/types";
import { Sheet } from "@/components/ui/Sheet";

const READ_SCOPES: Record<SystemId, string[]> = {
  moodle: ["Enrolled courses", "Assignments, due dates and submissions", "Course announcements"],
  ac: ["This week's timetable", "Academic notices"],
  finance: ["Fee balance", "Instalments and due dates"],
  mail: ["Message sender, subject, date and text"],
};

/**
 * A mock sign-in and consent screen. It looks like a permission prompt, not like any real XMUM page,
 * and it never asks for a password. Pressing Allow stores a fake token on this device.
 */
export function ConsentSheet({ system, onClose, onDecline, inlineStatus = false }: { inlineStatus?: boolean; system: SystemId | null; onClose: () => void; onDecline?: () => void }) {
  const { connect } = useCampus();
  const { showToast } = useApp();
  const label = system ? SYSTEM_LABEL[system] : "";

  const allow = () => {
    if (!system) return;
    const ok = connect(system);
    if (!ok || !inlineStatus) showToast(ok ? `Updating ${label}` : "Could not save the connection. Check that site storage is enabled.");
    onClose();
  };

  const desktop = useMediaQuery("(min-width: 1024px)");
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el || !system || !desktop) return;
    el.showModal();
    return () => el.close();
  }, [system, desktop]);

  const title = `Connect ${label}`;
  const content = <>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-6 pt-3 pb-4 lg:pt-6">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent lg:h-11 lg:w-11"><ShieldCheck size={20} strokeWidth={1.75} aria-hidden /></span>
        <h2 className="t-title mt-3 !text-[1.6rem]">{title}?</h2>

        <p className="t-sub mt-2">{system && SERVICE_USE[system]}</p>
        <h3 className="t-eyebrow mt-4">Read-only access</h3>
        <ul className="mt-2 space-y-1.5 text-[0.95rem]">
          {(system ? READ_SCOPES[system] : []).map((scope) => (
            <li key={scope} className="flex gap-3"><Check size={16} className="mt-1 shrink-0 text-green" strokeWidth={1.75} aria-hidden /><span>{scope}</span></li>
          ))}
        </ul>
        <p id="connection-source" className="mt-4 text-sm leading-5 text-label-2">{ACCESS_NOTICE}</p>
        <details className="mt-3 text-[0.9rem]">
          <summary className="flex cursor-pointer items-center gap-2 text-accent focus-visible:outline-2 focus-visible:outline-offset-2"><Info size={16} strokeWidth={1.75} aria-hidden /> How your data is handled</summary>
          <p className="t-sub mt-2">No password is needed. Records are saved in this browser. You can disconnect at any time.</p>
        </details>
      </div>
      <div className="flex shrink-0 flex-col gap-2 px-6 pb-6 pt-2 lg:flex-row-reverse lg:items-center lg:gap-4 lg:border-t lg:border-sep lg:pt-4">
        <button type="button" onClick={allow} className="press btn btn-primary min-h-11 w-full lg:w-auto">Continue</button>
        <button type="button" onClick={() => { onDecline?.(); onClose(); }} className="press btn btn-plain min-h-11 w-full lg:w-auto">Not now</button>
      </div>
    </>;

  if (!desktop) return <Sheet open={!!system} onClose={onClose} label={title}>{content}</Sheet>;
  if (!system) return null;
  return (
    <dialog ref={dialog} aria-label={title} aria-describedby="connection-source" className="connection-consent-sheet"
      onKeyDown={event => { if (event.key === "Tab" || event.key === "Escape") event.stopPropagation(); }}
      onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX >= box.right || event.clientY < box.top || event.clientY >= box.bottom) onClose();
      }}>
      {content}
    </dialog>
  );
}
