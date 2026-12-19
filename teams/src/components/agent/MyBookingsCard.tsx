"use client";

import { useBookingClock } from "@/lib/library/useBookingClock";

import Link from "next/link";
import { useMemo, useState } from "react";
import { MapPin, X } from "lucide-react";
import { describeBookings, type BookingView } from "@/lib/library/mine";
import { bookingId, type LibraryBooking } from "@/lib/library/policy";
import { Pill } from "@/components/ui/kit";
import { useApp } from "@/lib/state";

const ID = /^lb-(.+)-(\d{4}-\d{2}-\d{2})-(\d+)$/;

const parse = (id: string): LibraryBooking | null => {
  const m = ID.exec(id);
  return m ? { id: bookingId(m[1], m[2], Number(m[3])), roomId: m[1], date: m[2], slot: Number(m[3]) } : null;
};

const STATE: Record<BookingView["status"], { label: string; tone: "blue" | "green" | "orange" }> = {
  upcoming: { label: "Upcoming", tone: "blue" },
  in_progress: { label: "Happening now", tone: "green" },
  past: { label: "Finished", tone: "orange" },
};

/**
 * The rooms the student has booked in Compass, read live from what is saved, so a cancel shows at once.
 * The assistant never cancels: tapping Cancel booking, then Yes, cancel, is the student's own decision.
 */
export function MyBookingsCard({ card, onNavigate }: { card: { ids: string[]; wantsCancel: boolean }; onNavigate: () => void }) {
  const now = useBookingClock();
  const { bookings, cancelLibraryBooking } = useApp();
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  // the card remembers which bookings it was about, so one that was just cancelled stays on it, marked
  const views = useMemo(() => describeBookings(card.ids.map(parse).filter((b): b is LibraryBooking => b !== null), now), [card.ids, now]);
  const saved = new Set(bookings.map((b) => b.id));

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Your library bookings">
      <div className="border-b border-sep px-3.5 py-3">
        <h3 className="text-[0.95rem] font-semibold">{views.length === 1 ? "Your library booking" : "Your library bookings"}</h3>
        <p className="t-caption">Bookings made in Compass, saved in this browser only.</p>
      </div>
      <ul className="divide-y divide-sep">
        {views.map((v) => {
          const cancelled = !saved.has(v.id);
          const link = `/hub?section=library&room=${v.roomId}&date=${v.date}&slot=${v.slot}`;
          return (
            <li key={v.id} className="px-3.5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 text-[0.95rem] font-semibold">{v.roomId}, {v.dateLabel}, {v.start} to {v.end}</p>
                {cancelled ? <Pill tone="orange">Cancelled</Pill> : <Pill tone={STATE[v.status].tone}>{STATE[v.status].label}</Pill>}
              </div>
              <p className="t-caption">{v.roomName}. A3 Library, {v.where}.</p>
              {!cancelled && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Link href={link} onClick={onNavigate} className="press btn btn-sm btn-plain"><MapPin size={14} /> Map</Link>
                  {asking === v.id ? (
                    <>
                      <button type="button" onClick={() => { const r = cancelLibraryBooking(v.id); setError(r.ok ? "" : r.error); setAsking(null); }} className="press btn btn-sm btn-primary">Yes, cancel</button>
                      <button type="button" onClick={() => setAsking(null)} className="press btn btn-sm btn-plain">Keep it</button>
                    </>
                  ) : (
                    <button type="button" disabled={!v.canCancel} onClick={() => { setError(""); setAsking(v.id); }} title={v.canCancel ? `You can cancel until ${v.cancelUntil}` : v.cancelNote ?? ""} className={`press btn btn-sm ${card.wantsCancel && v.canCancel ? "btn-primary" : "btn-plain"} disabled:opacity-40`}><X size={14} /> Cancel booking</button>
                  )}
                  {v.canCancel ? <span className="t-caption">Can be cancelled until {v.cancelUntil}.</span> : <span className="t-caption">{v.cancelNote}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="border-t border-sep px-3.5 py-2.5 text-[0.82rem] text-red" role="alert">{error}</p>}
    </section>
  );
}
