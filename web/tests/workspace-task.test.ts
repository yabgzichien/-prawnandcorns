import assert from "node:assert/strict";
import test from "node:test";
import { draftTicket } from "../src/lib/aska.ts";
import { createWorkspaceTask, getWorkspaceTask, proposeRepairEdit, editRepairTask, applyRepairProposal, repairIssues, markRepairSubmitted, clearWorkspaceTasks } from "../src/lib/workspace-task.ts";

test("repair task transfers the draft and applies only a confirmed proposal", () => {
  const draft = draftTicket("The aircon in D3-512 is leaking")!;
  const task = createWorkspaceTask("a", { kind: "aska", draft });
  assert.equal(task.kind, "aska");
  assert.deepEqual(task.draft, draft);
  assert.match(proposeRepairEdit(task.id, "a", "Change title to Air-conditioner leak"), /ticket suggestion/);
  assert.deepEqual((getWorkspaceTask(task.id) as typeof task).draft, draft);
  assert.equal(applyRepairProposal(task.id, 0), true);
  assert.equal((getWorkspaceTask(task.id) as typeof task).draft.title, "Air-conditioner leak");
});

test("repair tasks reject cross-chat edits, stale proposals, conflicting location and chat submission", () => {
  const draft = draftTicket("The aircon in D3-512 is leaking")!;
  const task = createWorkspaceTask("a", { kind: "aska", draft });
  assert.match(proposeRepairEdit(task.id, "b", "Change title to Leak"), /Return to the conversation/);
  proposeRepairEdit(task.id, "a", "Change title to Leak");
  editRepairTask(task.id, { room: "305" });
  assert.equal(applyRepairProposal(task.id, 0), false);
  const current = getWorkspaceTask(task.id);
  assert.equal(current?.kind, "aska");
  assert.ok(repairIssues(current.draft).length);
  assert.match(proposeRepairEdit(task.id, "a", "Submit it now"), /Nothing was submitted/);
  markRepairSubmitted(task.id, "T-1041");
  assert.match(proposeRepairEdit(task.id, "a", "Change title to Other"), /already been saved/);
  clearWorkspaceTasks();
  assert.equal(getWorkspaceTask(task.id), null);
});

test("finance task is a context reference, never a payment instruction", () => {
  const t = createWorkspaceTask("a", { kind: "finance" });
  assert.equal(t.kind, "finance");
  assert.equal("amount" in t, false);
  assert.equal("payment" in t, false);
});

test("academic references are bounded and campus destinations are validated", () => {
  const task = createWorkspaceTask("a", { kind: "assignments", assignmentIds: ["a1", "a1", "bad id", "a2"] });
  assert.equal(task.kind, "assignments");
  assert.deepEqual(task.assignmentIds, ["a1", "a2"]);
  const day = createWorkspaceTask("a", { kind: "timetable", day: 1 });
  assert.equal(day.kind, "timetable");
  assert.equal(day.day, 1);
  const unknownDay = createWorkspaceTask("a", { kind: "timetable", day: 6 });
  assert.equal(unknownDay.kind, "timetable");
  assert.equal(unknownDay.day, null);
  const map = createWorkspaceTask("a", { kind: "map", destination: "A3-601" });
  assert.equal(map.kind, "map");
  assert.equal(map.destination, "A3-601");
  assert.throws(() => createWorkspaceTask("a", { kind: "map", destination: "not-a-place" }), /Unknown campus destination/);
  assert.throws(() => createWorkspaceTask("a", { kind: "map", destination: "__proto__" }), /Unknown campus destination/);
});

test("map followups use the verified destination only in the owning conversation", async () => {
  const { workspaceContextReply } = await import("../src/lib/workspace-task.ts");
  const task = createWorkspaceTask("a", { kind: "map", destination: "A3-601" });
  const data = { assignments: [], classes: [] };
  assert.match(workspaceContextReply(task, "a", "Which floor is this?", data) ?? "", /Floor 6/);
  assert.equal(workspaceContextReply(task, "b", "Which floor is this?", data), null);
  assert.equal(workspaceContextReply(task, "a", "Show my classes tomorrow", data), null);
});

