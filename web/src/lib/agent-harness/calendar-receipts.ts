import { eventFromDraft, LIMITS, validateDraft, type EntryDraft } from "../plans/entries.ts";
import { isMyIso, type PersonalEvent } from "../updates/types.ts";

/** Calendar create-only receipt, written in the same snapshot as the event.
 * The stored receipt records the explicit Add click, not model authorization.
 * Completion is reported only after independent storage readback.
 */
export type CalendarReceipt = Readonly<{ version: 1; actionId: string; approvedAt: number; entry: PersonalEvent }>;
export const MAX_CALENDAR_RECEIPTS = 512;
const validId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9:_-]{1,120}$/.test(id);
const validDate = (date: string) => {
  const timestamp = Date.parse(date + "T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date;
};
const entryId = (actionId: string) => `pe-agent-${actionId}`;
const signature = (entry: PersonalEvent) => JSON.stringify([entry.id, entry.title, entry.start, entry.end, entry.place ?? ""]);
const sameEntry = (a: PersonalEvent, b: PersonalEvent) => signature(a) === signature(b);
const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

function parseReceipt(raw: unknown): CalendarReceipt | null {
  if (!isRecord(raw) || raw.version !== 1 || !validId(raw.actionId) || !Number.isSafeInteger(raw.approvedAt) || Number(raw.approvedAt) < 0 || !isRecord(raw.entry)) return null;
  const e = raw.entry;
  if (e.id !== entryId(raw.actionId) || typeof e.title !== "string" || typeof e.start !== "string" || typeof e.end !== "string" || !isMyIso(e.start) || !isMyIso(e.end) || (e.place !== undefined && typeof e.place !== "string")) return null;
  const draft: EntryDraft = { kind: "event", title: e.title, date: e.start.slice(0, 10), start: e.start.slice(11, 16), end: e.end.slice(11, 16), place: e.place ?? "" };
  if (validateDraft(draft) || !validDate(draft.date) || e.start.slice(0, 10) !== e.end.slice(0, 10)) return null;
  const entry = eventFromDraft(draft, e.id);
  if (!sameEntry(entry, { id: e.id, title: e.title, start: e.start, end: e.end, ...(e.place ? { place: e.place } : {}) })) return null;
  return { version: 1, actionId: raw.actionId, approvedAt: Number(raw.approvedAt), entry };
}

/** Do not silently drop a malformed journal and replay a previously approved action. */
export function readCalendarReceipts(raw: unknown): CalendarReceipt[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_CALENDAR_RECEIPTS) return null;
  const receipts: CalendarReceipt[] = [];
  const ids = new Set<string>();
  for (const item of raw) {
    const receipt = parseReceipt(item);
    if (!receipt || ids.has(receipt.actionId)) return null;
    ids.add(receipt.actionId);
    receipts.push(receipt);
  }
  return receipts;
}

type Snapshot = { personalEvents: PersonalEvent[]; calendarReceipts: CalendarReceipt[] | null };
type StoragePort = { getItem(key: string): string | null; setItem(key: string, value: string): void };
type Result =
  | { ok: true; receipt: CalendarReceipt; personalEvents: PersonalEvent[]; calendarReceipts: CalendarReceipt[]; reused: boolean }
  | { ok: false; error: string };
const error = (message: string): Result => ({ ok: false, error: message });
const uncertain = () => error("Could not verify the calendar save. Reload before trying again.");

function readSnapshot(storage: StoragePort, key: string) {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed) || !Array.isArray(parsed.personalEvents)) return null;
  // Domain state already validates entries. Reject malformed journal and ambiguous duplicate ids.
  const events = parsed.personalEvents as PersonalEvent[];
  if (events.some(e => !e || typeof e.id !== "string" || typeof e.title !== "string" || !isMyIso(e.start) || !isMyIso(e.end) || (e.place !== undefined && typeof e.place !== "string")) || new Set(events.map(e => e.id)).size !== events.length) return null;
  const calendarReceipts = readCalendarReceipts(parsed.calendarReceipts);
  if (!calendarReceipts) return null;
  return { personalEvents: events, calendarReceipts };
}

/** One synchronous create-only operation, using the current rendered calendar as a
 * stale-state check. localStorage does not provide cross-tab CAS: this is not a
 * distributed transaction or a security boundary against malicious browser scripts.
 */
export function commitCalendarEntry(
  getStorage: () => StoragePort,
  key: string,
  expected: Snapshot,
  fullSnapshot: Record<string, unknown>,
  actionId: string,
  draft: EntryDraft,
  now = Date.now,
): Result {
  if (!validId(actionId) || draft.kind !== "event" || draft.id !== undefined) return error("This approval can only add a new calendar entry.");
  const problem = validateDraft(draft);
  if (problem) return error(problem);
  if (!validDate(draft.date)) return error("Choose a valid date.");
  const entry = eventFromDraft(draft, entryId(actionId));
  try {
    const storage = getStorage();
    const before = readSnapshot(storage, key);
    if (!before || !expected.calendarReceipts) return uncertain();
    const old = before.calendarReceipts.find(r => r.actionId === actionId);
    if (old) {
      if (!sameEntry(old.entry, entry)) return error("This proposal was already used. Ask Compass for a new one.");
      const saved = before.personalEvents.find(e => e.id === old.entry.id);
      if (!saved || !sameEntry(saved, old.entry)) return error("This entry was already saved and later changed or removed. Open your calendar instead.");
      return { ok: true, receipt: old, ...before, reused: true };
    }
    if (before.personalEvents.some(e => e.id === entry.id)) return uncertain();
    if (JSON.stringify(before.personalEvents.map(signature)) !== JSON.stringify(expected.personalEvents.map(signature)) ||
        JSON.stringify(before.calendarReceipts) !== JSON.stringify(expected.calendarReceipts)) return error("Your calendar changed. Reload and review the proposal again.");
    if (before.personalEvents.length >= LIMITS.events) return error(`Your calendar is full (${LIMITS.events} entries). Remove one first.`);
    if (before.calendarReceipts.length >= MAX_CALENDAR_RECEIPTS) return error("The demo action history is full. Start a fresh demo before adding more agent entries.");
    const approvedAt = now();
    if (!Number.isSafeInteger(approvedAt) || approvedAt < 0) return uncertain();
    const receipt: CalendarReceipt = { version: 1, actionId, approvedAt, entry };
    const personalEvents = [...before.personalEvents, entry];
    const calendarReceipts = [...before.calendarReceipts, receipt];
    let writeFailed = false;
    try {
      storage.setItem(key, JSON.stringify({ ...fullSnapshot, personalEvents, calendarReceipts }));
    } catch { writeFailed = true; }
    const after = readSnapshot(storage, key);
    const persisted = after?.calendarReceipts.find(r => r.actionId === actionId);
    const saved = after?.personalEvents.find(e => e.id === entry.id);
    if (after && persisted && saved && persisted.approvedAt === approvedAt && sameEntry(persisted.entry, entry) && sameEntry(saved, entry)) {
      return { ok: true, receipt: persisted, ...after, reused: false };
    }
    if (writeFailed && after && !persisted && !saved) return error("Unable to save in this browser. Check that site storage is enabled and space is available, then try again.");
    return uncertain();
  } catch { return uncertain(); }
}
