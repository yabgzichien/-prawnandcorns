import type { Change, Snapshot } from "./types.ts";
import { DEMO_NOW } from "../time.ts";

/** Read-only workload context, based on the latest successful Moodle snapshot. */
export function deadlineImpact(change: Change, snapshot: Snapshot | null, now = DEMO_NOW): string | null {
  if (change.type !== "added" || change.item.kind !== "deadline" || change.item.submitted || !snapshot) return null;
  const due = Date.parse(change.item.due);
  if (!Number.isFinite(due) || due <= now.getTime()) return null;
  const count = new Set(snapshot.items.filter((item) => item.kind === "deadline" && item.source === change.system && item.id !== change.itemId && !item.submitted && Date.parse(item.due) >= now.getTime() && Date.parse(item.due) <= due).map((item) => item.id)).size;
  if (!count) return null;
  return `You have ${count} other unfinished deadline${count === 1 ? "" : "s"} due by then.`;
}
