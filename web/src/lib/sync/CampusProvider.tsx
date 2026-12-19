"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { clearMailCache } from "../connectors/connectors.ts";
import { connectSystem, connectSystems, disconnectSystem, getConnections, CONNECTIONS_KEY, type Connections } from "../connectors/connections.ts";
import { SYSTEM_IDS, type SystemId } from "../world/types.ts";
import { NOTIF_KEY } from "../notifications.ts";
import { PROACTIVE_DISMISSED_KEY } from "./proactive-engine.ts";
import { PROACTIVE_CHAT_KEY } from "./proactive-chat.ts";
import { SENT_MAIL_KEY } from "../sent-mail.ts";
import { ASKA_SEEN_KEY } from "../aska.ts";
import { clearOnboarding } from "../onboarding.ts";
import { EVENTS_SEEN_KEY } from "../events/types";
import { getCustomNotices, getTriggeredEvents, resetScenario, subscribeScenario, subscribeStorage } from "../world/storage.ts";
import { applyReplacements } from "../replacement/overlay.ts";
import { parseRequests } from "../replacement/storage.ts";
import { REPLACEMENTS_KEY, REPLACEMENT_ANSWERS_KEY, REPLACEMENT_SEEN_KEY, type ReplacementRequest } from "../replacement/types.ts";
import { mergePending } from "./diff.ts";
import { syncAll } from "./engine.ts";
import { startAutoSync } from "./auto-sync.ts";
import { ACK_KEY, clearScenarioReceipts, clearSyncState, loadSyncState, saveSyncState } from "./store.ts";
import { EMPTY_SYNC, type Change, type Snapshot, type SyncFailure, type SyncState } from "./types.ts";
import { baseCampusData, campusDataFrom, type CampusData } from "./view.ts";

// The lecturer desk (console window) writes replacement classes to its own key. Compass lays them over the timetable.
const subscribeReplacements = (fn: () => void) => subscribeStorage([REPLACEMENTS_KEY], fn);
const readReplacements = () => { try { return localStorage.getItem(REPLACEMENTS_KEY) ?? "[]"; } catch { return "[]"; } };

type CampusCtx = {
  declined: readonly SystemId[];
  decline: (system: SystemId) => void;
  hydrated: boolean;
  connections: Connections;
  connected: SystemId[];
  syncing: boolean;
  lastSyncAt?: string;
  failed: SyncFailure[];
  snapshot: Snapshot | null;
  /** Changes from sync that the student has not reviewed yet. */
  changes: Change[];
  /** Every change sync has found, reviewed or not, for the notification list. */
  pending: Change[];
  acknowledged: string[];
  /** Timetable, notices and the rest, with the lecturers' replacement classes applied. */
  data: CampusData;
  /** Replacement class requests from lecturers that touch this student's timetable. */
  replacements: ReplacementRequest[];
  connect: (system: SystemId) => boolean;
  /** Connects several systems with one write and one sync. */
  connectMany: (systems: readonly SystemId[]) => boolean;
  disconnect: (system: SystemId) => void;
  syncNow: () => Promise<void>;
  acknowledge: (ids: string[]) => void;
  unacknowledge: (ids: string[]) => void;
  resetAll: () => void;
};

const Ctx = createContext<CampusCtx | null>(null);
const connectedOf = (c: Connections): SystemId[] => SYSTEM_IDS.filter((s) => c[s]);

function readAck(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ACK_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(-300) : [];
  } catch { return []; }
}

type Local = { hydrated: boolean; connections: Connections; sync: SyncState; syncing: boolean; acknowledged: string[] };
type Act =
  | { type: "hydrate"; connections: Connections; sync: SyncState; acknowledged: string[] }
  | { type: "sync"; sync: SyncState }
  | { type: "syncing"; value: boolean }
  | { type: "connections"; connections: Connections }
  | { type: "ack"; acknowledged: string[] }
  | { type: "reset" };

const INITIAL: Local = { hydrated: false, connections: {}, sync: EMPTY_SYNC, syncing: false, acknowledged: [] };

function reduce(s: Local, a: Act): Local {
  switch (a.type) {
    case "hydrate": return { ...s, hydrated: true, connections: a.connections, sync: a.sync, acknowledged: a.acknowledged };
    case "sync": return { ...s, sync: a.sync };
    case "syncing": return { ...s, syncing: a.value };
    case "connections": return { ...s, connections: a.connections };
    case "ack": return { ...s, acknowledged: a.acknowledged };
    case "reset": return { ...INITIAL, hydrated: true };
  }
}

