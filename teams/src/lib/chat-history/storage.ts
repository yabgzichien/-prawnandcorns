import { STUDENT } from "../data/academics.ts";
import { pruneConversations, sanitizeConversationRecord } from "./helpers.ts";
import {
  CONVERSATION_SCHEMA_VERSION,
  MAX_CONVERSATIONS_PER_PROFILE,
  MAX_FALLBACK_BYTES,
  MAX_FALLBACK_CONVERSATIONS,
  type ChatHistoryLoadResult,
  type ConversationRecord,
} from "./types.ts";

export const IDB_NAME = "xmum-compass-chats";
export const IDB_STORE = "conversations";
export const LS_CHATS_KEY = "xmum-compass:chats:v1";
export const LS_META_KEY = "xmum-compass:chat-meta:v1";

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type AssistantLayoutMode = "side" | "fullscreen";

type MetaState = {
  version: number;
  profileId: string;
  activeId: string | null;
  layoutMode?: AssistantLayoutMode;
};

function defaultLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

function readLocalMetaObject(ls: StorageLike | null, profileId: string): MetaState | null {
  if (!ls) return null;
  try {
    const raw = ls.getItem(LS_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    if (parsed.profileId !== profileId) return null;
    return {
      version: CONVERSATION_SCHEMA_VERSION,
      profileId,
      activeId: typeof parsed.activeId === "string" && parsed.activeId.trim() ? parsed.activeId : null,
      layoutMode: parsed.layoutMode === "fullscreen" ? "fullscreen" : "side",
    };
  } catch {
    return null;
  }
}

function readLocalMeta(ls: StorageLike | null, profileId: string): string | null {
  return readLocalMetaObject(ls, profileId)?.activeId ?? null;
}

function writeLocalMeta(
  ls: StorageLike | null,
  profileId: string,
  patch: { activeId?: string | null; layoutMode?: AssistantLayoutMode },
): void {
  if (!ls) return;
  try {
    const prev = readLocalMetaObject(ls, profileId);
    const meta: MetaState = {
      version: CONVERSATION_SCHEMA_VERSION,
      profileId,
      activeId: patch.activeId !== undefined ? patch.activeId : (prev?.activeId ?? null),
      layoutMode: patch.layoutMode ?? prev?.layoutMode ?? "side",
    };
    ls.setItem(LS_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage write failures on meta pointer.
  }
}

export interface ChatHistoryBackendAdapter {
  idbReadAll?: (profileId: string) => Promise<unknown[]>;
  idbPut?: (record: ConversationRecord) => Promise<void>;
  idbDelete?: (id: string) => Promise<void>;
  idbClearProfile?: (profileId: string) => Promise<void>;
  getLocalStorage?: () => StorageLike | null;
}

function openCompassDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        const store = db.createObjectStore(IDB_STORE, { keyPath: "id" });
        store.createIndex("profileId", "profileId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB open failed"));
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

async function defaultIdbReadAll(profileId: string): Promise<unknown[]> {
  const db = await openCompassDb();
  try {
    return await new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const store = tx.objectStore(IDB_STORE);
      const req = store.indexNames.contains("profileId")
        ? store.index("profileId").getAll(IDBKeyRange.only(profileId))
        : store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}

async function defaultIdbPut(record: ConversationRecord): Promise<void> {
  const db = await openCompassDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  } finally {
    db.close();
  }
}

async function defaultIdbDelete(id: string): Promise<void> {
  const db = await openCompassDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB delete failed"));
    });
  } finally {
    db.close();
  }
}

async function defaultIdbClearProfile(profileId: string): Promise<void> {
  const db = await openCompassDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as { profileId?: string } | undefined;
        if (val?.profileId === profileId) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB clear failed"));
    });
  } finally {
    db.close();
  }
}

function readLocalFallback(
  ls: StorageLike | null,
  profileId: string,
): { list: ConversationRecord[]; corrupted: boolean; readable: boolean } {
  if (!ls) return { list: [], corrupted: false, readable: false };
  try {
    const raw = ls.getItem(LS_CHATS_KEY);
    if (!raw) return { list: [], corrupted: false, readable: true };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { list: [], corrupted: true, readable: true };
    }
    const envelope = parsed as { profileId?: unknown; conversations?: unknown };
    if (envelope.profileId !== profileId) {
      return { list: [], corrupted: false, readable: true };
    }
    if (!Array.isArray(envelope.conversations)) {
      return { list: [], corrupted: true, readable: true };
    }
    let corrupted = false;
    const valid: ConversationRecord[] = [];
    for (const item of envelope.conversations) {
      const clean = sanitizeConversationRecord(item, profileId);
      if (clean) valid.push(clean);
      else corrupted = true;
    }
    return { list: pruneConversations(valid, MAX_FALLBACK_CONVERSATIONS), corrupted, readable: true };
  } catch {
    return { list: [], corrupted: true, readable: true };
  }
}

