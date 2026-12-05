import assert from "node:assert/strict";
import test from "node:test";
import { createMailTask, getMailTask, proposeMailEdit, editMailTask, applyMailProposal, clearMailTasks } from "../src/lib/mail-task.ts";
import { composeEmail } from "../src/lib/email.ts";
import { DEPARTMENTS } from "../src/lib/data/life.ts";

test("mail task preserves the exact draft and revision approval", () => {
  const draft = composeEmail(DEPARTMENTS[0], "request a payment receipt");
  const task = createMailTask("conversation-a", "receipt", draft);
  assert.deepEqual(getMailTask(task.id)?.draft, draft);
  assert.match(proposeMailEdit(task.id, "conversation-a", "Make it shorter"), /suggested edit/);
  const proposed = getMailTask(task.id)!;
  assert.equal(proposed.draft.body, draft.body);
  assert.ok(proposed.proposal!.body.length < draft.body.length);
  assert.ok(applyMailProposal(task.id, 0));
  assert.equal(getMailTask(task.id)?.revision, 1);
  assert.equal(getMailTask(task.id)?.proposal, null);
});

test("mail task rejects cross-conversation, stale approval and send commands", () => {
  const draft = composeEmail(DEPARTMENTS[0], "request a payment receipt");
  const task = createMailTask("a", "receipt", draft);
  assert.match(proposeMailEdit(task.id, "b", "Change subject to Other"), /Return to the conversation/);
  assert.equal(getMailTask(task.id)?.proposal, null);
  proposeMailEdit(task.id, "a", "Change subject to Payment receipt");
  editMailTask(task.id, { body: "Updated manually" });
  assert.equal(applyMailProposal(task.id, 0), false);
  assert.equal(getMailTask(task.id)?.draft.body, "Updated manually");
  assert.match(proposeMailEdit(task.id, "a", "Send it now"), /Nothing was sent/);
  assert.equal(getMailTask(task.id)?.proposal, null);
  clearMailTasks();
  assert.equal(getMailTask(task.id), null);
});

test("mail routing leaves independent campus questions to the main agent", async () => {
  const { isMailEditRequest } = await import("../src/lib/mail-task.ts");
  for (const p of ["Make it more natural", "Rewrite in Mandarin", "帮我润色这封邮件", "Change subject to Request", "Send it now"]) assert.equal(isMailEditRequest(p), true, p);
  for (const p of ["Show my classes today", "I want to pay my tuition", "Where is the library?", "My aircon is broken"]) assert.equal(isMailEditRequest(p), false, p);
});

test("model edits require consent and reject stale responses", async () => {
  const { requestMailEdit, setMailTaskConsent, stageMailProposal } = await import("../src/lib/mail-task.ts");
  const task = createMailTask("a", "receipt", composeEmail(DEPARTMENTS[0], "request a payment receipt"));
  const signal = new AbortController().signal;
  assert.match(await requestMailEdit(task.id, "a", "Rewrite in Mandarin", signal, true), /Enable AI wording/);
  setMailTaskConsent(task.id, true);
  editMailTask(task.id, { body: "Manual correction" });
  assert.equal(stageMailProposal(task.id, "a", 0, { subject: "Changed", body: "Stale draft" }), false);
  assert.match(await requestMailEdit(task.id, "a", "Send it now", signal, true), /Nothing was sent/);
  clearMailTasks();
});
