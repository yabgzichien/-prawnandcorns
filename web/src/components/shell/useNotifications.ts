"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useAskaUpdates } from "@/components/helpdesk/useAska";
import { useDecisions } from "@/components/events/useEventData";
import { alertText, useReplacementAnswers } from "@/components/replacement/useReplacements";
import { useStored } from "@/components/portal/useScenario";
import { buildNotifications, NOTIF_KEY, parseStore, type NotifStore } from "@/lib/notifications";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";

const write = (store: NotifStore) => {
  try { localStorage.setItem(NOTIF_KEY, JSON.stringify(store)); window.dispatchEvent(new Event("compass:scenario-changed")); } catch {}
};

/** The student's notification list, built from the help desk, lecturers, ECA office and sync. Kept per browser. */
export function useNotifications() {
  const { pending, acknowledged, replacements } = useCampus();
  const { tickets, eventApplications } = useApp();
  const askaUpdates = useAskaUpdates();
  const decisions = useDecisions();
  const answers = useReplacementAnswers();
  const storeText = useStored(NOTIF_KEY);
  const store = useMemo(() => parseStore(storeText), [storeText]);

  const items = useMemo(() => buildNotifications({
    changes: pending, acknowledged, tickets, askaUpdates, replacements, answers, applications: eventApplications, decisions, store,
    now: new Date().toISOString(), replacementText: alertText,
  }), [pending, acknowledged, tickets, askaUpdates, replacements, answers, eventApplications, decisions, store]);

  // Remember when each one first appeared, because some sources carry no time of their own.
  useEffect(() => {
    const missing = items.filter((n) => !store[n.key]);
    if (missing.length) write({ ...store, ...Object.fromEntries(missing.map((n) => [n.key, { at: n.at }])) });
  }, [items, store]);

  const unread = items.filter((n) => !store[n.key]?.read).length;
  const markAllRead = useCallback(() => {
    if (!items.some((n) => !store[n.key]?.read)) return;
    write({ ...store, ...Object.fromEntries(items.map((n) => [n.key, { at: store[n.key]?.at ?? n.at, read: true as const }])) });
  }, [items, store]);

  return { items, unread, isUnread: (key: string) => !store[key]?.read, markAllRead };
}
