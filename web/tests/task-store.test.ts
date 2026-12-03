import assert from "node:assert/strict";
import test from "node:test";
import { createMailTask, getMailTask, editMailTask, clearMailTasks } from "../src/lib/mail-task.ts";
import { createWorkspaceTask, getWorkspaceTask, clearWorkspaceTasks } from "../src/lib/workspace-task.ts";
import { decodeTask, readTaskSnapshot, TASK_STORAGE_KEY, getTaskSnapshot, deleteConversationTasks, taskHref, taskLabel } from "../src/lib/task-store.ts";
import { composeEmail } from "../src/lib/email.ts";
import { DEPARTMENTS } from "../src/lib/data/life.ts";
function storage(entries: Record<string, unknown>) {
  const map = new Map(Object.entries(entries).map(([k,v])=>[k,JSON.stringify(v)]));
  return { getItem: (k:string) => map.get(k) ?? null, setItem: (k:string,v:string) => { map.set(k,v); }, removeItem: (k:string) => { map.delete(k); } };
}
test("unified migration preserves legacy IDs and drops unapproved proposals", () => {
  const mail = createMailTask("a", "receipt", composeEmail(DEPARTMENTS[0], "request a receipt"));
  const map = createWorkspaceTask("a", {kind:"map",destination:"A3-601"});
  const legacy = { id: mail.id, conversationId: mail.conversationId, need: mail.need, draft: mail.draft, revision: mail.revision };
  const data = storage({"compass:mail-tasks:v1":[{...legacy, proposal:{subject:"not approved",body:"not approved",basedOn:0}}], "compass:workspace-tasks:v1":[map, null, {...map,id:"bad"}], [TASK_STORAGE_KEY]:[{...mail,revision:1,draft:{...mail.draft,subject:"Edited"}}]});
  const migrated = readTaskSnapshot(data);
  assert.equal(migrated.length,2);
  const m = migrated.find(t=>t.kind==="email");
  assert.equal(m?.id,mail.id);
  assert.equal(m?.draft.subject,"Edited");
  assert.equal(m?.proposal,null);
  assert.equal(decodeTask({...map,destination:"__proto__"}),null);
  assert.equal(decodeTask({...mail,draft:{...mail.draft,body:"x".repeat(5001)}}),null);
});
test("typed adapters share a repository and chat deletion is scoped", () => {
  clearMailTasks(); clearWorkspaceTasks();
  const a = createMailTask("a","receipt",composeEmail(DEPARTMENTS[0],"request a receipt"));
  const b = createWorkspaceTask("a",{kind:"finance"});
  const c = createWorkspaceTask("b",{kind:"timetable",day:1});
  editMailTask(a.id,{subject:"My draft"});
  assert.equal(getTaskSnapshot().length,3);
  assert.equal(getTaskSnapshot()[0].id,a.id);
  assert.equal(taskLabel(getTaskSnapshot()[0]),"My draft");
  assert.equal(taskHref(a),"/mail?task="+a.id);
  assert.equal(taskHref(b),"/workspace?task="+b.id);
  assert.equal(getWorkspaceTask(a.id),null);
  assert.equal(getMailTask(b.id),null);
  deleteConversationTasks("a");
  assert.equal(getMailTask(a.id),null);
  assert.equal(getWorkspaceTask(b.id),null);
  assert.equal(getWorkspaceTask(c.id)?.id,c.id);
});
