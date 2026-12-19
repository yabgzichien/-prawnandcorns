"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Bell, CalendarClock, CalendarRange, LifeBuoy, RefreshCw, X } from "lucide-react";
import { alertText, useReplacementAlerts } from "@/components/replacement/useReplacements";
import { useAskaAlerts } from "@/components/helpdesk/useAska";
import { useDecisions, useEventAlerts } from "@/components/events/useEventData";
import { eventStatusOf } from "@/lib/events/decisions";
import { SPRING } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { SYSTEM_SHORT, type SystemId } from "@/lib/world/types";
import { PROACTIVE_CHAT_KEY, parseDelivered } from "@/lib/sync/proactive-chat";
import { describeChange } from "@/lib/sync/describe";
import { deadlineImpact } from "@/lib/sync/deadline-impact";
import { assignmentBusyBlocks } from "@/lib/sync/assignment-plan";
import { dayShort, dateShort, timeOf } from "@/lib/time";
import type { DeadlineItem } from "@/lib/connectors/types";
import type { StudySession } from "@/lib/planning";
import { Sheet } from "@/components/ui/Sheet";
import type { Notification } from "@/lib/notifications";
import type { PlanRepair } from "@/lib/sync/plan-repair";
import { assignmentSuggestion, opportunitySuggestion, proactiveActions, parseDismissed, dismissAction, PROACTIVE_DISMISSED_KEY } from "@/lib/sync/proactive-engine";
import { useScenarioNotices, useStored } from "@/components/portal/useScenario";

const list = (systems: SystemId[]) => {
  const names = systems.map((s) => SYSTEM_SHORT[s]);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

const deadlineClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kuala_Lumpur", hour: "numeric", minute: "2-digit", hour12: true,
});

function AssignmentNotice({ item, onOpen, onDismiss, study }: {
  item: DeadlineItem;
  onOpen: () => void;
  onDismiss: () => void;
  study?: { label: string; review: () => void; hide: () => void };
}) {
  const [expanded, setExpanded] = useState(false);
  const due = new Date(item.due);
  return (
    <div className="grid w-full min-w-0 grid-cols-[1fr_auto] items-center gap-x-1 gap-y-2 sm:grid-cols-[1fr_auto_auto]">
      <div className="min-w-0 space-y-1 py-1 [overflow-wrap:anywhere]">
        <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-label-2">
          <Bell aria-hidden size={16} strokeWidth={1.75} className="shrink-0 text-accent" />
          New assignment from Moodle
        </p>
        <p className="text-base font-semibold leading-tight">{item.title}</p>
        <p className="flex flex-wrap items-baseline gap-x-2 text-[0.8125rem] text-label-2">
          {item.courseCode && <span className="border-r border-current/30 pr-2">{item.courseCode}</span>}
          <span>{Number.isFinite(due.getTime()) ? `Due ${dateShort(due)}, ${deadlineClock.format(due)}` : "Due date unavailable"}</span>
        </p>
      </div>
      <div className="col-span-full row-start-2 flex min-w-0 items-center gap-1.5 pb-1 pr-1 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:p-0">
        <button type="button" onClick={onOpen} className="press btn btn-primary min-w-0 flex-1 max-sm:px-2!">
          Review with Compass <ArrowRight aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
        </button>
        {study && <button type="button" aria-label="Study options" title="Study options" aria-expanded={expanded}
          onClick={() => setExpanded(open => !open)}
          className="press grid size-11 shrink-0 place-items-center rounded-full text-label-2 hover:bg-surface-3 aria-expanded:bg-surface-3">
          <CalendarClock aria-hidden size={20} strokeWidth={1.75} />
        </button>}
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss for now" className="press col-start-2 row-start-1 grid size-11 place-items-center self-start rounded-full text-label-2 hover:bg-surface-3 sm:col-start-3 sm:self-center">
        <X aria-hidden size={20} strokeWidth={1.75} />
      </button>
      {study && expanded && <div className="col-span-full flex flex-wrap items-center gap-x-3 border-t border-current/15 pt-1 text-sm">
        <button type="button" onClick={study.review} className="min-h-11 text-left font-medium text-accent hover:underline">Suggested study time: {study.label}. Review</button>
        <button type="button" onClick={study.hide} className="min-h-11 text-label-2 hover:underline">Hide suggestion</button>
      </div>}
    </div>
  );
}

/**
 * A translucent layer that floats over the page. It appears when a sync finds something new,
 * and it never blocks what is underneath. It materialises (blur and scale) rather than just fading.
 */
