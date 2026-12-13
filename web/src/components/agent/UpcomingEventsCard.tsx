"use client";

import { useId, useState } from "react";
import { CalendarCheck, ChevronDown } from "lucide-react";
import { dateLabel } from "@/lib/events/checks";
import { upcomingCampusEvents } from "@/lib/events/upcoming";
import { sanitizeFields } from "@/lib/eventfit/read";
import { EventFitCard } from "./EventFitCard";

export function UpcomingEventsCard({ eventIds, historical }: { eventIds: string[]; historical?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const id = useId();
  // Cards can be reloaded from browser history. Resolve only canonical demo records.
  const events = upcomingCampusEvents().filter(event => Array.isArray(eventIds) && eventIds.includes(event.id));
  if (!events.length) return null;

  return (
    <section aria-label="Upcoming campus events" className="overflow-hidden rounded-2xl bg-surface">
      <div className="px-3.5 py-3">
        <h3 className="text-[0.95rem] font-semibold text-label">Upcoming campus events</h3>
        <p className="t-caption mt-0.5">Fictional demo events as of 23 November 2026.</p>
      </div>
      <ul className="divide-y divide-sep border-t border-sep">
        {events.map(event => {
          const open = selected === event.id;
          const panel = `${id}-${event.id}`;
          return (
            <li key={event.id}>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5">
                <div className="min-w-0 flex-1 basis-40 break-words">
                  <p className="text-sm font-semibold text-label">{event.title}</p>
                  <p className="t-caption mt-0.5">{dateLabel(event.date)}, {event.start} to {event.end}, {event.where}</p>
                </div>
                <button type="button" aria-expanded={open} aria-controls={open ? panel : undefined}
                  aria-label={open ? `Close timetable check for ${event.title}` : `Does ${event.title} fit my timetable?`}
                  onClick={() => setSelected(open ? null : event.id)}
                  className="press btn btn-sm btn-tint min-h-11 shrink-0">
                  <CalendarCheck size={16} aria-hidden="true" />{open ? "Close check" : "Does it fit?"}
                  <ChevronDown size={14} className={open ? "rotate-180" : undefined} aria-hidden="true" />
                </button>
              </div>
              {open && <div id={panel} className="border-t border-sep bg-surface-2 p-2">
                <EventFitCard historical={historical} card={{ kind: "event-fit", reading: sanitizeFields({
                  title: event.title, date: event.date, start: event.start, end: event.end, place: event.where,
                }, "typed") }} />
              </div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
