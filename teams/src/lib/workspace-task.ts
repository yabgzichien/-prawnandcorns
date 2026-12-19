import { getTask, putTask, removeTasks, subscribeTasks, normalizeDraft, normalizeAssignmentIds, normalizeDay, validDestination, validLibrarySelection } from "./task-store.ts";
export { validDestination, validLibrarySelection } from "./task-store.ts";
import { type AskaDraft } from "./aska.ts";
import { COURSE_BY_ID, type Assignment, type ClassSession } from "./data/academics.ts";
import { ROOM_BY_CODE, PLACE_BY_ID } from "./data/campus.ts";
import { LIBRARY_ROOM_BY_ID, whereIs } from "./library/rooms.ts";
import { SLOTS, isDate } from "./library/policy.ts";
import type { RoomOption } from "./library/search.ts";
import { reviewTicketMessage } from "./communication.ts";

type Base = { id: string; conversationId: string; revision: number };
export type RepairTask = Base & { kind: "aska"; draft: AskaDraft; proposal: { title: string; description: string; basedOn: number } | null; submittedId: string | null };
export type FinanceTask = Base & { kind: "finance" };
export type AssignmentFilter = "open" | "done" | "all";
export type AcademicTask = Base & ({ kind: "assignments"; assignmentIds: string[]; showAll?: boolean; filter?: AssignmentFilter } | { kind: "timetable"; day: number | null });
export type MapTask = Base & { kind: "map"; destination: string | null };
export type LibraryTask = Base & { kind: "library"; selection: RoomOption | null; mine: boolean; browseDate?: string };
export type WorkspaceTask = RepairTask | FinanceTask | AcademicTask | MapTask | LibraryTask;
export type WorkspaceInput = { kind: "aska"; draft: AskaDraft } | { kind: "finance" } | { kind: "assignments"; assignmentIds: string[] } | { kind: "timetable"; day: number | null } | { kind: "map"; destination: string | null } | { kind: "library"; selection: RoomOption | null; mine?: boolean };

export const subscribeWorkspaceTasks = subscribeTasks;
export function getWorkspaceTask(id: string | null): WorkspaceTask | null { const task = getTask(id); return task && task.kind !== "email" ? task : null; }
export function createWorkspaceTask(conversationId: string, input: WorkspaceInput): WorkspaceTask {
  const base = { id: globalThis.crypto.randomUUID(), conversationId, revision: 0 };
  let task: WorkspaceTask;
  switch (input.kind) {
    case "aska": task = { ...base, kind: "aska", draft: normalizeDraft(input.draft), proposal: null, submittedId: null }; break;
    case "library":
      if (input.selection !== null && !validLibrarySelection(input.selection)) throw new Error("Invalid library selection");
      task = { ...base, kind: "library", selection: input.selection ? { ...input.selection } : null, mine: input.mine === true }; break;
    case "finance": task = { ...base, kind: "finance" }; break;
    case "assignments": task = { ...base, kind: "assignments", assignmentIds: normalizeAssignmentIds(input.assignmentIds) }; break;
    case "timetable": task = { ...base, kind: "timetable", day: normalizeDay(input.day) }; break;
    case "map":
      if (input.destination !== null && !validDestination(input.destination)) throw new Error("Unknown campus destination");
      task = { ...base, kind: "map", destination: input.destination }; break;
  }
  putTask(task);
  return task;
}
export type WorkspaceContextUpdate =
  | { kind: "timetable"; day: number | null }
  | { kind: "assignments"; showAll: boolean; filter: AssignmentFilter }
  | { kind: "map"; destination: string | null }
  | { kind: "library"; selection: RoomOption | null; mine: boolean; browseDate?: string };

