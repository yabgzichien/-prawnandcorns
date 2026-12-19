"use client";

import { demoFetch } from "@/lib/demo-fetch";
import { useState } from "react";
import { mailPreview } from "@/lib/security/external";

export function PrivateMailReview({ subject, body }: { subject: string; body: string }) {
  const preview = mailPreview(subject, body);
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!preview) return <p role="status" className="mt-4 text-[var(--p-warn)]">AI review unavailable. Check for sensitive information. Never share passwords or verification codes.</p>;
  async function review() {
    setBusy(true);
    setMessage("");
    try {
      const res = await demoFetch("/api/agent", provider ? {
        method: "POST", redirect: "error", headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "mail-preview", provider, consent: true, ...preview }),
      } : { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (!provider) {
        if (!data.configured || !["gemini", "openrouter"].includes(data.provider)) throw new Error();
        setProvider(data.provider);
      } else {
        if (!data.available) throw new Error();
        setMessage(data.summaries.length ? "Unverified AI notes. Check the original before acting. " + data.summaries.join(" ") : "No supported changes found. Check the original message.");
      }
    } catch { setMessage("AI review unavailable. Review the original message manually."); }
    finally { if (provider) setProvider(""); setBusy(false); }
  }
  return <div className="mt-4 space-y-2 border-t border-[var(--p-line)] pt-3 text-sm">
    {provider && <>
      <p>Check the text below for personal details. Automatic masking can miss them. Only this preview goes to the Compass server and {provider === "gemini" ? "Gemini" : "OpenRouter and its model provider"} for one read-only analysis.</p>
      <p className="whitespace-pre-wrap break-words rounded-lg bg-[var(--p-panel)] p-3">{preview.subject}{"\n"}{preview.body}</p>
    </>}
    <button type="button" disabled={busy} onClick={review} className="btn btn-sm btn-tint">{busy ? "Checking..." : provider ? "Allow one AI analysis" : "Preview for AI"}</button>
    {provider && <button type="button" disabled={busy} className="btn btn-sm btn-plain" onClick={() => setProvider("")}>Cancel</button>}
    <p role="status">{message}</p>
  </div>;
}
