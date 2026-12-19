"use client";

import { EVENT_BY_ID } from "@/lib/world/events";
import { SYSTEM_LABEL } from "@/lib/world/types";
import { useCampus } from "@/lib/sync/CampusProvider";
import { useMemo, useSyncExternalStore } from "react";
import { CUSTOM_MAIL_KEY, SCENARIO_KEY, cleanLocalList, sanitizeCustomNotices, subscribeStorage } from "@/lib/world/storage";

// The console reads what the Compass window saves (bookings, tickets) as well as its own keys, so it listens to all of them.
const subscribeAll = (fn: () => void) => subscribeStorage(["compass:", "xmum-compass"], fn);

/** A stored string is a stable snapshot, so React re-renders only when the text really changes. */
const raw = (key: string) => () => { try { return localStorage.getItem(key) ?? "[]"; } catch { return "[]"; } };
export const useStored = (key: string): string => useSyncExternalStore(subscribeAll, raw(key), () => "[]");

/** Event ids triggered so far, in order. Updates when either window changes them. */
export function useTriggered(): string[] {
  const text = useStored(SCENARIO_KEY);
  return useMemo(() => cleanLocalList(text), [text]);
}

export function useCustomEmails() {
  const text = useStored(CUSTOM_MAIL_KEY);
  return useMemo(() => { try { return sanitizeCustomNotices(JSON.parse(text)); } catch { return []; } }, [text]);
}

/** Room availability and sync failures have no item diff. Never present a disconnected source as read. */
export function useScenarioNotices() {
  const ids = useTriggered();
  const { hydrated, connected, failed } = useCampus();
  return useMemo(() => hydrated ? ids.flatMap(id => {
    const event = EVENT_BY_ID[id];
    if (!event) return [];
    const source = event.system;
    if (source === "library") return [{ key: "rooms:" + id, text: "Library update. " + event.summary, href: "/library" }];
    if (!connected.includes(source)) return [{ key: "offline:" + id, text: "A demo update is waiting. Connect " + SYSTEM_LABEL[source] + " to read the latest data.", href: "/connections" }];
    if (failed.some(f => f.error.outageEvent === id)) return [{ key: "outage:" + id, text: SYSTEM_LABEL[source] + " is unavailable. Compass will retry automatically while online.", href: "/connections" }];
    return [];
  }) : [], [ids, hydrated, connected, failed]);
}
