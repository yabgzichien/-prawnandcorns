"use client";

import { useCallback, useMemo } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { useStored } from "@/components/portal/useScenario";
import { addSent, mailFingerprint, parseSent, SENT_MAIL_KEY, type SentMail } from "@/lib/sent-mail";
import { reviewMessage } from "@/lib/communication";
import { useApp } from "@/lib/state";

type Mail = { to: { name: string; email: string }; subject: string; body: string };

/** The student's sent emails, kept in this browser only. Nothing here is delivered anywhere. */
export function useSentMail() {
  const text = useStored(SENT_MAIL_KEY);
  const sent = useMemo(() => parseSent(text), [text]);
  const { showToast } = useApp();
  const send = useCallback((mail: Mail) => {
    const issue = reviewMessage(mail.subject, mail.body)[0];
    if (issue) { showToast(issue); return { ok: false, error: issue }; }
    const next = addSent(sent, { to: { name: mail.to.name, email: mail.to.email }, subject: mail.subject, body: mail.body }, new Date().toISOString());
    try { localStorage.setItem(SENT_MAIL_KEY, JSON.stringify(next)); window.dispatchEvent(new Event("compass:scenario-changed")); showToast(`Sent to ${mail.to.name} (demo)`); return { ok: true, summary: "Email saved to demo Sent. Nothing was delivered externally." }; }
    catch { const error = "Couldn't save in this browser. Check that site storage is enabled."; showToast(error); return { ok: false, error }; }
  }, [sent, showToast]);
  const wasSent = useCallback((mail: Mail): SentMail | undefined => sent.find((m) => mailFingerprint(m) === mailFingerprint(mail)), [sent]);
  return { sent, send, wasSent };
}

/** The approve step for an email draft. Once pressed it shows what happened, in plain words. */
export function SendEmailButton({ mail, primary = true, blocked = false }: { mail: Mail; primary?: boolean; blocked?: boolean }) {
  const { send, wasSent } = useSentMail();
  const done = wasSent(mail);
  if (done) return <span className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-green-soft px-3 text-[0.82rem] font-semibold text-green" role="status"><CheckCircle2 size={15} aria-hidden /> Sent in the demo</span>;
  return <button type="button" onClick={() => send(mail)} disabled={blocked || reviewMessage(mail.subject, mail.body).length > 0} className={`press btn btn-sm ${primary ? "btn-primary" : "btn-tint"} disabled:opacity-40`}><Send size={14} /> Send email</button>;
}

export const SEND_NOTE = "Demo only: Send saves the message in this browser. Nothing is delivered to a real office.";
