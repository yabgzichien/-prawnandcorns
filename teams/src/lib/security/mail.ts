import { mailPreview, protectText } from "./external.ts";
import { buildCampusContext } from "../agent-tools/server-context.ts";
import { sanitizeDemoContext } from "../gemini-tools.ts";
import { extractNotice } from "../agent-tools/gemini-extract.ts";

type Settings = Pick<Parameters<typeof extractNotice>[0], "apiKey" | "model" | "provider" | "signal" | "fetcher">;

/** No chat history, tool executor, personal calendar, sender or actual student data. */
export async function reviewOneMail(raw: Record<string, unknown>, settings: Settings) {
  if (raw.consent !== true || raw.provider !== settings.provider || typeof raw.subject !== "string" || typeof raw.body !== "string") return null;
  const preview = mailPreview(raw.subject, raw.body);
  if (!preview || preview.subject !== raw.subject || preview.body !== raw.body) return null;
  const ctx = buildCampusContext(sanitizeDemoContext({}));
  const out = await extractNotice({
    ...settings, ctx,
    notice: { id: "mail:notice:custom-preview", source: "mail", kind: "notice", sender: "Demo", subject: preview.subject,
      date: ctx.now.toISOString(), text: preview.body, custom: true },
  });
  return { available: out.via === "gemini", summaries: out.facts.filter(f => f.type !== "no_action" && f.quote && preview.body.includes(f.quote)).map(f => protectText(f.summary)).slice(0, 4) };
}