test("library context carries a verified slot but never authorizes a booking", async () => {
  const { workspaceContextReply, validLibrarySelection } = await import("../src/lib/workspace-task.ts");
  const selection = { roomId: "N205", date: "2026-11-24", slot: 3 };
  const t = createWorkspaceTask("a", { kind: "library", selection });
  assert.equal(t.kind, "library");
  assert.deepEqual(t.selection, selection);
  const data = { assignments: [], classes: [] };
  assert.match(workspaceContextReply(t, "a", "Where is this room?", data) ?? "", /N205.*Floor 2/);
  assert.match(workspaceContextReply(t, "a", "Book it", data) ?? "", /Nothing was booked/);
  assert.equal(workspaceContextReply(t, "b", "Book it", data), null);
  for (const invalid of [{...selection, roomId: "__proto__"}, {...selection, slot: -1}, {...selection, date: "bad"}]) {
    assert.equal(validLibrarySelection(invalid), false);
    assert.throws(() => createWorkspaceTask("a", { kind: "library", selection: invalid }));
  }
});

test("live context updates preserve task ownership and reject invalid selections", async () => {
  const { updateWorkspaceContext, workspaceContextReply } = await import("../src/lib/workspace-task.ts");
  const { decodeTask } = await import("../src/lib/task-store.ts");
  const map = createWorkspaceTask("a", { kind: "map", destination: "A3-601" });
  assert.equal(updateWorkspaceContext(map.id, { kind: "map", destination: "A2-305" }), true);
  assert.match(workspaceContextReply(getWorkspaceTask(map.id), "a", "Which floor is this?", { assignments: [], classes: [] }) ?? "", /A2-305.*Floor 3/);
  assert.equal(updateWorkspaceContext(map.id, { kind: "map", destination: "__proto__" }), false);
  assert.equal(updateWorkspaceContext(map.id, { kind: "timetable", day: 3 }), false);
  assert.equal(updateWorkspaceContext(map.id, { kind: "map", destination: null }), true);
  assert.equal(decodeTask(getWorkspaceTask(map.id))?.kind, "map");
  assert.match(workspaceContextReply(getWorkspaceTask(map.id), "a", "Which floor is this?", { assignments: [], classes: [] }) ?? "", /No campus destination/);
  const day = createWorkspaceTask("a", { kind: "timetable", day: 1 });
  assert.equal(updateWorkspaceContext(day.id, { kind: "timetable", day: 4 }), true);
  assert.match(workspaceContextReply(getWorkspaceTask(day.id), "a", "What day is this?", { assignments: [], classes: [] }) ?? "", /Friday/);
  assert.equal(updateWorkspaceContext(day.id, { kind: "timetable", day: 7 }), false);
  assert.equal(updateWorkspaceContext(day.id, { kind: "timetable", day: null }), true);
  assert.match(workspaceContextReply(getWorkspaceTask(day.id), "a", "What day is this?", { assignments: [], classes: [] }) ?? "", /weekly/);
  assert.equal(workspaceContextReply(getWorkspaceTask(day.id), "other", "What day is this?", { assignments: [], classes: [] }), null);
});

test("assignment filters and cleared library selections reflect current context", async () => {
  const { updateWorkspaceContext, workspaceContextReply } = await import("../src/lib/workspace-task.ts");
  const assignments = [{id:"a1", courseId:"x", title:"First", due:"2026-11-24", weight:10, type:"Submission" as const, status:"todo" as const},{id:"a2", courseId:"x", title:"Second", due:"2026-11-25", weight:10, type:"Submission" as const, status:"submitted" as const}];
  const t = createWorkspaceTask("a", {kind:"assignments",assignmentIds:["a1"]});
  updateWorkspaceContext(t.id,{kind:"assignments",showAll:true,filter:"done"});
  const reply = workspaceContextReply(getWorkspaceTask(t.id),"a","Which assignments are these?",{assignments,classes:[]}) ?? "";
  assert.match(reply,/Second/);
  assert.doesNotMatch(reply,/First/);
  const lib = createWorkspaceTask("a",{kind:"library",selection:{roomId:"N205",date:"2026-11-24",slot:3}});
  updateWorkspaceContext(lib.id,{kind:"library",selection:null,mine:false,browseDate:"2026-11-25"});
  const cleared = workspaceContextReply(getWorkspaceTask(lib.id),"a","Where is this room?",{assignments:[],classes:[]}) ?? "";
  assert.match(cleared,/No room and time slot.*2026-11-25/);
  assert.doesNotMatch(cleared,/N205/);
  assert.equal(updateWorkspaceContext(lib.id,{kind:"library",selection:{roomId:"N205",date:"bad",slot:3},mine:false}),false);
});
