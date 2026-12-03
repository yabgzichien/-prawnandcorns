"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { updateWorkspaceContext } from "@/lib/workspace-task";
import { PageHeader } from "@/components/ui/kit";
import { AssignmentsView } from "@/components/pages/AssignmentsView";
import { TimetableView } from "@/components/pages/TimetableView";
import { MapView } from "@/components/map/MapView";
import { LibraryWorkspace } from "./LibraryWorkspace";
import { AssistantDock } from "./AssistantDock";

import { useWorkspaceTask } from "./useWorkspaceTask";

export function TaskWorkspace() {
  const id = useSearchParams().get("task");
  const task = useWorkspaceTask(id);
  const onDestinationChange = useCallback((destination: string | null) => { if (id) updateWorkspaceContext(id, { kind: "map", destination }); }, [id]);
  if (!task || task.kind === "aska" || task.kind === "finance") return <div className="mx-auto max-w-[760px] space-y-4"><PageHeader title="Task unavailable" /><p className="t-sub">Reopen the task from your conversation or start a new request.</p><Link href="/" className="press btn btn-primary">Back to Compass</Link></div>;
  const config = {
    assignments: { label: "Academic", placeholder: "Ask Compass about these assignments..." },
    timetable: { label: "Academic", placeholder: "Ask Compass about your timetable..." },
    library: { label: "Library", placeholder: "Ask Compass about this room..." },
    map: { label: "Campus map", placeholder: "Ask Compass about this destination..." },
  }[task.kind];
  return <div className={`mx-auto w-full space-y-4 pb-32 ${task.kind === "map" ? "max-w-[1440px]" : "max-w-[760px]"}`} data-workspace-task={task.id}>
    <Link href="/" className="press btn btn-plain"><ArrowLeft size={16} /> Back to Compass</Link>
    {task.kind === "assignments" ? <AssignmentsView key={task.id} initialAssignmentIds={task.assignmentIds} initialShowAll={task.showAll} initialFilter={task.filter} onContextChange={(showAll, filter) => updateWorkspaceContext(task.id, { kind: "assignments", showAll, filter })} /> : task.kind === "timetable" ? <TimetableView key={task.id} initialDay={task.day} onDayChange={day => updateWorkspaceContext(task.id, { kind: "timetable", day })} /> : task.kind === "library" ? <LibraryWorkspace key={task.id} task={task} /> : task.kind === "map" ? <><PageHeader title="Campus map" sub={task.destination ? "Destination: " + task.destination : "Choose a campus destination"} /><MapView key={task.id} embedded initialFocus={task.destination} onDestinationChange={onDestinationChange} /></> : null}
    <AssistantDock label={config.label + " assistant dock"} inputLabel="Ask about this task" placeholder={config.placeholder} sendLabel="Send task request" />
  </div>;
}
