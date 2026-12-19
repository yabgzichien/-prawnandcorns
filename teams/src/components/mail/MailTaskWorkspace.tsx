"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, Mail } from "lucide-react";
import { useApp } from "@/lib/state";
import { applyMailProposal, discardMailProposal, editMailTask, getMailTask, subscribeMailTasks, hasMailTaskConsent, setMailTaskConsent } from "@/lib/mail-task";
import { reviewMessage } from "@/lib/communication";
import { mailtoHref } from "@/lib/email";
import { PageHeader } from "@/components/ui/kit";
import { CommunicationReview } from "@/components/communication/CommunicationReview";
import { AssistantDock } from "@/components/workspace/AssistantDock";
import { SendEmailButton, useSentMail } from "./SendEmail";

export function useMailTask(id: string | null) {
  return useSyncExternalStore(subscribeMailTasks, () => getMailTask(id), () => null);
}

export function MailTaskWorkspace({ id }: { id: string }) {
  const task = useMailTask(id);
  const { showToast } = useApp();
  const { wasSent } = useSentMail();
  const [aiWording, setAiWording] = useState(() => hasMailTaskConsent(id));
  if (!task) return <div className="mx-auto max-w-[760px] space-y-4">
    <PageHeader title="Email workspace" />
    <p className="t-sub">This draft is no longer available in this tab. Reopen it from your conversation or start a new request.</p>
    <div className="flex flex-wrap gap-2"><Link href="/" className="press btn btn-primary">Back to Compass</Link><Link href="/mail" className="press btn btn-plain">Start new email</Link></div>
  </div>;
  const d = task.draft;
  const problems = reviewMessage(d.subject, d.body);
  const sent = Boolean(wasSent(d));
  return (
    <div className="mx-auto w-full max-w-[760px] space-y-4 pb-32" data-mail-task={id}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeader title="Review email" />
        <Link href="/" className="press btn btn-plain"><ArrowLeft size={16} /> Back to Compass</Link>
      </div>
      <section className="card mail-section min-w-0 !p-4 sm:!p-6" aria-label="Email draft">
        <div className="flex items-start gap-3 border-b border-sep pb-4">
          <Mail size={20} className="mt-1 shrink-0 text-accent" />
          <div className="min-w-0"><p className="t-caption">To</p><p className="font-semibold">{d.to.name}</p><p className="t-caption break-all">{d.to.email}</p></div>
        </div>
        <label className="mail-field-label" htmlFor="task-subject">Subject</label>
        <input id="task-subject" className="mail-field w-full font-medium" maxLength={240} value={d.subject} onChange={e => editMailTask(id, { subject: e.target.value })} />
        <label className="mail-field-label" htmlFor="task-body">Message</label>
        <textarea id="task-body" className="mail-field w-full resize-y leading-relaxed" rows={Math.min(14, Math.max(8, d.body.split("\n").length + 1))} maxLength={5000} value={d.body} onChange={e => editMailTask(id, { body: e.target.value })} />
        {task.proposal && <section aria-label="Suggested email change" className="mt-4 space-y-3 rounded-xl bg-surface-2 p-4">
          <p className="font-semibold">Suggested change</p>
          {task.proposal.subject !== d.subject && <p className="break-words text-sm font-medium">{task.proposal.subject}</p>}
          {task.proposal.body !== d.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{task.proposal.body}</p>}
          <div className="flex flex-wrap gap-2"><button className="press btn btn-primary" type="button" onClick={() => applyMailProposal(id, task.revision)}>Apply changes</button><button className="press btn btn-plain" type="button" onClick={() => discardMailProposal(id)}>Keep original</button></div>
        </section>}
        <div className="mt-3"><CommunicationReview input={{ kind: "email", recipient: d.to.name, subject: d.subject, body: d.body, context: task.need }} onApply={patch => editMailTask(id, patch)} /></div>
        {problems.length > 0 && <p role="status" className="mt-2 text-sm text-label-2">{problems[0]}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <SendEmailButton mail={d} blocked={problems.length > 0 || Boolean(task.proposal)} />
          <details><summary className="press cursor-pointer py-2 text-sm text-label-2">More options</summary><div className="flex flex-wrap gap-2">
            {!problems.length && !task.proposal && <a href={mailtoHref(d)} className="press btn btn-plain">Open in mail app</a>}
            <button type="button" className="press btn btn-plain" onClick={async () => { try { await navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`); showToast("Draft copied"); } catch { showToast("Couldn't copy. Select the text instead."); } }}><Copy size={15} /> Copy</button>
          </div></details>
        </div>
        <label className="mt-3 flex min-h-11 items-start gap-2 text-xs text-label-2"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" checked={aiWording} onChange={e => { setAiWording(e.target.checked); setMailTaskConsent(id, e.target.checked); }} /><span>Enable AI wording for fictional demo details. Draft and edit request are shared with the configured AI provider.</span></label>
        <p className="t-caption mt-3">Demo only. Nothing is delivered to a real office.</p>
      </section>
      <AssistantDock label="Email assistant dock" placeholder={sent ? "Ask Compass..." : "Ask Compass about this email..."} inputLabel="Ask about this email" sendLabel="Send email editing request" />
    </div>
  );
}