export function UpdatesBanner({ followUps = [], onFollowUpSeen, suppress = false }: { followUps?: readonly Notification[]; onFollowUpSeen?: (key: string) => void; suppress?: boolean }) {
  const { changes: unreviewed, pending, failed, syncNow, syncing, snapshot, data } = useCampus();
  const delivered = parseDelivered(useStored(PROACTIVE_CHAT_KEY));
  const notices = useScenarioNotices().filter(n => !delivered.includes(n.key));
  const changes = unreviewed.filter(c => !delivered.includes("chg:" + c.id));
  const undeliveredFollowUps = followUps.filter(n => !delivered.includes(n.key));
  const { openAgent, agentOpen, tickets, eventApplications, studySessions, personalEvents, bookings, preferences, submitted, confirmStudyPlan, applyUpdates, showToast } = useApp();
  const [repairReview, setRepairReview] = useState<PlanRepair | null>(null);
  const [repairError, setRepairError] = useState("");
  const [review, setReview] = useState<{ changeId: string; session: StudySession; opportunity?: boolean } | null>(null);
  const [reviewError, setReviewError] = useState("");
  const planInput = { thisWeek: data.classes, assignments: data.assignments, studySessions, personalEvents, bookings, preferences, submitted };
  const proactiveContext = { plan: planInput, live: data.live, failed: failed.map(f => f.system) };
  const suggest = (change: (typeof changes)[number]) => assignmentSuggestion(change, proactiveContext);
  const opportunityFor = (change: (typeof changes)[number]) => opportunitySuggestion(change, proactiveContext);
  const dismissed = parseDismissed(useStored(PROACTIVE_DISMISSED_KEY));
  const queue = proactiveActions(changes, undeliveredFollowUps, proactiveContext, dismissed);
  const primary = queue[0];
  const hideSuggestion = () => {
    if (!primary) return;
    if (primary.kind === "followup") onFollowUpSeen?.(primary.key);
    try {
      const keys = parseDismissed(localStorage.getItem(PROACTIVE_DISMISSED_KEY) ?? "[]");
      const key = primary.kind === "followup" && primary.notification.assignmentChangeId ? `assignment:${primary.notification.assignmentChangeId}` : primary.key;
      localStorage.setItem(PROACTIVE_DISMISSED_KEY, JSON.stringify(dismissAction(keys, key)));
      window.dispatchEvent(new Event("compass:scenario-changed"));
    } catch { showToast("Unable to hide this suggestion in this browser."); }
  };
  const sessionLabel = (s: StudySession) => `${dayShort(new Date(s.start))} ${dateShort(new Date(s.start))}, ${timeOf(new Date(s.start))} to ${timeOf(new Date(s.end))}`;
  const { alerts, markSeen } = useAskaAlerts(tickets);
  const events = useEventAlerts(eventApplications);
  const eventDecisions = useDecisions();
  const classes = useReplacementAlerts();
  const [hiddenFor, setHiddenFor] = useState("");
  const signature = JSON.stringify([notices.map(n => n.key), changes.map(c => c.id), failed.map(f => f.system), alerts.map(a => `${a.ticket.id}:${a.update.status}`), events.alerts.map(a => a.stamp), classes.alerts.map(r => `${r.id}:${r.stamp}`), queue.map(a => a.key)]);
  const followUp = primary?.kind === "followup" ? primary.notification : undefined;
  const visible = ((notices.length > 0 || changes.length > 0 || failed.length > 0 || alerts.length > 0 || events.alerts.length > 0 || classes.alerts.length > 0) && hiddenFor !== signature || !!followUp) && !agentOpen && !suppress;
  const systems = [...new Set(changes.map((c) => c.system))];
  const deadlines = changes.filter(c => c.item.kind === "deadline").sort((a,b) => primary?.kind === "assignment" ? Number(b.id === primary.changeId) - Number(a.id === primary.changeId) : 0);
  const repairs = queue.flatMap(a => a.kind === "repair" ? [a.repair] : []);
  const repair = primary?.kind === "repair" ? primary.repair : undefined;
  const opportunity = primary?.kind === "opportunity" ? primary.opportunity : undefined;
  const email = primary?.kind === "email" ? primary.insight : undefined;

  const single = changes.length === 1 ? changes[0] : undefined;
  const assignment = single?.system === "moodle" && single.type === "added" &&
    single.item.kind === "deadline" && single.item.activity !== "Quiz" &&
    (!primary || primary.kind === "assignment") && !notices.length && !failed.length &&
    !alerts.length && !events.alerts.length && !classes.alerts.length ? single.item : null;
  const dismiss = () => {
    if (followUp) onFollowUpSeen?.(followUp.key);
    setHiddenFor(signature);
    markSeen();
    events.markSeen();
    classes.markSeen();
  };

  const compact = !!assignment;

  // Publish how much of the top the banner covers, so sticky things on the page can sit below it
  // instead of under it. It goes back to zero when the banner leaves.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!visible || !el) { root.style.removeProperty("--banner-cover"); return; }
    const header = compact ? el.closest(".app-shell")?.querySelector<HTMLElement>(".compass-topbar") : null;
    const update = () => {
      const headerBottom = header?.offsetHeight ? header.offsetHeight + (parseFloat(getComputedStyle(header).top) || 0) : 0;
      const top = headerBottom + 12;
      if (compact) el.parentElement?.style.setProperty("--assignment-top", `${top}px`);
      root.style.setProperty("--banner-cover", `${el.offsetHeight + top}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    if (header) ro.observe(header);
    return () => { ro.disconnect(); root.style.removeProperty("--banner-cover"); };
  }, [visible, compact]);

  return (<>
    <div aria-live="polite" className={`pointer-events-none z-[45] flex justify-center ${assignment
      ? "sticky mx-3 mt-3 top-[max(var(--assignment-top,12px),env(safe-area-inset-top))] empty:hidden"
      : "fixed inset-x-3 top-[max(12px,env(safe-area-inset-top))] lg:left-[284px]"}`}>
      <AnimatePresence>
        {visible && (
          <motion.div
            ref={ref}
            role="status"
            initial={{ opacity: 0, y: -18, scale: 0.97, filter: "blur(10px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -12, scale: 0.98, filter: "blur(8px)" }}
            transition={SPRING}
            className="glass-thick pointer-events-auto flex max-h-[65dvh] w-full overflow-y-auto overscroll-contain max-w-[640px] flex-col gap-2 rounded-[22px] p-2 pl-4 sm:flex-row sm:items-center"
          >
            {assignment ? (
              <AssignmentNotice
                key={assignment.id}
                item={assignment}
                onOpen={() => openAgent()}
                onDismiss={dismiss}
                study={primary?.kind === "assignment" ? {
                  label: sessionLabel(primary.session),
                  review: () => { setReviewError(""); setReview({ changeId: primary.changeId, session: primary.session }); },
                  hide: hideSuggestion,
                } : undefined}
              />
            ) : <>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 py-1">
              {notices.map(n => <p key={n.key} className="break-words text-sm font-medium">{n.text} <Link className="text-accent underline" href={n.href}>{n.href === "/library" ? "Check rooms" : "Connections"}</Link></p>)}
              {!followUp && deadlines.length === 0 && !email && changes.length > 0 &&
                <p className="break-words text-sm">{describeChange(changes.find(c => c.item.kind === "class" && c.type === "added") ?? changes[changes.length - 1])}</p>}
              {followUp && (() => {
                const change = pending.find(c => c.id === followUp.assignmentChangeId);
                const session = change ? suggest(change) : null;
                return <div className="space-y-1 text-[0.85rem] leading-snug">
                  <p className="flex items-center gap-2 font-semibold"><Bell size={17} className="shrink-0 text-accent" /> Compass follow-up</p>
                  <p className="text-label-2">{followUp.text}</p>
                  {session && change ? <button type="button" className="font-medium text-accent underline-offset-4 hover:underline" onClick={() => { onFollowUpSeen?.(followUp.key); setReviewError(""); setReview({ changeId: change.id, session }); }}>Review study time: {sessionLabel(session)}</button> : <Link href="/assignments" className="font-medium text-accent" onClick={() => onFollowUpSeen?.(followUp.key)}>View assignments</Link>}
                </div>;
              })()}
              {!followUp && changes.length > 0 && (
                <p className="flex items-start gap-2 text-[0.92rem] font-semibold leading-snug tracking-[-0.01em]">
                  <Bell size={17} className="mt-0.5 shrink-0 text-accent" />
                  <span>{changes.length} update{changes.length === 1 ? "" : "s"} from {list(systems)}. Compass can review these in chat.</span>
                </p>
              )}
              {!followUp && deadlines.slice(0, 2).map((change) => {
                const impact = failed.some((f) => f.system === change.system) ? null : deadlineImpact(change, snapshot);
                const session = primary?.kind === "assignment" && primary.changeId === change.id ? primary.session : null;
                return <div key={change.id} className="break-words pl-[25px] text-[0.85rem] leading-snug text-label-2">
                  <p>{describeChange(change).replace(/\s*\(source: [^)]+\)$/, "")}</p>
                  {impact && <p className="mt-1">{impact}</p>}
                  {session && <button type="button" className="mt-1 text-left font-medium text-accent underline-offset-4 hover:underline" onClick={() => { setReviewError(""); setReview({ changeId: change.id, session }); }}>Suggested study time: {sessionLabel(session)}. Review</button>}
                </div>;
              })}
              {!followUp && deadlines.length > 2 && <p className="t-caption pl-[25px]">{deadlines.length - 2} more deadline updates in Notifications.</p>}
              {email && <div className="space-y-1 pl-[25px] text-[0.85rem] leading-snug">
                <p className="font-semibold">{email.kind === "confirmation" ? "Email needs confirmation" : email.kind === "security" ? "Check this email carefully" : email.kind === "event" ? "An invitation in your inbox" : "Email may need action"}</p>
                <p>{email.sender}: {email.subject}</p>
                <p className="text-label-2">{email.summary}</p>
                {email.quote && <p className="text-label-2">“{email.quote}”</p>}
                <p className="text-label-2">{email.detail}</p>
                <Link href="/mail" className="font-medium text-accent underline-offset-4 hover:underline">View in Mail</Link>
                {(email.kind === "confirmation" || email.kind === "event") && <button type="button" onClick={() => openAgent()} className="ml-3 font-medium text-accent underline-offset-4 hover:underline">Review with Compass</button>}
              </div>}
              {repair && !followUp && <div className="space-y-1 pl-[25px] text-[0.85rem] leading-snug">
                <p className="font-semibold">Study plan needs attention</p>
                <p className="text-label-2">{repair.original.title}: {repair.reason}</p>
                {repair.fix ? <button type="button" className="font-medium text-accent underline-offset-4 hover:underline" onClick={() => { setRepairError(""); setRepairReview(repair); }}>Review rescheduled study time</button> : <p className="text-label-2">No suitable replacement time found. Your existing session has not been changed.</p>}
              </div>}
              {opportunity && !repair && !followUp && <div className="space-y-1 pl-[25px] text-[0.85rem] leading-snug">
                <p className="font-semibold">An opening in your timetable</p>
                <p className="text-label-2">Your {opportunity.courseCode} class was cancelled. If you want, you could work on {opportunity.session.title} during the freed time, or keep the time for yourself.</p>
                <button type="button" className="font-medium text-accent underline-offset-4 hover:underline" onClick={() => { setReviewError(""); setReview({ changeId: opportunity.changeId, session: opportunity.session, opportunity: true }); }}>Review freed study time: {sessionLabel(opportunity.session)}</button>
              </div>}
              {alerts.map((a) => (
                <p key={a.ticket.id} className="flex items-start gap-2 text-[0.88rem] font-semibold leading-snug tracking-[-0.01em]">
                  <LifeBuoy size={17} className="mt-0.5 shrink-0 text-accent" />
                  <span>AskA ticket {a.ticket.id} is now {a.update.status.toLowerCase()}.{a.update.note ? ` ${a.update.note}` : ""}</span>
                </p>
              ))}
              {classes.alerts.map((r) => (
                <p key={r.id} className="flex items-start gap-2 text-[0.88rem] font-semibold leading-snug tracking-[-0.01em]">
                  <CalendarClock size={17} className="mt-0.5 shrink-0 text-accent" />
                  <span>{alertText(r)}</span>
                </p>
              ))}
              {events.alerts.map((a) => (
                <p key={a.app.id} className="flex items-start gap-2 text-[0.88rem] font-semibold leading-snug tracking-[-0.01em]">
                  <CalendarRange size={17} className="mt-0.5 shrink-0 text-accent" />
                  <span>The ECA office answered {a.app.name}: {eventStatusOf(a.app, eventDecisions)}.</span>
                </p>
              ))}
              {failed.map((f) => (
                <p key={f.system} className="flex items-start gap-2 text-[0.85rem] leading-snug text-label-2">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0 text-orange" />
                  <span>{f.error.message} Showing what Compass read earlier.</span>
                </p>
              ))}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              {failed.length > 0 && (
                <button onClick={() => void syncNow()} disabled={syncing} className="press btn btn-sm btn-plain disabled:opacity-40"><RefreshCw size={14} className={syncing ? "animate-spin" : ""} /> Retry</button>
              )}
              {(followUp || changes.length > 0 || notices.length > 0) && <button onClick={() => openAgent()} className="press btn btn-sm btn-primary">Open Compass</button>}
              {alerts.length > 0 && <Link href="/hub?section=helpdesk" onClick={markSeen} className="press btn btn-sm btn-primary">View ticket</Link>}
              {classes.alerts.length > 0 && <Link href="/hub?section=timetable" onClick={classes.markSeen} className="press btn btn-sm btn-primary">{classes.alerts.some((r) => r.status === "asking") ? "Answer" : "View class"}</Link>}
              {events.alerts.length > 0 && <Link href="/hub?section=events" onClick={events.markSeen} className="press btn btn-sm btn-primary">View booking</Link>}
              {primary && <button type="button" onClick={hideSuggestion} className="press btn btn-sm btn-plain">Hide suggestion</button>}
              <button onClick={dismiss} aria-label="Dismiss for now" className="press grid h-11 w-11 place-items-center rounded-full bg-surface-3 text-label-2"><X size={16} /></button>
            </div>
            </>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    <Sheet open={review !== null} onClose={() => setReview(null)} label="Review assignment study time" modalOnDesktop fitContent>
      {review && <div className="space-y-3 overflow-y-auto p-5">
        <h2 className="t-headline">{review.opportunity ? "Use your freed time" : "Suggested study time"}</h2>
        <p className="font-semibold">{review.session.title}</p>
        <p className="text-sm text-label-2">{sessionLabel(review.session)} (MYT)</p>
        <p className="text-sm text-label-2">{review.opportunity ? "This time was released by a class cancellation. You can keep it free instead. " : "A starter session around your known classes, commitments and saved study preferences. "}This is not an estimate of the total work required. Nothing is saved until you confirm.</p>
        {!data.live.includes("ac") && <p className="t-caption">Using the example timetable because AC is not connected.</p>}
        {reviewError && <p role="alert" className="text-sm text-red">{reviewError}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="press btn btn-primary" onClick={() => {
            const change = pending.find(c => c.id === review.changeId);
            const current = change ? (review.opportunity ? opportunityFor(change)?.session ?? null : suggest(change)) : null;
            if (!current || current.start !== review.session.start || current.end !== review.session.end || current.taskId !== review.session.taskId) { setReviewError("Your schedule or assignment has changed. Close and review the latest suggestion."); return; }
            const result = confirmStudyPlan([current], assignmentBusyBlocks(planInput));
            if (!result.ok) { setReviewError(result.error ?? "Unable to save this session."); return; }
            setReview(null);
            showToast("Study session saved to your plans");
          }}>Add study session</button>
          <button type="button" className="press btn btn-plain" onClick={() => setReview(null)}>Not now</button>
        </div>
      </div>}
    </Sheet>
    <Sheet open={repairReview !== null} onClose={() => setRepairReview(null)} label="Review study plan repair" modalOnDesktop fitContent>
      {repairReview?.fix && <div className="space-y-3 overflow-y-auto p-5">
        <h2 className="t-headline">Reschedule study session</h2>
        <p className="font-semibold">{repairReview.original.title}</p>
        <p className="text-sm text-label-2">{repairReview.reason}</p>
        <div className="rounded-xl bg-surface-2 p-3 text-sm"><p className="t-caption">Current time</p><p>{sessionLabel(repairReview.original)} (MYT)</p><p className="t-caption mt-2">Suggested time</p><p className="font-semibold">{sessionLabel({ ...repairReview.original, start: repairReview.fix.start, end: repairReview.fix.end })} (MYT)</p></div>
        <p className="t-caption">Same study duration. Your other commitments stay in place. Nothing changes until you approve.</p>
        {!data.live.includes("ac") && <p className="t-caption">Using the example timetable because AC is not connected.</p>}
        {repairError && <p role="alert" className="text-sm text-red">{repairError}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="press btn btn-primary" onClick={() => {
            const current = repairs.find(r => r.changeId === repairReview.changeId && r.original.id === repairReview.original.id);
            if (!current?.fix || current.original.start !== repairReview.original.start || current.original.end !== repairReview.original.end || current.fix.start !== repairReview.fix?.start || current.fix.end !== repairReview.fix?.end) { setRepairError("Your schedule or assignment has changed. Close and review the latest suggestion."); return; }
            const result = applyUpdates([current.fix]);
            if (!result.ok) { setRepairError(result.error); return; }
            setRepairReview(null);
          }}>Confirm new time</button>
          <button type="button" className="press btn btn-plain" onClick={() => setRepairReview(null)}>Keep current plan</button>
        </div>
      </div>}
    </Sheet>
    </>
  );
}
