import type { MailTask } from "./mail-task.ts";
import type { WorkspaceTask } from "./workspace-task.ts";
import { DORM_KINDS, DORM_KIND_LABEL, type AskaDraft } from "./aska.ts";
import { ROOM_BY_CODE, PLACE_BY_ID } from "./data/campus.ts";
import { LIBRARY_ROOM_BY_ID } from "./library/rooms.ts";
import { isDate, SLOTS } from "./library/policy.ts";
import type { RoomOption } from "./library/search.ts";
import { resolveTicketLocation } from "./communication.ts";

export type CampusTask = MailTask | WorkspaceTask;
export const TASK_STORAGE_KEY = "compass:tasks:v2";
const LEGACY_MAIL = "compass:mail-tasks:v1";
const LEGACY_WORKSPACE = "compass:workspace-tasks:v1";
const MAX_TASKS = 24;
const tasks = new Map<string, CampusTask>();
const temporary = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: readonly CampusTask[] = [];
let restored = false;
const bounded = (x: unknown, length: number): x is string => typeof x === "string" && x.length <= length;
function object(x: unknown): Record<string, unknown> | null {
  return x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null;
}
export function validDestination(value: unknown): value is string {
  return typeof value === "string" && (Object.hasOwn(ROOM_BY_CODE, value) || Object.hasOwn(PLACE_BY_ID, value));
}
export function validLibrarySelection(value: unknown): value is RoomOption {
  const v = object(value);
  return Boolean(v && typeof v.roomId === "string" && Object.hasOwn(LIBRARY_ROOM_BY_ID, v.roomId) && typeof v.date === "string" && isDate(v.date) && typeof v.slot === "number" && Number.isInteger(v.slot) && v.slot >= 0 && v.slot < SLOTS.length);
}
export const normalizeAssignmentIds = (ids: unknown[]): string[] => [...new Set(ids.filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(id)))].slice(0, 60);
export const normalizeDay = (day: unknown): number | null => typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 4 ? day : null;
export function normalizeDraft(d: AskaDraft): AskaDraft {
  return { ...d, block: d.block.trim().toUpperCase(), room: d.room.trim().toUpperCase(), path: "Operation and Maintenance Office > Hostel maintenance > " + DORM_KIND_LABEL[d.kind], description: resolveTicketLocation(d.description, d.block, d.room) };
}
export function decodeTask(value: unknown, legacyMail = false): CampusTask | null {
  const t = object(value);
  if (!t || !bounded(t.id, 36) || !/^[a-f0-9-]{36}$/.test(t.id) || !bounded(t.conversationId, 100) || !t.conversationId || typeof t.revision !== "number" || !Number.isSafeInteger(t.revision) || t.revision < 0) return null;
  const base = { id: t.id, conversationId: t.conversationId, revision: t.revision };
  const kind = legacyMail ? "email" : t.kind;
  switch (kind) {
    case "email": {
      const d = object(t.draft), to = object(d?.to);
      if (!d || !to || !bounded(t.need, 3000) || !bounded(to.id, 100) || !bounded(to.name, 200) || !bounded(to.email, 320) || !bounded(d.subject, 240) || !bounded(d.body, 5000) || (d.tone !== "formal" && d.tone !== "brief")) return null;
      // Only known fields cross the persistence boundary.
      const recipient = { id: to.id, name: to.name, email: to.email, handles: bounded(to.handles, 500) ? to.handles : "", keywords: Array.isArray(to.keywords) ? to.keywords.filter((k): k is string => bounded(k, 100)).slice(0, 50) : [] };
      return { ...base, kind: "email", need: t.need, draft: { to: recipient, subject: d.subject, body: d.body, tone: d.tone }, proposal: null };
    }
    case "library": return t.selection === null || validLibrarySelection(t.selection) ? { ...base, kind, selection: t.selection === null ? null : { roomId: t.selection.roomId, date: t.selection.date, slot: t.selection.slot }, mine: t.mine === true, ...(typeof t.browseDate === "string" && isDate(t.browseDate) ? { browseDate: t.browseDate } : {}) } : null;
    case "finance": return { ...base, kind };
    case "assignments": return Array.isArray(t.assignmentIds) ? { ...base, kind, assignmentIds: normalizeAssignmentIds(t.assignmentIds), ...(t.showAll === true ? { showAll: true } : {}), ...(t.filter === "open" || t.filter === "done" || t.filter === "all" ? { filter: t.filter } : {}) } : null;
    case "timetable": return { ...base, kind, day: normalizeDay(t.day) };
    case "map": return (t.destination === null || validDestination(t.destination)) ? { ...base, kind, destination: t.destination } : null;
    case "aska": {
      const d = object(t.draft);
      if (!d || !DORM_KINDS.some(k => k === d.kind) || !bounded(d.block, 4) || !bounded(d.room, 6) || !bounded(d.title, 100) || !bounded(d.description, 900) || typeof d.urgent !== "boolean") return null;
      const draft = normalizeDraft({ kind: d.kind as AskaDraft["kind"], block: d.block, room: d.room, title: d.title, description: d.description, urgent: d.urgent, path: "" });
      return { ...base, kind, draft, proposal: null, submittedId: typeof t.submittedId === "string" && /^T-\d{4,6}$/.test(t.submittedId) ? t.submittedId : null };
    }
    default: return null;
  }
}

