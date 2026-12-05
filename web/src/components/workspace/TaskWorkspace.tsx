"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check, LifeBuoy } from "lucide-react";
import { useApp } from "@/lib/state";
import { DORM_KINDS, DORM_KIND_LABEL, type DormIssueKind } from "@/lib/aska";
import { updateWorkspaceContext, editRepairTask, repairIssues, applyRepairProposal, discardRepairProposal, markRepairSubmitted, type RepairTask } from "@/lib/workspace-task";
import { PageHeader } from "@/components/ui/kit";
import { CommunicationReview } from "@/components/communication/CommunicationReview";
import { AssignmentsView } from "@/components/pages/AssignmentsView";
import { TimetableView } from "@/components/pages/TimetableView";
import { MapView } from "@/components/map/MapView";
import { LibraryWorkspace } from "./LibraryWorkspace";
import { FinanceView } from "@/components/pages/FinanceView";
import { AssistantDock } from "./AssistantDock";

import { useWorkspaceTask } from "./useWorkspaceTask";
const blocks = [...Array.from({ length: 5 }, (_, i) => "D" + (i + 1)), ...Array.from({ length: 9 }, (_, i) => "LY" + (i + 1))];

export function TaskWorkspace() {
  const id = useSearchParams().get("task");
  const task = useWorkspaceTask(id);
  const onDestinationChange = useCallback((destination: string | null) => { if (id) updateWorkspaceContext(id, { kind: "map", destination }); }, [id]);
  if (!task) return <div className="mx-auto max-w-[760px] space-y-4"><PageHeader title="Task unavailable" /><p className="t-sub">Reopen the task from your conversation or start a new request.</p><Link href="/" className="press btn btn-primary">Back to Compass</Link></div>;
  const config = {
    aska: { label: "AskA", placeholder: "Ask Compass about this ticket..." },
    finance: { label: "Finance", placeholder: "Ask Compass about your fees..." },
    assignments: { label: "Academic", placeholder: "Ask Compass about these assignments..." },
    timetable: { label: "Academic", placeholder: "Ask Compass about your timetable..." },
    library: { label: "Library", placeholder: "Ask Compass about this room..." },
    map: { label: "Campus map", placeholder: "Ask Compass about this destination..." },
  }[task.kind];
  return <div className={`mx-auto w-full space-y-4 pb-32 ${task.kind === "map" ? "max-w-[1440px]" : "max-w-[760px]"}`} data-workspace-task={task.id}>
    <Link href="/" className="press btn btn-plain"><ArrowLeft size={16} /> Back to Compass</Link>
    {task.kind === "aska" ? <RepairWorkspace key={task.id} task={task} /> : task.kind === "assignments" ? <AssignmentsView key={task.id} initialAssignmentIds={task.assignmentIds} initialShowAll={task.showAll} initialFilter={task.filter} onContextChange={(showAll, filter) => updateWorkspaceContext(task.id, { kind: "assignments", showAll, filter })} /> : task.kind === "timetable" ? <TimetableView key={task.id} initialDay={task.day} onDayChange={day => updateWorkspaceContext(task.id, { kind: "timetable", day })} /> : task.kind === "library" ? <LibraryWorkspace key={task.id} task={task} /> : task.kind === "map" ? <><PageHeader title="Campus map" sub={task.destination ? "Destination: " + task.destination : "Choose a campus destination"} /><MapView key={task.id} embedded initialFocus={task.destination} onDestinationChange={onDestinationChange} /></> : <>
      <FinanceView />
      <p className="t-caption">Payment guidance only. Compass cannot collect money or make a real payment in this demo.</p>
    </>}
    <AssistantDock label={config.label + " assistant dock"} inputLabel="Ask about this task" placeholder={config.placeholder} sendLabel="Send task request" />
  </div>;
}

