"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ROOM_CHANGED, ROOMS_ENABLED, saveRoom, startRoom, type RoomStatus } from "@/lib/room/connect";
import { isRoomCode, readRoom, ROOM_KEY, type Role, type SavedRoom } from "@/lib/room/mirror";

const subscribe = (fn: () => void) => {
  const onStorage = (e: StorageEvent) => { if (e.key === null || e.key === ROOM_KEY) fn(); };
  window.addEventListener(ROOM_CHANGED, fn);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(ROOM_CHANGED, fn); window.removeEventListener("storage", onStorage); };
};
const snapshot = () => { try { return localStorage.getItem(ROOM_KEY) ?? ""; } catch { return ""; } };

/** The room this device is in, if any. */
export function useSavedRoom(): SavedRoom | null {
  const text = useSyncExternalStore(subscribe, snapshot, () => "");
  return text ? readRoom() : null;
}

export const pageRole = (path: string): Role => (path.startsWith("/demo") ? "console" : "student");

const LABEL: Record<RoomStatus, string> = { connecting: "connecting", live: "live", offline: "offline, changes stay on this device" };

/** Runs the room link on pages of this device's role and shows its status. A `?room=` link joins this device. */
export function RoomLink() {
  const path = usePathname();
  const role = pageRole(path);
  const saved = useSavedRoom();
  const [state, setState] = useState<{ room: string; status: RoomStatus } | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("room");
    if (!isRoomCode(code)) return;
    url.searchParams.delete("room");
    window.history.replaceState(null, "", url);
    saveRoom({ room: code, role: pageRole(url.pathname) });
  }, []);

  const active = ROOMS_ENABLED && saved ? saved.room : null;
  const activeRole = saved?.role ?? null;
  useEffect(() => {
    if (!active || !activeRole) return;
    return startRoom(active, activeRole, (status) => setState({ room: active, status }));
  }, [active, activeRole]);

  if (!active || !activeRole) return null;
  const status: RoomStatus = state?.room === active ? state.status : "connecting";
  const dot = status === "live" ? "bg-green" : status === "offline" ? "bg-red" : "bg-orange";
  return (
    <div role="status" className={`fixed left-3 z-[80] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-[0.78rem] text-label shadow-lg ring-1 ring-black/10 lg:bottom-4 ${role === "student" ? "bottom-[calc(env(safe-area-inset-bottom)+5.5rem)]" : "bottom-[calc(env(safe-area-inset-bottom)+1rem)]"}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span className="min-w-0 truncate">{activeRole === "student" ? "Phone control" : "Laptop link"}<span className="hidden sm:inline">, room {active}</span>: {LABEL[status]}</span>
      <button type="button" onClick={() => saveRoom(null)} className="press min-h-[28px] shrink-0 rounded-full px-2 font-semibold text-accent">Leave</button>
    </div>
  );
}
