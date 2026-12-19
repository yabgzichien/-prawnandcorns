"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, Landmark, Mail, ExternalLink, Info, Plug, RefreshCw, Unplug, BookOpen } from "lucide-react";
import { AgentOrb } from "@/components/agent/AgentStatusIndicator";
import { useCampus } from "@/lib/sync/CampusProvider";
import { SYSTEM_IDS, SYSTEM_LABEL, type SystemId } from "@/lib/world/types";
import { Item, PageHeader, Pill, Stagger } from "@/components/ui/kit";
import { ConsentSheet } from "./ConsentSheet";

export const SYSTEM_ICON: Record<SystemId, typeof BookOpen> = { moodle: BookOpen, ac: CalendarDays, finance: Landmark, mail: Mail };
const SCOPE_SUMMARY: Record<SystemId, string> = {
  moodle: "Courses, assignments and announcements",
  ac: "Timetable and academic notices",
  finance: "Fees and instalment dates",
  mail: "University inbox messages",
};
const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");

export function ConnectionsView() {
  const { connections, connected, syncing, syncNow, disconnect, failed, snapshot, lastSyncAt, hydrated } = useCampus();
  const [asking, setAsking] = useState<SystemId | null>(null);

  return (
    <div>
      <PageHeader
        eyebrow="Campus services"
        title="Connections"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/demo" className="press btn btn-sm btn-tint"><ExternalLink size={14} /> View simulated services</Link>
            <button onClick={() => void syncNow()} disabled={!connected.length || syncing} className="press btn btn-primary disabled:opacity-40">
              {syncing ? <AgentOrb state="connecting" inverted /> : <RefreshCw size={17} />} {syncing ? "Refreshing" : "Refresh"}
            </button>
          </div>
        }
      />

      <div className="mb-3 flex items-center gap-2">
        <p className="t-sub flex-1"><strong className="text-label">Simulated data.</strong> Official university accounts cannot be linked yet.</p>
        <details className="relative z-10">
          <summary className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-full text-[var(--label-2)] hover:bg-[var(--surface-3)] focus-visible:outline-2 focus-visible:outline-offset-2" aria-label="About connections">
            <Info size={19} />
          </summary>
          <div className="absolute right-0 top-11 w-[min(19rem,calc(100vw-5rem))] rounded-xl border border-[var(--label-2)] bg-[var(--surface)] p-4 shadow-lg">
            <p className="t-sub">Compass checks for updates every 3 minutes while open and online. Access is read-only. Disconnecting removes synced records from this browser and restores the built-in examples.</p>
            {lastSyncAt && <p className="t-caption mt-3">Last sync finished at {timeOf(lastSyncAt)}.</p>}
          </div>
        </details>
      </div>

      <Stagger className="space-y-3">
        {SYSTEM_IDS.map((system) => {
          const Icon = SYSTEM_ICON[system];
          const on = Boolean(connections[system]);
          const problem = failed.find((f) => f.system === system);
          const last = snapshot?.fetchedAt[system];
          return (
            <Item key={system}>
              <section className="card grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-4 sm:flex sm:gap-4 sm:p-5" aria-label={SYSTEM_LABEL[system]}>
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl" style={{ background: problem ? "var(--orange-soft)" : on ? "var(--green-soft)" : "var(--surface-3)", color: problem ? "var(--orange)" : on ? "var(--green)" : "var(--label-2)" }}>
                  {problem ? <AlertTriangle size={22} /> : on ? <CheckCircle2 size={22} /> : <Icon size={22} />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="t-headline flex flex-wrap items-center gap-2">
                    {SYSTEM_LABEL[system]}
                    {on ? (problem ? <Pill tone="orange">Unavailable</Pill> : <Pill tone="green">Sync active</Pill>) : <Pill tone="blue">Not connected</Pill>}
                  </p>
                  {(!hydrated || problem || on) && <p className="t-sub mt-0.5 break-words">
                    {!hydrated ? "Checking connection" : problem
                      ? `${problem.error.message} ${last ? `Showing records from ${timeOf(last)}.` : "Showing built-in examples."} Retrying automatically.`
                      : last ? `Last read at ${timeOf(last)}.` : syncing ? "Reading now." : "Waiting for the first update."}
                  </p>}
                  <p className="t-caption mt-1">{SCOPE_SUMMARY[system]}</p>
                </div>
                {on ? (
                  <div className="col-span-2 flex flex-wrap justify-end gap-2">
                    {problem && <button onClick={() => void syncNow()} disabled={syncing} className="press btn btn-sm btn-tint"><RefreshCw size={14} /> Try again</button>}
                    <button onClick={() => disconnect(system)} className="press btn btn-sm btn-plain"><Unplug size={14} /> Disconnect</button>
                  </div>
                ) : (
                  <button onClick={() => setAsking(system)} disabled={!hydrated} className="press btn btn-primary col-span-2 min-h-11 disabled:opacity-40"><Plug size={16} /> Connect</button>
                )}
              </section>
            </Item>
          );
        })}
      </Stagger>

      <ConsentSheet system={asking} onClose={() => setAsking(null)} />
    </div>
  );
}