export function updateWorkspaceContext(id: string, change: WorkspaceContextUpdate): boolean {
  const task = getWorkspaceTask(id);
  if (!task || task.kind !== change.kind) return false;
  let next: WorkspaceTask;
  switch (change.kind) {
    case "timetable":
      if (change.day !== null && normalizeDay(change.day) !== change.day) return false;
      next = { ...task, kind: "timetable", day: change.day }; break;
    case "assignments":
      if (task.kind !== "assignments" || typeof change.showAll !== "boolean" || !["open", "done", "all"].includes(change.filter)) return false;
      next = { ...task, showAll: change.showAll, filter: change.filter }; break;
    case "map":
      if (change.destination !== null && !validDestination(change.destination)) return false;
      next = { ...task, kind: "map", destination: change.destination }; break;
    case "library":
      if (change.selection !== null && !validLibrarySelection(change.selection)) return false;
      if (change.browseDate !== undefined && !isDate(change.browseDate)) return false;
      next = { ...task, kind: "library", selection: change.selection ? { ...change.selection } : null, mine: change.mine, browseDate: change.browseDate }; break;
  }
  if (JSON.stringify(task) === JSON.stringify(next)) return true;
  putTask({ ...next, revision: task.revision + 1 });
  return true;
}
export function editRepairTask(id: string, patch: Partial<AskaDraft>): void {
  const t = getWorkspaceTask(id);
  if (t?.kind !== "aska" || t.submittedId) return;
  const draft = normalizeDraft({ ...t.draft, ...patch });
  if (JSON.stringify(draft) === JSON.stringify(t.draft)) return;
  putTask({ ...t, draft, revision: t.revision + 1, proposal: null });
}
export function repairIssues(d: AskaDraft): string[] {
  return [...reviewTicketMessage(d.title, d.description, d.block, d.room), ...(d.title.length > 100 || d.description.length > 900 ? ["Keep the title under 100 and description under 900 characters."] : [])];
}
export function isRepairEditRequest(prompt: string): boolean {
  return /\b(?:change|set|update|edit) (?:the )?(?:ticket title|title|description|ticket description)\b|\b(?:shorten|rewrite|rephrase|polish|refine) (?:it|this|the ticket|the description)\b|\b(?:submit|send) (?:it|this|the ticket|now)\b|\bmake (?:it|this|the ticket) (?:shorter|more concise)\b/i.test(prompt);
}
export function proposeRepairEdit(id: string, conversationId: string, prompt: string): string {
  const t = getWorkspaceTask(id);
  if (t?.kind !== "aska" || t.conversationId !== conversationId) return "Return to the conversation that opened this ticket. Nothing was changed.";
  if (t.submittedId) return "This ticket has already been saved in the demo. Start a new request to report another issue.";
  if (/^\s*(?:please\s+)?(?:submit|send)\b/i.test(prompt)) return "Review the ticket and press Submit ticket yourself. Nothing was submitted.";
  const title = prompt.match(/^\s*(?:please\s+)?(?:change|set|update|edit) (?:the )?(?:ticket )?title to[:\s]+(.+?)\s*$/i)?.[1] ?? t.draft.title;
  const shorter = /\b(shorter|shorten|more concise)\b/i.test(prompt);
  const description = shorter ? t.draft.description.replace(/\s*Thank you\.\s*$/i, "") : t.draft.description;
  if (repairIssues({ ...t.draft, title, description }).length || (title === t.draft.title && description === t.draft.description)) return "I could not prepare a safe change. Edit the ticket details directly or open Check wording. Nothing was submitted.";
  putTask({ ...t, proposal: { title, description, basedOn: t.revision } });
  return "I've prepared a ticket suggestion. Close the assistant to review and apply it. Nothing was submitted.";
}
export function applyRepairProposal(id: string, revision: number): boolean {
  const t = getWorkspaceTask(id);
  if (t?.kind !== "aska" || t.submittedId || !t.proposal || t.revision !== revision || t.proposal.basedOn !== revision || repairIssues({ ...t.draft, ...t.proposal }).length) return false;
  editRepairTask(id, { title: t.proposal.title, description: t.proposal.description });
  return true;
}
export function discardRepairProposal(id: string) {
  const t = getWorkspaceTask(id);
  if (t?.kind !== "aska" || !t.proposal) return;
  putTask({ ...t, proposal: null });
}
export function markRepairSubmitted(id: string, ticketId: string) {
  const t = getWorkspaceTask(id);
  if (t?.kind !== "aska" || t.submittedId) return;
  putTask({ ...t, submittedId: ticketId, proposal: null });
}
export function clearWorkspaceTasks() { removeTasks(t => t.kind !== "email"); }

