"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, Globe, Pencil } from "lucide-react";
import type { SearchResponse } from "@/lib/knowledge/search";
import { DEPARTMENTS } from "@/lib/data/life";
import { Pill } from "@/components/ui/kit";

const day = (iso: string) => iso.split("-").reverse().join("-");

/** Passages from public XMUM pages that code found for this answer. The answer cites them as [1], [2]. */
export function SourcesCard({ card, onNavigate }: { card: { search: SearchResponse; query: string }; onNavigate: () => void }) {
  const { search, query } = card;
  const [open, setOpen] = useState<number | null>(null);
  const office = DEPARTMENTS.find((d) => d.id === search.suggestedOffice);
  const fetched = search.results.map((r) => r.fetchedOn).sort()[0];
  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Sources from public XMUM pages">
      <div className="flex flex-wrap items-center gap-2 border-b border-sep px-3.5 py-3">
        <h3 className="min-w-0 flex-1 text-[0.95rem] font-semibold">{search.coverage === "none" ? "Not found in public pages" : "Sources"}</h3>
        {search.coverage === "weak" && <Pill tone="orange">Uncertain match</Pill>}
        {search.mode === "keyword" && <Pill tone="blue">Keyword search</Pill>}
      </div>
      {search.coverage === "none" ? (
        <div className="px-3.5 py-3">
          <p className="text-[0.9rem]">Compass could not find this in the public XMUM pages it has.</p>
          {office && (
            <Link href={`/mail?dept=${office.id}&need=${encodeURIComponent(query)}`} onClick={onNavigate} className="press btn btn-sm btn-tint mt-2.5">
              <Pencil size={14} /> Draft an email to the {office.name}
            </Link>
          )}
        </div>
      ) : (
        <ol className="divide-y divide-sep">
          {search.results.map((r) => (
            <li key={r.chunkId} className="px-3.5 py-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 shrink-0 text-[0.84rem] font-semibold text-label-2" aria-hidden>[{r.n}]</span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[0.95rem] font-semibold"><span className="sr-only">Source {r.n}: </span>{r.title}</p>
                  <p className="t-caption break-words">{r.section.split(" > ").slice(1).join(", ") || r.owner}, fetched {day(r.fetchedOn)}{r.stale ? ". This page may have changed since then." : ""}</p>
                  <button type="button" onClick={() => setOpen(open === r.n ? null : r.n)} aria-expanded={open === r.n} className={`mt-1 block text-left text-[0.86rem] text-label-2 ${open === r.n ? "" : "line-clamp-2"}`}>
                    {r.excerpt}
                  </button>
                  <a href={r.url} target="_blank" rel="noreferrer" className="press btn btn-sm btn-plain mt-2"><ExternalLink size={14} /> Open the page</a>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="t-caption flex items-start gap-1.5 border-t border-sep px-3.5 py-2.5">
        <Globe size={13} className="mt-0.5 shrink-0" />
        {fetched ? `From public XMUM pages fetched on ${day(fetched)}. Check the page before you act.` : "Searched public XMUM pages only. Nothing here comes from your account."}
      </p>
    </section>
  );
}
