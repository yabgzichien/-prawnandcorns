"use client";

import { useState } from "react";
import { ArrowUpRight, Check, Play, Sparkles } from "lucide-react";
import { CONNECTIONS_KEY, sanitizeConnections } from "@/lib/connectors/connections";
import { NOTIF_KEY, parseStore } from "@/lib/notifications";
import { DEMO_FOLLOWUP_KEY, parseDemoFollowup } from "@/lib/sync/assignment-followup";
import { SYNC_KEY, sanitizeSyncState } from "@/lib/sync/store";
import { SCENARIO_CHANGED, triggerEvent } from "@/lib/world/storage";
import type { SystemId } from "@/lib/world/types";
import { useSavedRoom } from "@/components/shell/RoomLink";
import { PButton, PCard } from "./ui";
import { useStored, useTriggered } from "./useScenario";

const scenarios: { id: string; title: string; expected: string; requires: SystemId[]; note?: string }[] = [
  { id: "new-moodle-assignment", title: "New assignment", expected: "Publisher, deadline, workload and a suggested study session.", requires: ["moodle"] },
  { id: "shorten-problem-set-deadline", title: "Deadline conflict", expected: "A repair suggestion if a saved session now ends after the deadline.", requires: ["moodle"], note: "First save a Problem Set 5 study session on Wednesday, 13:00 to 14:00, in Compass." },
  { id: "cancel-lecture-makeup", title: "Class cancelled", expected: "An optional study session in the newly available time.", requires: ["ac", "moodle"] },
  { id: "ambiguous-quiz-email", title: "Unclear quiz email", expected: "A request to confirm the date, without changing the plan.", requires: ["mail"] },
  { id: "club-info-session", title: "Club invitation", expected: "An optional event suggestion.", requires: ["mail"] },
  { id: "noise-emails", title: "Newsletter and unsafe email", expected: "A credential warning; no extra suggestion for the newsletter.", requires: ["mail"] },
];
const labels: Partial<Record<SystemId, string>> = { moodle: "Moodle", ac: "Academic Centre", mail: "University email" };
function json(raw: string): unknown { try { return JSON.parse(raw); } catch { return null; } }

export function ProactiveAgentDemo() {
  const saved = useSavedRoom();
  const isPhoneConsole = saved?.role === "console";
  const triggered = useTriggered();
  const connections = sanitizeConnections(json(useStored(CONNECTIONS_KEY)));
  const sync = sanitizeSyncState(json(useStored(SYNC_KEY)));
  const notifications = parseStore(useStored(NOTIF_KEY));
  const simulated = parseDemoFollowup(useStored(DEMO_FOLLOWUP_KEY));
  const [error, setError] = useState("");
  const ready = (s: SystemId) => !!connections[s] && !!sync.snapshot?.asOf[s] && !sync.failed.some(f => f.system === s);
  const assignment = sync.pending.find(c => c.system === "moodle" && c.type === "added" && c.itemId === "moodle:deadline:a7");
  const observed = !!assignment && Number.isFinite(Date.parse(notifications[`chg:${assignment.id}`]?.at ?? ""));
  const followupDone = !!assignment && (simulated === assignment.id || !!notifications[`followup:assignment:${assignment.id}`]);
  function advance() {
    if (!assignment || !observed || !ready("moodle") || followupDone) return;
    try {
      localStorage.setItem(DEMO_FOLLOWUP_KEY, JSON.stringify(assignment.id));
      window.dispatchEvent(new Event(SCENARIO_CHANGED));
      setError("");
    } catch { setError("Could not save the demo trigger in this browser."); }
  }
  return (
    <section className="mb-5" aria-label="Proactive Agent demo">
      <PCard title={<span className="inline-flex items-center gap-2"><Sparkles size={18} aria-hidden />Proactive Agent walkthrough</span>} subtitle="Fictional inputs, actual Compass decisions" bodyClass="p-4">
        <p className="mb-3 text-sm text-[var(--p-muted)]">
          {isPhoneConsole
            ? `Linked to laptop room ${saved.room}. Connect Moodle, Academic Centre and University email in Compass on the laptop and wait for their first read before triggering events here.`
            : "Open Compass in another tab on the same browser. Connect the required systems and wait for their first read before triggering events. Return to Compass to see each suggestion."}
        </p>
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
          {(["moodle", "ac", "mail"] as const).map(s => <span key={s} className="rounded-full bg-[var(--p-panel)] px-3 py-1.5">{labels[s]}: {ready(s) ? "Ready" : "Connect and sync first"}</span>)}
          {!isPhoneConsole && <a href="/connections" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--p-primary)]">Open Compass <ArrowUpRight size={13}/></a>}
        </div>
        <div className="divide-y divide-[var(--p-line)]">
          {scenarios.map(s => {
            const done = triggered.includes(s.id);
            const missing = s.requires.filter(x => !ready(x));
            return <div key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-[180px] flex-1">
                <h3 className="text-sm font-semibold">{s.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--p-muted)]">{s.expected}</p>
                {s.note && <p className="mt-1 text-xs text-[var(--p-muted)]">{s.note}</p>}
                {missing.length > 0 && !done && (
                  <p className="mt-1 text-xs text-[var(--p-muted)]">
                    {isPhoneConsole
                      ? `Connect ${missing.map(x => labels[x]).join(" and ")} in Compass on the laptop first`
                      : `Requires ${missing.map(x => labels[x]).join(" and ")}`}
                  </p>
                )}
              </div>
              <PButton small disabled={done || missing.length > 0} onClick={() => setError(triggerEvent(s.id) ? "" : "Could not save the demo trigger.")}>{done ? <><Check size={14}/> Triggered</> : <><Play size={13}/> Trigger {s.title.toLowerCase()}</>}</PButton>
            </div>;
          })}
          <div className="flex flex-wrap items-start justify-between gap-3 py-3">
            <div className="min-w-[180px] flex-1">
              <h3 className="text-sm font-semibold">24-hour assignment follow-up</h3>
              <p className="mt-1 text-xs text-[var(--p-muted)]">Trigger the new assignment first and let Compass display it. Leave it unsubmitted and without a study session. Simulate the elapsed time without changing notification history.</p>
            </div>
            <PButton small disabled={!observed || !ready("moodle") || followupDone || !triggered.includes("new-moodle-assignment")} onClick={advance}>{followupDone ? "Follow-up simulated or observed" : "Simulate 24 hours"}</PButton>
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-[var(--p-danger)]">{error}</p>}
        <p className="mt-2 text-xs text-[var(--p-muted)]">For a fresh run, use Compass’s full demo reset before reconnecting. The console Reset only resets scenario events. Dismiss or resolve higher-priority suggestions to reveal the next one.</p>
      </PCard>
    </section>
  );
}
