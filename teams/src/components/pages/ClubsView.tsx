"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Check, ChevronDown, MapPin, Plus, Search, Sparkles, CalendarCheck } from "lucide-react";
import { CLUBS, EVENTS } from "@/lib/data/life";
import { useApp } from "@/lib/state";
import { Item, PageHeader, Pill, Stagger } from "@/components/ui/kit";

const CATS = ["All", "Tech", "Sports", "Arts", "Culture", "Service"] as const;

export function ClubsView() {
  const { joined, toggleClub, openAgent, showToast } = useApp();
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const [q, setQ] = useState("");
  const list = CLUBS.filter((c) => (cat === "All" || c.category === cat) && (c.name + c.blurb + c.tags.join(" ")).toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader eyebrow="ECA" title="Clubs & events"
        action={<button onClick={() => openAgent("I like robotics and photography. Which clubs fit?")} className="press btn btn-primary"><Sparkles size={17} /> Match me</button>} />

      <Stagger className="space-y-8">
        <Item>
          <h2 className="t-headline mb-3 px-1">Coming up</h2>
          <div className="rail -mx-1 -mb-2 -mt-1 flex min-w-0 max-w-full gap-3.5 overflow-x-auto p-1 pb-2 pr-2 sm:grid sm:grid-cols-2 sm:overflow-visible xl:grid-cols-4">
            {EVENTS.map((e) => (
              <article key={e.id} className="card group flex w-[264px] shrink-0 flex-col overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transform-none sm:w-auto">
                {e.poster && (
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-sep bg-surface-2">
                    <Image
                      src={e.poster}
                      alt={e.posterAlt ?? `${e.title} poster`}
                      width={640}
                      height={420}
                      unoptimized
                      className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
                    />
                  </div>
                )}
                <div className="flex flex-1 flex-col p-3.5">
                  <p className="t-eyebrow text-accent">{e.when}</p>
                  <h3 className="t-headline mt-1">{e.title}</h3>
                  {/* the venue is its own map link, with the same pin on every card that has a room */}
                  {e.room
                    ? <Link href={`/hub?section=map&q=${encodeURIComponent(e.room)}`} aria-label={`Show ${e.where} on the map`} className="press t-caption mt-1 inline-flex min-h-8 items-center gap-1 font-semibold !text-accent"><MapPin size={14} aria-hidden /> {e.where}</Link>
                    : <p className="t-caption mt-1">{e.where}</p>}
                  <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
                    <button onClick={() => openAgent(`Can I go to this? ${e.link}`)} aria-label={`Does ${e.title} fit my timetable?`} className="press inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-accent"><CalendarCheck size={14} /> Does it fit?</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </Item>

        <Item>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="rail -mx-1 -mb-2 -mt-1 p-1 pb-2 pr-2 flex min-w-0 max-w-full gap-1.5 overflow-x-auto" role="tablist" aria-label="Category">
              {CATS.map((c) => (
                <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className="press min-h-[38px] shrink-0 rounded-full px-4 text-[0.88rem] font-semibold" style={{ background: cat === c ? "var(--label)" : "var(--surface)", color: cat === c ? "var(--bg)" : "var(--label)", boxShadow: "var(--shadow-sm)" }}>{c}</button>
              ))}
            </div>
            <label className="ml-auto flex min-w-0 w-full items-center gap-2 rounded-full bg-surface px-4 ring-1 ring-sep focus-within:ring-2 focus-within:ring-accent sm:w-auto sm:min-w-[200px]">
              <Search size={16} className="text-label-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search clubs" aria-label="Search clubs" className="min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-label-3" />
            </label>
          </div>
          {/* one column of names; the details and the join button open under the name */}
          <div className="clubs-list flex min-w-0 flex-col gap-2.5">
            {list.map((c) => {
              const on = joined.includes(c.id);
              return (
                <article key={c.id} className="card min-w-0">
                  <details className="group">
                    <summary className="press-row flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-3 rounded-[inherit] px-4 py-2.5 sm:px-5 [&::-webkit-details-marker]:hidden">
                      <h3 className="t-headline min-w-0 flex-1">{c.name}</h3>
                      {on && <Check size={16} strokeWidth={3} className="shrink-0 text-accent" aria-label={c.recruiting ? "Interest saved" : "Waitlisted"} />}
                      <ChevronDown size={18} className="shrink-0 text-label-2 transition-transform group-open:rotate-180" aria-hidden />
                    </summary>
                    <div className="mx-4 border-t border-sep py-3 sm:mx-5">
                      <div className="flex flex-wrap items-center justify-between gap-2"><Pill tone={c.category === "Tech" ? "blue" : c.category === "Sports" ? "green" : c.category === "Arts" ? "purple" : c.category === "Culture" ? "orange" : "teal"}>{c.category}</Pill><span className="t-caption tnum">{c.members} members</span></div>
                      <p className="t-sub mt-2">{c.blurb}</p>
                      <p className="t-caption mt-2">{c.meets}{c.room ? <>, <Link href={`/hub?section=map&q=${encodeURIComponent(c.room)}`} className="font-semibold text-accent">{c.room}</Link></> : ""}</p>
                      <button
                        onClick={() => { toggleClub(c.id); showToast(on ? `Left ${c.name}` : c.recruiting ? `Interest sent to ${c.name}` : `Added to ${c.name} waitlist`); }}
                        aria-pressed={on}
                        className={`press btn btn-sm mt-3 ${on ? "btn-plain" : c.recruiting ? "btn-primary" : "btn-tint"}`}
                      >
                        {on ? <><Check size={15} strokeWidth={3} /> {c.recruiting ? "Interest saved" : "Waitlisted"}</> : <><Plus size={15} strokeWidth={3} /> {c.recruiting ? "Join" : "Join waitlist"}</>}
                      </button>
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
          {list.length === 0 && <p className="t-sub mt-4 px-1">No clubs match. Try “Match me” and describe what you enjoy.</p>}
        </Item>
      </Stagger>
    </div>
  );
}