function RepairWorkspace({ task }: { task: RepairTask }) {
  const { submitAskaTicket, tickets } = useApp();
  const [error, setError] = useState("");
  const d = task.draft;
  const problems = repairIssues(d);
  const existing = tickets.find(t => t.id === task.submittedId || (t.title === d.title && t.description === d.description && t.block === d.block && t.room === d.room));
  const saved = Boolean(existing || task.submittedId);
  return <>
    <PageHeader title="Review AskA ticket" />
    <section className="card mail-section min-w-0 space-y-3 !p-4 sm:!p-6" aria-label="AskA ticket workspace">
      <div className="flex items-center gap-2"><LifeBuoy size={20} className="text-accent" /><div><p className="font-semibold">Hostel maintenance</p><p className="t-caption">Operation and Maintenance Office</p></div></div>
      {saved ? <div role="status" className="flex items-start gap-2 rounded-xl bg-surface-2 p-3"><Check size={18} className="shrink-0 text-green" /><div><p className="font-medium">Ticket {existing?.id ?? task.submittedId} saved in this browser</p><p className="t-caption">Nothing was sent to a real help desk.</p></div></div> : null}
      <label className="mail-field-label" htmlFor="task-kind">Type of problem</label>
      <select id="task-kind" disabled={saved} value={d.kind} onChange={e => editRepairTask(task.id, { kind: e.target.value as DormIssueKind })} className="mail-field w-full">{DORM_KINDS.map(k => <option key={k} value={k}>{DORM_KIND_LABEL[k]}</option>)}</select>
      <div className="grid grid-cols-2 gap-3">
        <div><label htmlFor="task-block" className="mail-field-label">Block</label><select id="task-block" disabled={saved} className="mail-field w-full" value={d.block} onChange={e => editRepairTask(task.id, { block: e.target.value })}><option value="">Choose</option>{blocks.map(b => <option key={b}>{b}</option>)}</select></div>
        <div><label htmlFor="task-room" className="mail-field-label">Room number</label><input id="task-room" disabled={saved} className="mail-field w-full" maxLength={6} value={d.room} onChange={e => editRepairTask(task.id, { room: e.target.value })} /></div>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={saved} checked={d.urgent} onChange={e => editRepairTask(task.id, { urgent: e.target.checked })} /> Urgent or unsafe</label>
      {d.urgent && <p className="text-sm text-orange">If anyone is at risk, contact the hostel office now.</p>}
      <label htmlFor="task-title" className="mail-field-label">Title</label>
      <input id="task-title" disabled={saved} className="mail-field w-full" maxLength={100} value={d.title} onChange={e => editRepairTask(task.id, { title: e.target.value })} />
      <label htmlFor="task-description" className="mail-field-label">Description</label>
      <textarea id="task-description" disabled={saved} rows={7} maxLength={900} className="mail-field w-full resize-y leading-relaxed" value={d.description} onChange={e => editRepairTask(task.id, { description: e.target.value })} />
      {!saved && <>
        {task.proposal && <section aria-label="Suggested ticket change" className="space-y-2 rounded-xl bg-surface-2 p-3"><p className="font-semibold">Suggested change</p><p className="text-sm break-words">{task.proposal.title}</p><p className="text-sm whitespace-pre-wrap break-words">{task.proposal.description}</p><div className="flex flex-wrap gap-2"><button type="button" className="press btn btn-primary" onClick={() => applyRepairProposal(task.id, task.revision)}>Apply changes</button><button type="button" className="press btn btn-plain" onClick={() => discardRepairProposal(task.id)}>Keep original</button></div></section>}
        <CommunicationReview input={{ kind: "aska", recipient: d.path, subject: d.title, body: d.description, context: "Confirmed location: " + d.block + "-" + d.room }} onApply={p => editRepairTask(task.id, { title: p.subject, description: p.body })} />
        {(error || problems[0]) && <p role="status" className="text-sm text-orange">{error || problems[0]}</p>}
        <button type="button" disabled={Boolean(problems.length || task.proposal)} className="press btn btn-primary min-h-11 disabled:opacity-40" onClick={() => {
          if (repairIssues(d).length || task.proposal) return;
          const r = submitAskaTicket(d);
          if (r.ok) markRepairSubmitted(task.id, r.ticket.id); else setError(r.error);
        }}>Submit ticket</button>
        <p className="t-caption">Demo only. Submit saves this ticket in your browser.</p>
      </>}
    </section>
  </>;
}