function writeLocalFallback(
  ls: StorageLike | null,
  profileId: string,
  list: readonly ConversationRecord[],
): boolean {
  if (!ls) return false;
  let bounded = pruneConversations(list, MAX_FALLBACK_CONVERSATIONS);
  while (bounded.length >= 0) {
    const payload = JSON.stringify({
      version: CONVERSATION_SCHEMA_VERSION,
      profileId,
      conversations: bounded,
    });
    if (payload.length <= MAX_FALLBACK_BYTES || bounded.length === 0) {
      try {
        ls.setItem(LS_CHATS_KEY, payload);
        return true;
      } catch {
        if (bounded.length === 0) return false;
      }
    }
    bounded = bounded.slice(0, Math.max(0, bounded.length - 1));
  }
  return false;
}

export function createChatHistoryStore(adapters: ChatHistoryBackendAdapter = {}) {
  const idbReadAll = adapters.idbReadAll ?? defaultIdbReadAll;
  const idbPut = adapters.idbPut ?? defaultIdbPut;
  const idbDelete = adapters.idbDelete ?? defaultIdbDelete;
  const idbClearProfile = adapters.idbClearProfile ?? defaultIdbClearProfile;
  const getLs = adapters.getLocalStorage ?? defaultLocalStorage;

  const memoryCache = new Map<string, ConversationRecord[]>();

  return {
    getActiveId(profileId = STUDENT.id): string | null {
      return readLocalMeta(getLs(), profileId);
    },

    setActiveId(profileId = STUDENT.id, activeId: string | null): void {
      writeLocalMeta(getLs(), profileId, { activeId });
    },

    getLayoutMode(profileId = STUDENT.id): AssistantLayoutMode {
      return readLocalMetaObject(getLs(), profileId)?.layoutMode ?? "side";
    },

    setLayoutMode(profileId = STUDENT.id, layoutMode: AssistantLayoutMode): void {
      writeLocalMeta(getLs(), profileId, { layoutMode });
    },

    async loadAll(profileId = STUDENT.id): Promise<ChatHistoryLoadResult> {
      const ls = getLs();
      const activeId = readLocalMeta(ls, profileId);
      const localCheck = readLocalFallback(ls, profileId);

      try {
        const rawRows = await idbReadAll(profileId);
        let recoveredCorrupted = localCheck.corrupted;
        const valid: ConversationRecord[] = [];
        const invalidIds: string[] = [];

        for (const row of rawRows) {
          const clean = sanitizeConversationRecord(row, profileId);
          if (clean) {
            valid.push(clean);
          } else {
            recoveredCorrupted = true;
            if (row && typeof row === "object" && typeof (row as Record<string, unknown>).id === "string") {
              invalidIds.push((row as Record<string, unknown>).id as string);
            }
          }
        }

        // Remove unreadable IndexedDB records during recovery
        for (const badId of invalidIds) {
          await idbDelete(badId).catch(() => {});
        }

        // Merge any fallback entries not yet mirrored to IndexedDB (prefer fallback on equal timestamp since fallback writes synchronously)
        const byId = new Map(valid.map((c) => [c.id, c]));
        for (const fallbackItem of localCheck.list) {
          const existing = byId.get(fallbackItem.id);
          if (!existing || Date.parse(fallbackItem.updatedAt) >= Date.parse(existing.updatedAt)) {
            byId.set(fallbackItem.id, fallbackItem);
            await idbPut(fallbackItem).catch(() => {});
          }
        }

        if (localCheck.corrupted && localCheck.readable) {
          writeLocalFallback(ls, profileId, [...byId.values()]);
        }

        const pruned = pruneConversations([...byId.values()], MAX_CONVERSATIONS_PER_PROFILE);
        memoryCache.set(profileId, pruned);

        const resolvedActive = activeId && pruned.some((c) => c.id === activeId) ? activeId : pruned[0]?.id ?? null;
        return {
          conversations: pruned,
          activeId: resolvedActive,
          backend: "indexeddb",
          recoveredCorrupted,
          ...(recoveredCorrupted
            ? { warning: "Recovered from unreadable chat data. Valid conversations were kept." }
            : {}),
        };
      } catch {
        // IndexedDB unavailable or blocked; fall back to localStorage or memory
        if (localCheck.readable) {
          const pruned = pruneConversations(localCheck.list, MAX_FALLBACK_CONVERSATIONS);
          if (localCheck.corrupted) {
            writeLocalFallback(ls, profileId, pruned);
          }
          memoryCache.set(profileId, pruned);
          const resolvedActive = activeId && pruned.some((c) => c.id === activeId) ? activeId : pruned[0]?.id ?? null;
          return {
            conversations: pruned,
            activeId: resolvedActive,
            backend: "localstorage",
            recoveredCorrupted: localCheck.corrupted,
            ...(localCheck.corrupted
              ? { warning: "Recovered from corrupted chat backup in browser storage." }
              : {}),
          };
        }

        const inMem = memoryCache.get(profileId) ?? [];
        const resolvedActive = activeId && inMem.some((c) => c.id === activeId) ? activeId : inMem[0]?.id ?? null;
        return {
          conversations: inMem,
          activeId: resolvedActive,
          backend: "memory",
          recoveredCorrupted: false,
          warning: "Browser storage is blocked or unavailable. Conversations are kept in memory for this session only.",
        };
      }
    },

    async saveConversation(
      conv: ConversationRecord,
    ): Promise<{ ok: boolean; backend: "indexeddb" | "localstorage" | "memory"; warning?: string }> {
      if (conv.temporary) {
        return { ok: true, backend: "memory" };
      }
      const clean = sanitizeConversationRecord(conv, conv.profileId);
      if (!clean) {
        return { ok: false, backend: "memory", warning: "Invalid conversation payload was not saved." };
      }

      const ls = getLs();
      const prev = memoryCache.get(clean.profileId) ?? readLocalFallback(ls, clean.profileId).list;
      const nextAll = pruneConversations(
        [clean, ...prev.filter((c) => c.id !== clean.id)],
        MAX_CONVERSATIONS_PER_PROFILE,
      );
      const keptIds = new Set(nextAll.map((c) => c.id));
      const evictedIds = prev.filter((c) => !keptIds.has(c.id)).map((c) => c.id);
      memoryCache.set(clean.profileId, nextAll);
      const lsOk = writeLocalFallback(ls, clean.profileId, nextAll);
      let idbOk = false;
      try {
        await idbPut(clean);
        for (const id of evictedIds) {
          await idbDelete(id).catch(() => {});
        }
        idbOk = true;
      } catch {
        idbOk = false;
      }

      if (idbOk) return { ok: true, backend: "indexeddb" };
      if (lsOk) return { ok: true, backend: "localstorage" };
      return {
        ok: false,
        backend: "memory",
        warning: "Unable to persist chat history in this browser. Changes stay in memory for now.",
      };
    },

    async deleteConversation(profileId: string, id: string): Promise<{ ok: boolean }> {
      const ls = getLs();
      const prev = memoryCache.get(profileId) ?? readLocalFallback(ls, profileId).list;
      const next = prev.filter((c) => c.id !== id);
      memoryCache.set(profileId, next);

      let anyOk = false;
      try {
        await idbDelete(id);
        anyOk = true;
      } catch {
        // Ignore IDB failure and remove from fallback
      }
      if (writeLocalFallback(ls, profileId, next)) anyOk = true;
      if (readLocalMeta(ls, profileId) === id) {
        writeLocalMeta(ls, profileId, { activeId: next[0]?.id ?? null });
      }
      return { ok: anyOk };
    },

    async clearProfile(profileId = STUDENT.id): Promise<{ ok: boolean }> {
      memoryCache.delete(profileId);
      const ls = getLs();
      try {
        ls?.removeItem(LS_CHATS_KEY);
        ls?.removeItem(LS_META_KEY);
      } catch {}
      try {
        await idbClearProfile(profileId);
        return { ok: true };
      } catch {
        return { ok: Boolean(ls) };
      }
    },
  };
}

export const chatHistoryStore = createChatHistoryStore();
