"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, MapPin, Users } from "lucide-react";
import { getMyClubs, type MyClubsResult } from "@/lib/clubs";
import { useApp } from "@/lib/state";
import { Pill } from "@/components/ui/kit";

/** Read-only view of clubs the student saved interest in or joined the waitlist for in this browser. */
export function MyClubsCard({ result, onNavigate, historical }: { result: MyClubsResult; onNavigate: () => void; historical?: boolean }) {
  const { hydrated, joined } = useApp();
  const live = useMemo(() => (hydrated ? getMyClubs(joined) : result), [hydrated, joined, result]);

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Your saved clubs and waitlists">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sep px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-[0.95rem] font-semibold">
            <Users size={15} className="shrink-0 text-accent" aria-hidden="true" />
            <span>Your clubs</span>
          </h3>
          <p className="t-caption">
            {live.savedInterests.length} saved interest{live.savedInterests.length === 1 ? "" : "s"}, {live.waitlisted.length} waitlisted, 0 confirmed
          </p>
          {historical && live.items.length !== result.items.length && (
            <p className="mt-0.5 text-[0.75rem] font-medium text-accent">Updated from your latest saved clubs since this message.</p>
          )}
        </div>
        <Pill tone="teal">{historical ? "Live browser state" : "Browser state only"}</Pill>
      </div>

      {live.items.length === 0 ? (
        <div className="space-y-2 px-3.5 py-3.5 text-[0.88rem] text-label-2" role="status">
          <p>No saved club interests or waitlists in this browser yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-sep">
          {live.items.map((club) => (
            <li key={club.id} className="flex flex-wrap items-start gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.94rem] font-semibold text-label">{club.name}</span>
                  <Pill tone={club.status === "waitlisted" ? "orange" : "blue"}>
                    {club.status === "waitlisted" ? "Waitlisted" : "Interest saved"}
                  </Pill>
                </div>
                <p className="t-caption">
                  {club.meets}{club.room ? `, ${club.room}` : ""}
                </p>
              </div>
              {club.room && (
                <Link
                  href={`/hub?section=map&q=${encodeURIComponent(club.room)}`}
                  onClick={onNavigate}
                  className="press btn btn-sm btn-plain"
                >
                  <MapPin size={14} aria-hidden="true" /> Map
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-sep px-3.5 py-2.5">
        <p className="t-caption min-w-0 flex-1">
          {live.disclaimer}
        </p>
        <Link href="/hub?section=clubs" onClick={onNavigate} className="press inline-flex items-center gap-1 text-[0.85rem] font-semibold text-accent">
          Open Clubs <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
