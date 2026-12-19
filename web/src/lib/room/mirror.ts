import { ASKA_UPDATES_KEY } from "../aska.ts";
import { CONNECTIONS_KEY } from "../connectors/connections.ts";
import { DEMO_NAME } from "../data/academics.ts";
import { DECISIONS_KEY } from "../events/types.ts";
import { NOTIF_KEY } from "../notifications.ts";
import { REPLACEMENTS_KEY, REPLACEMENT_ANSWERS_KEY } from "../replacement/types.ts";
import { DEMO_FOLLOWUP_KEY } from "../sync/assignment-followup.ts";
import { SYNC_KEY } from "../sync/store.ts";
import { CUSTOM_MAIL_KEY, MAIL_READ_KEY, SCENARIO_KEY } from "../world/storage.ts";

/**
 * Phone remote control for the demo. Two devices join one room: the laptop as the student screen (Compass) and a phone
 * as the console. Saved keys are copied between them through the room, so existing readers keep reading local storage.
 * Design: docs/superpowers/specs/2026-12-03-remote-demo-control-design.md
 */

export type Role = "console" | "student";
export type SavedRoom = { room: string; role: Role };

/** Which room this device is in. Never synced. */
export const ROOM_KEY = "compass:room:v1";
/** On the console, the laptop's student state lands here, because this device's own AppProvider owns `xmum-compass:v1`. */
export const ROOM_STUDENT_KEY = "compass:room-student:v1";
export const STUDENT_STATE_KEY = "xmum-compass:v1";
export const MAX_VALUE = 65536;

// Connections, sync results and notifications are written by Compass and read by the console's Proactive Agent walkthrough,
// which stays disabled ("Connect and sync first") unless the phone can see them. The follow-up trigger goes the other way.
const STUDENT_OWNED = [STUDENT_STATE_KEY, REPLACEMENT_ANSWERS_KEY, CONNECTIONS_KEY, SYNC_KEY, NOTIF_KEY];
export const SYNCED_KEYS = [SCENARIO_KEY, CUSTOM_MAIL_KEY, ASKA_UPDATES_KEY, MAIL_READ_KEY, DECISIONS_KEY, REPLACEMENTS_KEY, DEMO_FOLLOWUP_KEY, ...STUDENT_OWNED];
export const ownerOf = (key: string): Role => (STUDENT_OWNED.includes(key) ? "student" : "console");
const localKey = (key: string, role: Role) => (role === "console" && key === STUDENT_STATE_KEY ? ROOM_STUDENT_KEY : key);

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const isRoomCode = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{8,32}$/.test(v);
export function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const store = (): StorageLike | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };

export function readRoom(storage: StorageLike | null = store()): SavedRoom | null {
  try {
    const v = JSON.parse(storage?.getItem(ROOM_KEY) ?? "null") as Partial<SavedRoom> | null;
    return v && isRoomCode(v.room) && (v.role === "console" || v.role === "student") ? { room: v.room, role: v.role } : null;
  } catch { return null; }
}

/** Where a console page should read the student's saved state on this device. */
export const studentStateKey = (storage: StorageLike | null = store()): string => (readRoom(storage)?.role === "console" ? ROOM_STUDENT_KEY : STUDENT_STATE_KEY);

/** Swaps a typed visitor name for the demo name in every string value, so a real name never leaves the laptop. */
export function redactName(text: string, name: string | null): string {
  if (!name || name === DEMO_NAME) return text;
  const first = name.split(" ")[0];
  const firstRe = first.length > 1 ? new RegExp(`\\b${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g") : null;
  const swap = (s: string) => { const out = s.split(name).join(DEMO_NAME); return firstRe ? out.replace(firstRe, DEMO_NAME.split(" ")[0]) : out; };
  const walk = (v: unknown): unknown =>
    typeof v === "string" ? swap(v)
      : Array.isArray(v) ? v.map(walk)
        : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
          : v;
  try { return JSON.stringify(walk(JSON.parse(text))); } catch { return swap(text); }
}

/**
 * Copies synced keys between local storage and the room. `push` sends one key; null means removed.
 * Start rules: the laptop's student data is the truth for its own keys, the room is the truth for everything else.
 */
export function createMirror(opts: { role: Role; storage: StorageLike; push: (key: string, value: string | null) => void; studentName: () => string | null; announce: () => void }) {
  const { role, storage, push } = opts;
  const last = new Map<string, string | null>();
  let ready = false;
  const read = (key: string) => { try { return storage.getItem(localKey(key, role)); } catch { return null; } };
  const write = (key: string, value: string | null): boolean => {
    if (!SYNCED_KEYS.includes(key) || (value !== null && (typeof value !== "string" || value.length > MAX_VALUE))) return false;
    if (role === "student" && ownerOf(key) === "student") return false; // the laptop never takes its own data from the room
    last.set(key, value);
    if (read(key) === value) return false;
    try { if (value === null) storage.removeItem(localKey(key, role)); else storage.setItem(localKey(key, role), value); } catch { return false; }
    return true;
  };

  return {
    /** First pull of the room's rows, keyed by saved key. Missing rows count as removed. */
    start(rows: Record<string, string | null>) {
      let changed = false;
      for (const key of SYNCED_KEYS) {
        if (role === "student" && ownerOf(key) === "student") continue; // pushed by scan below
        changed = write(key, rows[key] ?? null) || changed;
        last.set(key, read(key));
      }
      ready = true;
      if (changed) opts.announce();
      this.scan();
    },
    /** A row another device wrote. */
    remote(key: string, value: string | null) {
      if (ready && write(key, value)) opts.announce();
    },
    /** Pushes every synced key that changed here since it was last pushed or applied. */
    scan() {
      if (!ready) return;
      for (const key of SYNCED_KEYS) {
        if (role === "console" && ownerOf(key) === "student") continue; // only the laptop writes student-owned keys to the room
        const now = read(key);
        if (last.has(key) && last.get(key) === now) continue;
        last.set(key, now);
        push(key, now !== null && key === STUDENT_STATE_KEY ? redactName(now, opts.studentName()) : now);
      }
    },
  };
}
