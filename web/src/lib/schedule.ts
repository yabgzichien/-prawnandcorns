import { CLASSES, sessionDate, type ClassSession } from "./data/academics.ts";
import { DEMO_NOW, WEEK_START } from "./time.ts";

export const TODAY_IDX = Math.floor((DEMO_NOW.getTime() - WEEK_START.getTime()) / 86400000);

// Only project unchanged weekly classes. A one-off exception is not a recurring class.
export function nextWeek(classes: readonly ClassSession[]) {
  return classes.filter(c => c.status === "normal").map(c => ({ ...c, id: "weekly-" + c.id, day: c.day + 7 }));
}

export const classesOn = (day: number, classes: readonly ClassSession[] = CLASSES) => (day >= 7 ? nextWeek(classes) : classes).filter((c) => c.day === day).sort((a, b) => a.start.localeCompare(b.start));

export function upcomingClasses(from: Date = DEMO_NOW, classes: readonly ClassSession[] = CLASSES): ClassSession[] {
  return [...classes, ...nextWeek(classes)].filter((c) => c.status !== "cancelled" && sessionDate(c).end > from).sort((a, b) => sessionDate(a).start.getTime() - sessionDate(b).start.getTime());
}

export const statusText = (c: ClassSession) =>
  c.status === "cancelled" ? "Cancelled" : c.status === "room-changed" ? "Room changed" : c.status === "makeup" ? (c.replacementId ? "Replacement class" : "Make-up class") : "";
