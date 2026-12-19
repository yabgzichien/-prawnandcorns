"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAskaUpdates } from "@/components/helpdesk/useAska";
import { useDecisions } from "@/components/events/useEventData";
import { alertText, useReplacementAnswers } from "@/components/replacement/useReplacements";
import { useStored } from "@/components/portal/useScenario";
import { buildNotifications, NOTIF_KEY, parseStore, type NotifStore } from "@/lib/notifications";
import { submissionNotices } from "@/lib/submission-reminders";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { ASSIGNMENT_WATCH_KEY, parseWatches, reconcileWatches, watchNotifications } from "@/lib/assistant-intelligence/follow-through";
import { assignmentFollowUps, DEMO_FOLLOWUP_KEY, parseDemoFollowup } from "@/lib/sync/assignment-followup";

const write = (store: NotifStore) => {
  try { localStorage.setItem(NOTIF_KEY, JSON.stringify(store)); window.dispatchEvent(new Event("compass:scenario-changed")); } catch {}
};

/** The student's notification list, built from the help desk, lecturers, ECA office and sync. Kept per browser. */
export function useNotifications(enabled = true) {
  const { pending, acknowledged, replacements, data, failed } = useCampus();
  const { tickets, eventApplications, studySessions, submitted, hydrated, reminders } = useApp();
  const [observedAt, setObservedAt] = useState(() => new Date().toISOString());
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setObservedAt(new Date().toISOString());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", tick); };
  }, [enabled]);
  const askaUpdates = useAskaUpdates();
  const decisions = useDecisions();
  const answers = useReplacementAnswers();
  const storeText = useStored(NOTIF_KEY);
  const store = useMemo(() => parseStore(storeText), [storeText]);
  const demoElapsedChangeId = parseDemoFollowup(useStored(DEMO_FOLLOWUP_KEY));
  const watchText = useStored(ASSIGNMENT_WATCH_KEY);
  const watches = useMemo(() => parseWatches(watchText), [watchText]);
  const watchReady = enabled && hydrated && data.live.includes("moodle") && !failed.some(f => f.system === "moodle");
  const updatedWatches = useMemo(() => watchReady ? reconcileWatches({ watches, assignments: data.assignments, studySessions, submitted, observedAt }) : watches, [watchReady, watches, data.assignments, studySessions, submitted, observedAt]);
  useEffect(() => {
    if (!watchReady || JSON.stringify(updatedWatches) === JSON.stringify(watches)) return;
    try {
      // A different tab may have started or stopped a watch while this render was pending.
      if ((localStorage.getItem(ASSIGNMENT_WATCH_KEY) ?? "[]") !== watchText) return;
      localStorage.setItem(ASSIGNMENT_WATCH_KEY, JSON.stringify(updatedWatches));
      window.dispatchEvent(new Event("compass:scenario-changed"));
    } catch { /* The previous persisted watch stays intact. */ }
  }, [watchReady, updatedWatches, watches, watchText]);
  const followUps = useMemo(() => enabled && hydrated && data.live.includes("moodle") && !failed.some(f => f.system === "moodle") ? [...assignmentFollowUps({ changes: pending, assignments: data.assignments, studySessions, submitted, store, observedAt, demoElapsedChangeId }), ...watchNotifications({ watches, assignments: data.assignments, studySessions, submitted, store, observedAt })] : [], [enabled, hydrated, data, failed, pending, studySessions, submitted, store, observedAt, demoElapsedChangeId, watches]);

  const items = useMemo(() => buildNotifications({
    changes: pending, acknowledged, tickets, askaUpdates, replacements, answers, applications: eventApplications, decisions, store,
    now: observedAt, replacementText: alertText, followUps: [...followUps, ...submissionNotices(reminders, data.assignments, observedAt)],
  }), [pending, acknowledged, tickets, askaUpdates, replacements, answers, eventApplications, decisions, store, observedAt, followUps, reminders, data.assignments]);

  // Remember when each one first appeared, because some sources carry no time of their own.
  useEffect(() => {
    if (!enabled) return;
    const missing = items.filter((n) => !store[n.key]);
    if (missing.length) write({ ...store, ...Object.fromEntries(missing.map((n) => [n.key, { at: n.at }])) });
  }, [items, store, enabled]);

  const unread = items.filter((n) => !store[n.key]?.read).length;
  const markAllRead = useCallback(() => {
    if (!items.some((n) => !store[n.key]?.read)) return;
    write({ ...store, ...Object.fromEntries(items.map((n) => [n.key, { at: store[n.key]?.at ?? n.at, read: true as const }])) });
  }, [items, store]);

  const markRead = useCallback((key: string) => {
    const item = items.find(n => n.key === key);
    if (item && !store[key]?.read) write({ ...store, [key]: { at: store[key]?.at ?? item.at, read: true } });
  }, [items, store]);
  return { items, unread, isUnread: (key: string) => !store[key]?.read, markAllRead, markRead };
}
