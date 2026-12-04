import type { AskaTicket, AskaUpdates } from "./aska.ts";
import { decisionStamp, eventStatusOf } from "./events/decisions.ts";
import type { Decisions, EventApplication } from "./events/types.ts";
import type { ReplacementAnswers, ReplacementRequest } from "./replacement/types.ts";
import { describeChange } from "./sync/describe.ts";
import type { Change } from "./sync/types.ts";
import { dateShort, dayShort, timeOf } from "./time.ts";
import { SYSTEM_SHORT } from "./world/types.ts";

export const NOTIF_KEY = "compass:notifications:v1";
export const NOTIF_CAP = 50;

export type NotifIcon = "ticket" | "technician" | "resolved" | "class" | "deadline" | "fee" | "mail" | "notice" | "event" | "replacement";
export type Notification = {
  /** Stable for what happened, so one event is one row however often the stores change. */
  key: string;
  icon: NotifIcon;
  source: string;
  text: string;
  at: string;
  href: string;
  /** Still waiting for the student, so it stays in "Needs your action" until it is dealt with. */
  action: boolean;
  /** Opens the assistant's review instead of a page. */
  review: boolean;
  /** Links a follow-up to the original assignment change. */
  assignmentChangeId?: string;
  watchAssignmentId?: string;
};
/** When Compass first saw each notification and whether the student has opened the list since. Per browser. */
export type NotifStore = Record<string, { at: string; read?: true }>;

export type NotifInput = {
  changes: readonly Change[];
  acknowledged: readonly string[];
  tickets: readonly AskaTicket[];
  askaUpdates: AskaUpdates;
  replacements: readonly ReplacementRequest[];
  answers: ReplacementAnswers;
  applications: readonly EventApplication[];
  decisions: Decisions;
  store: NotifStore;
  now: string;
  /** Wording for a replacement class, shared with the banner. */
  replacementText: (r: ReplacementRequest) => string;
  followUps?: readonly Notification[];
};

const CHANGE_ICON = { class: "class", deadline: "deadline", fee: "fee", notice: "notice", event: "event" } as const;
const CHANGE_HREF = { class: "/hub?section=timetable", deadline: "/assignments", fee: "/finance", notice: "/mail", event: "/hub?section=events" } as const;
const validIso = (s: string | undefined, fallback: string) => (s && Number.isFinite(Date.parse(s)) ? s : fallback);

/** Everything the student has been told, built from the stores that already hold it. Newest first. */
export function buildNotifications(i: NotifInput): Notification[] {
  const out: Notification[] = [...(i.followUps ?? [])];
  const seen = (key: string) => i.store[key]?.at ?? i.now;

  for (const c of i.changes) {
    const key = `chg:${c.id}`;
    const mail = c.item.kind === "notice" && c.item.source === "mail";
    out.push({
      key, icon: mail ? "mail" : CHANGE_ICON[c.item.kind], source: SYSTEM_SHORT[c.system],
      text: describeChange(c).replace(/\s*\(source: [^)]+\)$/, ""), at: seen(key),
      href: mail ? "/mail" : CHANGE_HREF[c.item.kind], action: !i.acknowledged.includes(c.id), review: !i.acknowledged.includes(c.id),
    });
  }

  for (const t of i.tickets) {
    const u = i.askaUpdates[t.id];
    if (!u || u.status === "Submitted") continue;
    const key = `aska:${t.id}:${u.status}`;
    const visit = u.visit ? ` ${dayShort(new Date(u.visit.start))} ${dateShort(new Date(u.visit.start))}, ${timeOf(new Date(u.visit.start))} to ${timeOf(new Date(u.visit.end))}` : "";
    const line = u.status === "Technician scheduled" ? `Technician scheduled${visit ? `:${visit}` : ""}.` : `Now ${u.status.toLowerCase()}.`;
    out.push({
      key, icon: u.status === "Technician scheduled" ? "technician" : u.status === "Resolved" ? "resolved" : "ticket", source: "AskA help desk",
      // shortcut: only a ticket's latest status is kept (the console stores one), so older statuses are not listed, upgrade if the console starts keeping a history.
      text: `${t.title}. ${line}${u.note ? ` ${u.note}` : ""}`, at: seen(key), href: "/hub?section=helpdesk", action: false, review: false,
    });
  }

  for (const r of i.replacements) {
    out.push({
      key: `rpl:${r.id}:${r.stamp}`, icon: "replacement", source: "Class replacement", text: i.replacementText(r), at: validIso(r.updatedAt, i.now),
      href: "/hub?section=timetable", action: r.status === "asking" && i.answers[r.id]?.stamp !== r.stamp, review: false,
    });
  }

  for (const app of i.applications) {
    const stamp = decisionStamp(app, i.decisions);
    if (!stamp) continue;
    out.push({
      key: `eca:${app.id}:${stamp}`, icon: "event", source: "ECA office", text: `The ECA office answered ${app.name}: ${eventStatusOf(app, i.decisions)}.`,
      at: validIso(i.decisions[app.id]?.sentAt, i.now), href: "/hub?section=events", action: false, review: false,
    });
  }

  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, NOTIF_CAP);
}

/** "Just now", "50m ago", "00:27", "Yesterday, 20:23", "21 Nov, 09:05". */
export function relTime(iso: string, now: Date): string {
  const t = new Date(iso);
  const mins = Math.round((now.getTime() - t.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hhmm = `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()) / 86400000);
  if (days === 0) return hhmm;
  if (days === 1) return `Yesterday, ${hhmm}`;
  return `${t.getDate()} ${t.toLocaleString("en-GB", { month: "short" })}, ${hhmm}`;
}

export function parseStore(text: string): NotifStore {
  try {
    const v: unknown = JSON.parse(text);
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: NotifStore = {};
    for (const [k, e] of Object.entries(v as Record<string, unknown>).slice(-300)) {
      const r = e as { at?: unknown; read?: unknown } | null;
      if (r && typeof r.at === "string") out[k] = r.read === true ? { at: r.at, read: true } : { at: r.at };
    }
    return out;
  } catch { return {}; }
}