export function CampusProvider({ children }: { children: ReactNode }) {
  const bare = (usePathname() ?? "").startsWith("/demo"); // the console window never syncs
  const [local, dispatch] = useReducer(reduce, INITIAL);
  const { hydrated, connections, sync, syncing, acknowledged } = local;
  const [declined, setDeclined] = useState<SystemId[]>([]);
  const decline = useCallback((system: SystemId) => {
    setDeclined(ids => ids.includes(system) ? ids : [...ids, system]);
  }, []);
  const ackRef = useRef<string[]>([]);
  const stateRef = useRef<SyncState>(EMPTY_SYNC);
  const scenarioRun = useRef(0);
  const running = useRef(false);
  const again = useRef(false);

  const commit = useCallback((next: SyncState) => {
    stateRef.current = next;
    saveSyncState(next);
    dispatch({ type: "sync", sync: next });
  }, []);

  const syncNow = useCallback(async () => {
    if (running.current) { again.current = true; return; }
    if (connectedOf(getConnections()).length === 0) return;
    running.current = true;
    dispatch({ type: "syncing", value: true });
    try {
      do {
        again.current = false;
        const connected = connectedOf(getConnections());
        if (connected.length === 0) break;
        const run = scenarioRun.current;
        const prev = stateRef.current;
        const out = await syncAll({
          connected, previous: prev.snapshot,
          env: {
            fetcher: (input, init) => fetch(input, init),
            events: getTriggeredEvents(), outageSeen: prev.outageSeen, custom: getCustomNotices(),
            now: () => new Date().toISOString(),
          },
        });
        if (run !== scenarioRun.current) continue;
        // An outage only counts as seen while its event is still active, so resetting the scenario re-arms it.
        const active = new Set(getTriggeredEvents());
        const seen = new Set(prev.outageSeen.filter((id) => active.has(id)));
        for (const f of out.failed) if (f.error.outageEvent) seen.add(f.error.outageEvent);
        commit({
          snapshot: out.snapshot,
          pending: mergePending(prev.pending.filter((c) => connected.includes(c.system)), out.changes),
          failed: out.failed, lastSyncAt: new Date().toISOString(), outageSeen: [...seen],
        });
      } while (again.current);
    } finally {
      running.current = false;
      dispatch({ type: "syncing", value: false });
    }
  }, [commit]);

  // hydrate once, then keep in step with the console window
  useEffect(() => {
    if (bare) return;
    const saved = loadSyncState();
    stateRef.current = saved;
    const conn = getConnections();
    ackRef.current = readAck();
    dispatch({ type: "hydrate", connections: conn, sync: saved, acknowledged: ackRef.current });
    if (connectedOf(conn).length) void syncNow();
    let active = getTriggeredEvents().length > 0;
    // Notification receipts use the same event bus. They are not source changes.
    const sourceKey = () => JSON.stringify([getTriggeredEvents(), getCustomNotices()]);
    let previousSource = sourceKey();
    return subscribeScenario(() => {
      const source = sourceKey();
      if (source === previousSource) return;
      previousSource = source;
      const next = getTriggeredEvents().length > 0;
      if (active && !next) {
        // Replaying an identical scenario reuses the same change IDs. Retire
        // delivery receipts for that run without touching the student's plan.
        scenarioRun.current++;
        const ids = new Set(stateRef.current.pending.map(c => c.id));
        const ack = ackRef.current.filter(id => !ids.has(id));
        ackRef.current = ack;
        dispatch({ type: "ack", acknowledged: ack });
        commit(EMPTY_SYNC);
        try {
          clearScenarioReceipts(localStorage, ids);
          localStorage.setItem(ACK_KEY, JSON.stringify(ack));
        } catch { /* In-memory reset still works without storage. */ }
      }
      active = next;
      void syncNow();
    });
  }, [syncNow, bare, commit]);

  // The demo console does not poll. Browsers may suspend hidden tabs or installed apps.
  useEffect(() => {
    if (bare || !hydrated) return;
    return startAutoSync(() => { void syncNow(); }, {
      now: () => Date.now(),
      lastSyncAt: () => Date.parse(stateRef.current.lastSyncAt ?? ""),
      canSync: () => !document.hidden && navigator.onLine && !running.current
        && connectedOf(getConnections()).length > 0,
      every: (callback, interval) => {
        const timer = window.setInterval(callback, interval);
        return () => window.clearInterval(timer);
      },
      onResume: (callback) => {
        document.addEventListener("visibilitychange", callback);
        window.addEventListener("online", callback);
        return () => {
          document.removeEventListener("visibilitychange", callback);
          window.removeEventListener("online", callback);
        };
      },
    });
  }, [bare, hydrated, syncNow]);

  // Retry a transient failure promptly, then fall back to normal polling.
  const attempts = useRef(0);
  useEffect(() => {
    if (!sync.failed.length) { attempts.current = 0; return; }
    if (bare || !hydrated || syncing) return;
    const retry = () => {
      if (document.hidden || !navigator.onLine || running.current) return;
      attempts.current++;
      void syncNow();
    };
    const delay = [5000, 15000, 60000][attempts.current];
    const timer = delay ? window.setTimeout(retry, delay) : undefined;
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, [sync.failed, syncing, bare, hydrated, syncNow]);

  const connect = useCallback((system: SystemId) => {
    const next = connectSystem(system, new Date().toISOString());
    if (!next) return false;
    setDeclined(ids => ids.filter(s => s !== system));
    dispatch({ type: "connections", connections: next });
    void syncNow();
    return true;
  }, [syncNow]);

  const connectMany = useCallback((systems: readonly SystemId[]) => {
    const next = connectSystems(systems, new Date().toISOString());
    if (!next) return false;
    setDeclined(ids => ids.filter(s => !systems.includes(s)));
    dispatch({ type: "connections", connections: next });
    void syncNow();
    return true;
  }, [syncNow]);

  const disconnect = useCallback((system: SystemId) => {
    scenarioRun.current++;
    if (running.current) again.current = true;
    dispatch({ type: "connections", connections: disconnectSystem(system) });
    const prev = stateRef.current;
    if (!prev.snapshot) return;
    const asOf = { ...prev.snapshot.asOf };
    const fetchedAt = { ...prev.snapshot.fetchedAt };
    delete asOf[system];
    delete fetchedAt[system];
    const snapshot: Snapshot = {
      ...prev.snapshot, asOf, fetchedAt,
      items: prev.snapshot.items.filter((i) => i.source !== system),
      account: system === "finance" ? undefined : prev.snapshot.account,
    };
    commit({ ...prev, snapshot, pending: prev.pending.filter((c) => c.system !== system), failed: prev.failed.filter((f) => f.system !== system) });
  }, [commit]);

  const setAck = useCallback((next: string[]) => {
    ackRef.current = next;
    try { localStorage.setItem(ACK_KEY, JSON.stringify(next.slice(-300))); } catch {}
    dispatch({ type: "ack", acknowledged: next });
  }, []);
  const acknowledge = useCallback((ids: string[]) => setAck([...new Set([...ackRef.current, ...ids])]), [setAck]);
  const unacknowledge = useCallback((ids: string[]) => setAck(ackRef.current.filter((id) => !ids.includes(id))), [setAck]);

  const resetAll = useCallback(() => {
    try { localStorage.removeItem(PROACTIVE_DISMISSED_KEY); localStorage.removeItem(PROACTIVE_CHAT_KEY); } catch {}
    try { localStorage.removeItem(CONNECTIONS_KEY); localStorage.removeItem(ACK_KEY); localStorage.removeItem(ASKA_SEEN_KEY); localStorage.removeItem(EVENTS_SEEN_KEY); localStorage.removeItem(REPLACEMENT_ANSWERS_KEY); localStorage.removeItem(REPLACEMENT_SEEN_KEY); localStorage.removeItem(NOTIF_KEY); localStorage.removeItem(SENT_MAIL_KEY); } catch {}
    clearOnboarding();
    clearSyncState();
    resetScenario();
    clearMailCache();
    stateRef.current = EMPTY_SYNC;
    ackRef.current = [];
    setDeclined([]);
    dispatch({ type: "reset" });
  }, []);

  const connected = useMemo(() => connectedOf(connections), [connections]);
  const changes = useMemo(() => sync.pending.filter((c) => !acknowledged.includes(c.id)), [sync.pending, acknowledged]);
  const replacementsText = useSyncExternalStore(subscribeReplacements, readReplacements, () => "[]");
  const allReplacements = useMemo(() => parseRequests(replacementsText), [replacementsText]);
  const base = useMemo(
    () => (sync.snapshot && connected.length ? campusDataFrom(sync.snapshot.items, sync.snapshot.account, connected.filter((s) => sync.snapshot?.asOf[s])) : baseCampusData()),
    [sync.snapshot, connected],
  );
  const data = useMemo<CampusData>(() => {
    if (allReplacements.length === 0) return base;
    const out = applyReplacements(base.classes, base.notices, allReplacements);
    return { ...base, classes: out.classes, notices: out.notices };
  }, [base, allReplacements]);
  // only the requests that matched one of this student's classes
  const replacements = useMemo(() => allReplacements.filter((r) => data.classes.some((c) => c.noticeId === `rpl-${r.id}`)), [allReplacements, data.classes]);

  const value = useMemo<CampusCtx>(() => ({
    declined, decline, hydrated, connections, connected, syncing, lastSyncAt: sync.lastSyncAt, failed: sync.failed, snapshot: sync.snapshot,
    changes, pending: sync.pending, acknowledged, data, replacements, connect, connectMany, disconnect, syncNow, acknowledge, unacknowledge, resetAll,
  }), [declined, decline, hydrated, connections, connected, syncing, sync, changes, acknowledged, data, replacements, connect, connectMany, disconnect, syncNow, acknowledge, unacknowledge, resetAll]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCampus(): CampusCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useCampus outside CampusProvider");
  return c;
}
