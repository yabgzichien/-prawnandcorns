export const SENT_MAIL_KEY = "compass:sent-mail:v1";
export const SENT_MAIL_CAP = 30;

export type SentMail = { id: string; to: { name: string; email: string }; subject: string; body: string; sentAt: string };

/** The same message sent twice is one entry, so a double tap cannot fill the list. */
export const mailFingerprint = (m: Pick<SentMail, "to" | "subject" | "body">) => `${m.to.email}\n${m.subject}\n${m.body}`;

export function parseSent(text: string): SentMail[] {
  try {
    const v: unknown = JSON.parse(text);
    if (!Array.isArray(v)) return [];
    return v.flatMap((x): SentMail[] => {
      const r = x as Partial<SentMail> | null;
      if (!r || typeof r.id !== "string" || typeof r.subject !== "string" || typeof r.body !== "string" || typeof r.sentAt !== "string" || !r.to || typeof r.to.name !== "string" || typeof r.to.email !== "string") return [];
      return [{ id: r.id, to: { name: r.to.name, email: r.to.email }, subject: r.subject.slice(0, 200), body: r.body.slice(0, 4000), sentAt: r.sentAt }];
    }).slice(0, SENT_MAIL_CAP);
  } catch { return []; }
}

/** Newest first. Returns the stored list, unchanged if this exact message is already in it. */
export function addSent(list: readonly SentMail[], mail: Omit<SentMail, "id" | "sentAt">, now: string): SentMail[] {
  if (list.some((m) => mailFingerprint(m) === mailFingerprint(mail))) return [...list];
  return [{ ...mail, id: `sent-${Date.parse(now)}-${list.length + 1}`, sentAt: now }, ...list].slice(0, SENT_MAIL_CAP);
}
