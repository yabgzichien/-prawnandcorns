"use client";

import Link from "next/link";
import { Bell, CalendarClock, CalendarDays, CalendarRange, CheckCircle2, FileText, Landmark, LifeBuoy, Mail, Megaphone, Wrench, X, type LucideIcon } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { relTime, type Notification, type NotifIcon } from "@/lib/notifications";
import { useApp } from "@/lib/state";
import { SYNC_REVIEW_PROMPT } from "@/lib/sync/review";
import { useStored } from "@/components/portal/useScenario";
import { ASSIGNMENT_WATCH_KEY, parseWatches } from "@/lib/assistant-intelligence/follow-through";
import { AssignmentFollowThrough } from "@/components/agent/AssignmentFollowThrough";
import type { useNotifications } from "./useNotifications";

export type NotificationsState = ReturnType<typeof useNotifications>;

const ICON: Record<NotifIcon, { Icon: LucideIcon; tone: "accent" | "green" }> = {
  ticket: { Icon: LifeBuoy, tone: "accent" }, technician: { Icon: Wrench, tone: "accent" }, resolved: { Icon: CheckCircle2, tone: "green" },
  class: { Icon: CalendarDays, tone: "accent" }, deadline: { Icon: FileText, tone: "accent" }, fee: { Icon: Landmark, tone: "accent" },
  mail: { Icon: Mail, tone: "accent" }, notice: { Icon: Megaphone, tone: "accent" }, event: { Icon: CalendarRange, tone: "accent" },
  replacement: { Icon: CalendarClock, tone: "accent" },
};

/** The bell. One in the sidebar on wide screens and a small floating one above the Ask button on phones. */
export function NotificationBell({ unread, onOpen, variant, iconOnly = false }: { unread: number; onOpen: () => void; variant: "sidebar" | "floating"; iconOnly?: boolean }) {
  const label = unread ? `Notifications, ${unread} unread` : "Notifications";
  const badge = unread > 0 && (
    <span aria-hidden className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red px-1 text-[0.68rem] font-bold leading-none text-white">{unread > 9 ? "9+" : unread}</span>
  );
  if (variant === "floating") {
    return <button type="button" onClick={onOpen} aria-label={label} className="compass-bell-fab press lg:hidden"><span className="relative grid place-items-center"><Bell size={20} strokeWidth={1.9} aria-hidden />{badge}</span></button>;
  }
  return (
    <button type="button" onClick={onOpen} aria-label={label} title={label} style={iconOnly ? { background: "transparent", border: 0, boxShadow: "none", color: "#000" } : undefined} className={iconOnly ? "topbar-bell press btn btn-sm btn-plain" : "sidebar-bell press relative mb-1 flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-[0.9rem] font-medium text-label-2"}>
      <span className="relative shrink-0"><Bell size={19} strokeWidth={1.9} aria-hidden />{badge}</span>
      {!iconOnly && <span className="whitespace-nowrap">Notifications</span>}
    </button>
  );
}

function Row({ n, unread, onGo }: { n: Notification; unread: boolean; onGo: () => void }) {
  const { openAgent } = useApp();
  const { Icon, tone } = ICON[n.icon];
  const body = (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: tone === "green" ? "var(--green-soft)" : "var(--accent-soft)", color: tone === "green" ? "var(--green)" : "var(--accent)" }}><Icon size={22} aria-hidden /></span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-[0.88rem] font-semibold">
            {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-label="Unread" />}
            <span className="truncate">{n.source}</span>
          </span>
          <span className="t-caption shrink-0">{relTime(n.at, new Date())}</span>
        </span>
        <span className={`mt-0.5 break-words text-[0.88rem] leading-snug text-label-2 ${n.icon === "deadline" ? "" : "line-clamp-3"}`}>{n.text}</span>
      </span>
    </>
  );
  const cls = "press flex w-full items-start gap-3 rounded-2xl bg-surface-2 p-3 text-left";
  return n.review
    ? <button type="button" className={cls} onClick={() => { onGo(); openAgent(SYNC_REVIEW_PROMPT); }}>{body}</button>
    : <Link href={n.href} className={cls} onClick={onGo}>{body}</Link>;
}

export function NotificationSheet({ open, onClose, state }: { open: boolean; onClose: () => void; state: NotificationsState }) {
  const { items, isUnread } = state;
  const watches = parseWatches(useStored(ASSIGNMENT_WATCH_KEY));
  const needs = items.filter((n) => n.action);
  const updates = items.filter((n) => !n.action);
  const group = (title: string, list: Notification[]) => list.length > 0 && (
    <section aria-label={title} className="mt-4 first:mt-0">
      <h3 className="t-eyebrow mb-2">{title}</h3>
      <ul className="space-y-2">{list.map((n) => <li key={n.key}><Row n={n} unread={isUnread(n.key)} onGo={onClose} /></li>)}</ul>
    </section>
  );
  return (
    <Sheet open={open} onClose={onClose} label="Notifications">
      <div className="flex items-start justify-between gap-2 px-4 pb-2 pt-2">
        <div><h2 className="text-[1.1rem] font-bold tracking-[-0.01em]">Notifications</h2><p className="t-caption">Updates are kept in this browser only.</p></div>
        <button type="button" onClick={onClose} aria-label="Close notifications" className="press grid h-9 w-9 place-items-center rounded-full bg-surface-2"><X size={16} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        {watches.length > 0 && <details className="mb-3 rounded-2xl bg-surface-2 px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Following {watches.length} {watches.length === 1 ? "assignment" : "assignments"}</summary>{watches.map(w => <AssignmentFollowThrough key={w.assignmentId} assignmentId={w.assignmentId}/>)}</details>}
        {items.length === 0
          ? <p className="rounded-2xl bg-surface-2 p-4 text-[0.9rem] text-label-2">Nothing yet. Updates from the help desk, your lecturers, the ECA office and your campus systems will stay here.</p>
          : <>{group("Needs your action", needs)}{group("Updates", updates)}</>}
      </div>
    </Sheet>
  );
}
