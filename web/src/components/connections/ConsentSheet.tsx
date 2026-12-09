"use client";

import { Check, Info, ShieldCheck } from "lucide-react";
import { STUDENT } from "@/lib/data/academics";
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
export function ConsentSheet({ system, onClose }: { system: SystemId | null; onClose: () => void }) {
  const { connect } = useCampus();
  const { showToast } = useApp();
  const label = system ? SYSTEM_LABEL[system] : "";

  const allow = () => {
    if (!system) return;
    const ok = connect(system);
    showToast(ok ? `${label} connected (demo data, read only)` : "Could not save the connection. Check that site storage is enabled.");
    onClose();
  };

  return (
    <Sheet open={system !== null} onClose={onClose} label={`Connect ${label}`} modalOnDesktop surfaceClassName="connection-consent-sheet">
      <div className="px-6 pb-8 pt-3 lg:pt-6">
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent"><ShieldCheck size={26} /></span>
        <h2 className="t-title mt-4 !text-[1.6rem]">Connect {label}</h2>
        <p className="t-sub mt-2">{STUDENT.name}, demo student. Read only.</p>

        <h3 className="t-eyebrow mt-6">Compass would like to read</h3>
        <ul className="mt-2 space-y-2.5 text-[0.95rem]">
          {(system ? READ_SCOPES[system] : []).map((scope) => (
            <li key={scope} className="flex gap-3"><Check size={18} className="mt-0.5 shrink-0 text-green" strokeWidth={3} /><span>{scope}</span></li>
          ))}
        </ul>
        <details className="mt-5 text-[0.9rem]">
          <summary className="flex cursor-pointer items-center gap-2 text-accent focus-visible:outline-2 focus-visible:outline-offset-2"><Info size={18} /> About this demo</summary>
          <p className="t-sub mt-2">No password is needed. This uses invented data, not a real XMUM system. Data stays in this browser; you can disconnect at any time.</p>
        </details>
        <div className="mt-6 flex flex-col gap-2">
          <button onClick={allow} className="press btn btn-primary w-full">Allow</button>
          <button onClick={onClose} className="press btn btn-plain w-full">Not now</button>
        </div>
      </div>
    </Sheet>
  );
}
