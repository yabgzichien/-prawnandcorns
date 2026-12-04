"use client";

import { readStudentName } from "../onboarding";
import { SCENARIO_CHANGED } from "../world/storage";
import { createMirror, ROOM_KEY, type Role, type SavedRoom } from "./mirror";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const TABLE = "demo_room_keys";
export const ROOM_CHANGED = "compass:room-changed";

/** Phone control is off unless both public Supabase values are set. */
export const ROOMS_ENABLED = Boolean(URL_ && KEY);

export type RoomStatus = "connecting" | "live" | "offline";

export function saveRoom(saved: SavedRoom | null) {
  try { if (saved) localStorage.setItem(ROOM_KEY, JSON.stringify(saved)); else localStorage.removeItem(ROOM_KEY); } catch {}
  window.dispatchEvent(new Event(ROOM_CHANGED));
}

/** Joins a room and keeps this device's synced keys in step with it. Returns a stop function. */
export function startRoom(room: string, role: Role, onStatus: (s: RoomStatus) => void): () => void {
  let stopped = false;
  let cleanup = () => {};
  void (async () => {
    const { createClient } = await import("@supabase/supabase-js"); // loaded only while linked
    if (stopped) return;
    const sb = createClient(URL_!, KEY!, { auth: { persistSession: false } });
    const me = crypto.randomUUID();
    const mirror = createMirror({
      role, storage: localStorage, studentName: () => readStudentName(),
      announce: () => window.dispatchEvent(new Event(SCENARIO_CHANGED)),
      push: (key, value) => {
        void sb.from(TABLE).upsert({ room, key, value, updated_by: me, updated_at: new Date().toISOString() })
          .then(({ error }) => { if (error) onStatus("offline"); });
      },
    });
    const channel = sb.channel(`room:${room}`)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE, filter: `room=eq.${room}` }, (payload) => {
        const row = payload.new as { key?: string; value?: string | null; updated_by?: string } | undefined;
        if (row?.key && row.updated_by !== me) mirror.remote(row.key, row.value ?? null);
      })
      .subscribe(async (status) => {
        if (stopped) return; // a closed earlier connection must not overwrite the label
        if (status !== "SUBSCRIBED") { onStatus("offline"); return; }
        // shortcut: a phone that changed keys while offline loses them on reconnect (the room wins); fine for a live demo
        const { data, error } = await sb.from(TABLE).select("key,value").eq("room", room);
        if (error || stopped) { onStatus("offline"); return; }
        mirror.start(Object.fromEntries(data.map((r) => [r.key, r.value])));
        onStatus("live");
      });
    const scan = () => mirror.scan();
    window.addEventListener(SCENARIO_CHANGED, scan);
    window.addEventListener("storage", scan);
    const timer = setInterval(scan, 500); // some writers, such as the student state, save without an event
    cleanup = () => {
      clearInterval(timer);
      window.removeEventListener(SCENARIO_CHANGED, scan);
      window.removeEventListener("storage", scan);
      void sb.removeChannel(channel);
    };
  })().catch(() => onStatus("offline"));
  return () => { stopped = true; cleanup(); };
}