/** Narrow read-only followups resolve against the opening conversation and current campus data. */
export function workspaceContextReply(task: WorkspaceTask | null, conversationId: string, prompt: string, data: { assignments: Assignment[]; classes: ClassSession[]; submitted?: readonly string[] }): string | null {
  if (!task || task.conversationId !== conversationId) return null;
  if (task.kind === "library") {
    if (/^(?:please\s+)?(?:book|reserve|confirm|cancel) (?:it|this|the room|the booking|now)[?!. ]*$/i.test(prompt.trim())) return "Please review and confirm the action in the library workspace. Nothing was booked or cancelled by this message.";
    if (/^(?:where is (?:this room|it)|which floor is (?:this|it)|what time is (?:this|it)|when is (?:this|it)|what room is (?:this|it))[?!. ]*$/i.test(prompt.trim())) {
      if (!task.selection) return "No room and time slot is selected in this workspace" + (task.browseDate ? " for " + task.browseDate : "") + ". Choose a room to review its details.";
      const { roomId, date, slot } = task.selection;
      return "The currently selected room is " + roomId + ", A3 Library, " + whereIs(LIBRARY_ROOM_BY_ID[roomId]) + ", " + date + " from " + SLOTS[slot].start + " to " + SLOTS[slot].end + ". This is the selected slot, not a booking confirmation.";
    }
  }
  if (task.kind === "map" && /^(?:where is (?:this room|this place|this destination|it)|which (?:floor|building) is (?:this|it)(?: on| in)?|what (?:floor|building) is (?:this|it)(?: on| in)?)[?!. ]*$/i.test(prompt.trim())) {
    if (!task.destination) return "No campus destination is selected. Choose a building or room on the map first.";
    const r = ROOM_BY_CODE[task.destination];
    const p = PLACE_BY_ID[r?.place ?? task.destination];
    return r ? r.code + " is in " + p.name + ", " + r.floor + "." : p.name + " is the selected campus destination.";
  }
  if (task.kind === "assignments" && /^(?:which assignments are these|what are these assignments|how many assignments are these|which assignments did you find)[?!. ]*$/i.test(prompt.trim())) {
    const filter = task.filter ?? (task.assignmentIds.length ? "all" : "open");
    const items = data.assignments.filter(a => {
      if (!task.showAll && task.assignmentIds.length && !task.assignmentIds.includes(a.id)) return false;
      const done = a.status === "submitted" || data.submitted?.includes(a.id);
      return filter === "all" || (filter === "done" ? done : !done);
    });
    return items.length ? "The current view shows " + items.length + " assignment" + (items.length === 1 ? "" : "s") + ": " + items.map(a => a.title + " (" + (COURSE_BY_ID[a.courseId]?.code ?? a.courseId) + ")").join("; ") + "." : "No assignments match the current view.";
  }
  if (task.kind === "timetable" && /^(?:what day is this|which day is this|what classes are on this day)[?!. ]*$/i.test(prompt.trim())) {
    if (task.day === null) return "The current view is the weekly timetable.";
    const day = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"][task.day];
    const items = data.classes.filter(c => c.day === task.day);
    return "The timetable is showing " + day + ". " + (items.length ? items.map(c => (COURSE_BY_ID[c.courseId]?.code ?? c.courseId) + " at " + c.start + (c.status === "cancelled" ? " (cancelled)" : " in " + c.room)).join("; ") + "." : "No classes in the current demo timetable.");
  }
  return null;
}
