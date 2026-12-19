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
    let started = false;
    let pulling = false;
    const pull = async () => {
      if (stopped || pulling) return;
      pulling = true;
      try {
        const { data, error } = await sb.from(TABLE).select("key,value,updated_by").eq("room", room);
        if (stopped) return;
        if (error) { onStatus("offline"); return; }
        if (!started) {
          started = true;
          mirror.start(Object.fromEntries(data.map((r) => [r.key, r.value])));
        } else {
          for (const r of data) {
            if (r.updated_by !== me) mirror.remote(r.key, r.value ?? null);
          }
        }
        onStatus("live");
      } catch {
        if (!stopped) onStatus("offline");
      } finally {
        pulling = false;
      }
    };
    const channel = sb.channel(`room:${room}`)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE, filter: `room=eq.${room}` }, (payload) => {
        const row = payload.new as { key?: string; value?: string | null; updated_by?: string } | undefined;
        if (row?.key && row.updated_by !== me) mirror.remote(row.key, row.value ?? null);
      })
      .subscribe((status) => {
        if (stopped) return;
        if (status === "SUBSCRIBED") void pull();
      });
    void pull();
    const scan = () => mirror.scan();
    const onVisible = () => { if (document.visibilityState === "visible") void pull(); };
    const onOnline = () => void pull();
    window.addEventListener(SCENARIO_CHANGED, scan);
    window.addEventListener("storage", scan);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const timer = setInterval(scan, 500); // some writers, such as the student state, save without an event
    const pollTimer = setInterval(() => { if (document.visibilityState === "visible") void pull(); }, 2000);
    cleanup = () => {
      clearInterval(timer);
      clearInterval(pollTimer);
      window.removeEventListener(SCENARIO_CHANGED, scan);
      window.removeEventListener("storage", scan);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      void sb.removeChannel(channel);
    };
  })().catch(() => onStatus("offline"));
  return () => { stopped = true; cleanup(); };
}
