"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronDown, ArrowRight } from "lucide-react";
import { getTaskSnapshot, serverTaskSnapshot, subscribeTasks, taskHref, taskLabel } from "@/lib/task-store";
import { useSentMail } from "@/components/mail/SendEmail";
import { useApp } from "@/lib/state";

export function ResumeTasks({ conversationId, onNavigate, inlineTaskIds = [] }: { conversationId: string; onNavigate: () => void; inlineTaskIds?: string[] }) {
  const all = useSyncExternalStore(subscribeTasks, getTaskSnapshot, serverTaskSnapshot);
  const { wasSent } = useSentMail();
  const { bookings, tickets } = useApp();
  const tasks = all.filter(t => {
    if (t.conversationId !== conversationId || inlineTaskIds.includes(t.id)) return false;
    if (t.kind === "email") return !wasSent(t.draft);
    if (t.kind === "aska") return !t.submittedId && !tickets.some(r => r.title === t.draft.title && r.description === t.draft.description && r.block === t.draft.block && r.room === t.draft.room);
    if (t.kind === "library" && t.selection) return !bookings.some(b => b.roomId === t.selection!.roomId && b.date === t.selection!.date && b.slot === t.selection!.slot);
    return true;
  });
  if (!tasks.length) return null;
  return <details className="mb-1 rounded-xl bg-surface-2 px-3 text-sm">
    <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 font-medium text-label-2 [&::-webkit-details-marker]:hidden">Resume task{tasks.length === 1 ? "" : "s"} ({tasks.length})<ChevronDown size={15} aria-hidden /></summary>
    <ul aria-label="Tasks in this conversation" className="max-h-40 divide-y divide-sep overflow-y-auto">
      {tasks.map(t => <li key={t.id}><Link href={taskHref(t)} onClick={onNavigate} className="flex min-h-11 items-center gap-2 py-2 text-sm font-medium text-accent"><span className="min-w-0 flex-1 truncate">{taskLabel(t)}</span><ArrowRight size={15} aria-hidden /></Link></li>)}
    </ul>
  </details>;
}