type StoragePort = Pick<Storage, "getItem" | "setItem" | "removeItem">;
function readArray(storage: StoragePort, key: string): unknown[] {
  try { const value: unknown = JSON.parse(storage.getItem(key) ?? "[]"); return Array.isArray(value) ? value : []; } catch { return []; }
}
export function readTaskSnapshot(storage: StoragePort): CampusTask[] {
  const out = new Map<string, CampusTask>();
  // Current records win if interrupted migration left legacy keys behind.
  for (const [key, legacy, limit] of [[LEGACY_MAIL, true, 12], [LEGACY_WORKSPACE, false, 12], [TASK_STORAGE_KEY, false, MAX_TASKS]] as const) {
    for (const raw of readArray(storage, key).slice(-limit)) {
      const task = decodeTask(raw, legacy);
      if (task) { out.delete(task.id); out.set(task.id, task); }
    }
  }
  return [...out.values()].slice(-MAX_TASKS);
}
function persist() {
  if (typeof window === "undefined") return;
  try {
    const storage = window.sessionStorage;
    const safe = [...tasks.values()].filter(t => !temporary.has(t.conversationId)).map(t => decodeTask(t)).filter(Boolean);
    storage.setItem(TASK_STORAGE_KEY, JSON.stringify(safe));
    // Never erase the old snapshot if the new write failed.
    storage.removeItem(LEGACY_MAIL); storage.removeItem(LEGACY_WORKSPACE);
  } catch {}
}
function restore() {
  if (restored || typeof window === "undefined") return;
  restored = true;
  try {
    for (const t of readTaskSnapshot(window.sessionStorage)) tasks.set(t.id, t);
    snapshot = [...tasks.values()].reverse();
    persist();
  } catch {}
}
function notify() {
  snapshot = [...tasks.values()].reverse();
  persist();
  listeners.forEach(l => l());
}
export function subscribeTasks(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function getTaskSnapshot(): readonly CampusTask[] { restore(); return snapshot; }
const EMPTY: readonly CampusTask[] = [];
export function serverTaskSnapshot(): readonly CampusTask[] { return EMPTY; }
export function getTask(id: string | null): CampusTask | null { restore(); return id ? tasks.get(id) ?? null : null; }
export function putTask(task: CampusTask) {
  restore();
  tasks.delete(task.id);
  tasks.set(task.id, task);
  while (tasks.size > MAX_TASKS) tasks.delete(tasks.keys().next().value!);
  notify();
}
export function removeTasks(predicate: (task: CampusTask) => boolean) {
  restore();
  for (const [id, task] of tasks) if (predicate(task)) tasks.delete(id);
  notify();
}
export function markTemporaryTaskConversation(id: string) {
  if (temporary.has(id)) return;
  temporary.add(id);
  persist();
}
export function deleteConversationTasks(id: string) { removeTasks(t => t.conversationId === id); temporary.delete(id); }
export function taskHref(t: CampusTask) { return (t.kind === "email" ? "/mail" : "/workspace") + "?task=" + encodeURIComponent(t.id); }
export function taskLabel(t: CampusTask): string {
  switch (t.kind) {
    case "email": return t.draft.subject || "Email draft";
    case "aska": return t.draft.title || "AskA ticket";
    case "assignments": return "Assignments";
    case "timetable": return "Timetable";
    case "map": return t.destination ? "Campus map: " + t.destination : "Campus map";
    case "library": return t.selection ? "Library: " + t.selection.roomId : "Library rooms";
    case "finance": return "Finance";
  }
}
