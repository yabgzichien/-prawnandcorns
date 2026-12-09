"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Check, MapPin, Plus, Search, Sparkles, CalendarCheck } from "lucide-react";
import { CLUBS, EVENTS } from "@/lib/data/life";
import { useApp } from "@/lib/state";
import { SPRING } from "@/lib/hooks";
import { Item, PageHeader, Pill, Stagger } from "@/components/ui/kit";

const CATS = ["All", "Tech", "Sports", "Arts", "Culture", "Service"] as const;

export function ClubsView() {
  const { joined, toggleClub, openAgent, showToast } = useApp();
  const [cat, setCat] = useState<(typeof CATS)[number]>("All");
  const [q, setQ] = useState("");
  const list = CLUBS.filter((c) => (cat === "All" || c.category === cat) && (c.name + c.blurb + c.tags.join(" ")).toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader eyebrow="ECA" title="Clubs & events" sub="Find your people. Meeting times are checked against your timetable."
        action={<button onClick={() => openAgent("I like robotics and photography. Which clubs fit?")} className="press btn btn-primary"><Sparkles size={17} /> Match me</button>} />

      <Stagger className="space-y-8">
        <Item>
          <h2 className="t-headline mb-3 px-1">Coming up</h2>
          <div className="rail -mx-1 -mb-2 -mt-1 p-1 pb-2 pr-2 flex min-w-0 max-w-full gap-2.5 overflow-x-auto">
            {EVENTS.map((e) => (
              <article key={e.id} className="card w-[216px] shrink-0 p-3.5">
                <p className="t-eyebrow text-accent">{e.when}</p>
                <h3 className="t-headline mt-1.5">{e.title}</h3>
                {/* the venue is its own map link, with the same pin on every card that has a room */}
                {e.room
                  ? <Link href={`/hub?section=map&q=${encodeURIComponent(e.room)}`} aria-label={`Show ${e.where} on the map`} className="press t-caption mt-1 inline-flex min-h-8 items-center gap-1 font-semibold !text-accent"><MapPin size={14} aria-hidden /> {e.where}</Link>
                  : <p className="t-caption mt-1">{e.where}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <button onClick={() => openAgent(`Can I go to this? ${e.link}`)} aria-label={`Does ${e.title} fit my timetable?`} className="press inline-flex items-center gap-1.5 text-[0.85rem] font-semibold text-accent"><CalendarCheck size={14} /> Does it fit?</button>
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
      <motion.div layout className="clubs-grid grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {list.map((c) => {
                const on = joined.includes(c.id);
                return (
                  <motion.article key={c.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={SPRING} className="card flex min-w-0 flex-col p-3 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2"><Pill tone={c.category === "Tech" ? "blue" : c.category === "Sports" ? "green" : c.category === "Arts" ? "purple" : c.category === "Culture" ? "orange" : "teal"}>{c.category}</Pill><span className="t-caption tnum">{c.members} members</span></div>
                    <h3 className="t-headline mt-3">{c.name}</h3>
                    <p className="t-sub mt-1 flex-1">{c.blurb}</p>
                    <p className="t-caption mt-3">{c.meets}{c.room ? <>, <Link href={`/hub?section=map&q=${encodeURIComponent(c.room)}`} className="font-semibold text-accent">{c.room}</Link></> : ""}</p>
                    <button
                      onClick={() => { toggleClub(c.id); showToast(on ? `Left ${c.name}` : c.recruiting ? `Interest sent to ${c.name}` : `Added to ${c.name} waitlist`); }}
                      aria-pressed={on}
                      className={`press btn btn-sm mt-4 ${on ? "btn-plain" : c.recruiting ? "btn-primary" : "btn-tint"}`}
                    >
                      {on ? <><Check size={15} strokeWidth={3} /> {c.recruiting ? "Interest saved" : "Waitlisted"}</> : <><Plus size={15} strokeWidth={3} /> {c.recruiting ? "Join" : "Join waitlist"}</>}
                    </button>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
          {list.length === 0 && <p className="t-sub mt-4 px-1">No clubs match. Try “Match me” and describe what you enjoy.</p>}
        </Item>
      </Stagger>
    </div>
  );
}
