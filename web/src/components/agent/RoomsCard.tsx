"use client";

import { CampusTour } from "@/components/map/CampusTour";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createWorkspaceTask } from "@/lib/workspace-task";
import { useTimeline } from "../home/useTimeline";
import { roomConflicts, scheduleChanged } from "@/lib/library/overlap";
import { useLayoutEffect, useRef, useState } from "react";
import { Check, MapPin } from "lucide-react";
import { bookAvailableRoom } from "@/lib/library/book-available";
import type { RoomOption } from "@/lib/library/search";
import { SLOTS } from "@/lib/library/policy";
import { LIBRARY_ROOM_BY_ID, whereIs } from "@/lib/library/rooms";
import { useApp } from "@/lib/state";
import { dateShort, dayShort } from "@/lib/time";

const day = (date: string) => { const d = new Date(`${date}T12:00:00+08:00`); return `${dayShort(d)} ${dateShort(d)}`; };

/** Rooms that are free and fit the rules. Tapping Book is the student's approval: the assistant never books alone. */
export function RoomsCard({ card, onNavigate, historical, conversationId }: { card: { summary: string; options: RoomOption[]; alternatives: boolean }; onNavigate: () => void; historical?: boolean; conversationId?: string }) {
  const router = useRouter();
  const open = (selection: RoomOption | null) => { if (!conversationId) return; const task = createWorkspaceTask(conversationId, { kind: "library", selection }); onNavigate(); router.push("/workspace?task=" + task.id); };
  const { bookings, bookLibraryRoom } = useApp();
  const timeline = useTimeline();
  const latest = useRef({ timeline, bookLibraryRoom });
  useLayoutEffect(() => { latest.current = { timeline, bookLibraryRoom }; }, [timeline, bookLibraryRoom]);
  const [pending, setPending] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  if (card.options.length === 0) return <div className="rounded-2xl bg-surface p-4 text-[0.9rem] font-medium" role="status">No library room is free for that. Try another day or time. {conversationId && <button type="button" className="press btn btn-sm btn-plain" onClick={() => open(null)}>Browse library rooms</button>}</div>;
  return (
    <section className="@container overflow-hidden rounded-2xl border border-sep bg-surface-2" aria-label="Library rooms you can book">
      <div className="border-b border-sep px-3.5 py-3"><h3 className="text-[0.95rem] font-semibold">{card.alternatives ? "Closest free rooms" : "Free rooms"}</h3><p className="t-caption">{card.summary}{historical ? " (historical check, availability rechecked before booking)" : ""}</p></div>
      <ul className="divide-y divide-sep">
        {card.options.map((o) => {
          const room = LIBRARY_ROOM_BY_ID[o.roomId];
          const mine = bookings.some((b) => b.roomId === o.roomId && b.date === o.date && b.slot === o.slot);
          const conflict = roomConflicts(o.date, o.slot, timeline);
          const key = JSON.stringify([o.roomId, o.date, o.slot, conflict]);
          const ask = conflict && pending === key;
          const link = `/hub?section=library&room=${o.roomId}&date=${o.date}&slot=${o.slot}`;
          return (
            <li key={o.roomId} className="flex flex-col gap-3 px-3.5 py-3.5 @min-[34rem]:flex-row @min-[34rem]:items-center">
              <div className="min-w-0 flex-1">
                <h4 className="font-semibold">{room.name}</h4>
                <p className="mt-1 text-[0.9rem] font-medium">
                  <span className="inline-block">{day(o.date)},</span>{" "}
                  <span className="inline-block">{SLOTS[o.slot].start} to {SLOTS[o.slot].end}</span>
                </p>
                <p className="t-caption mt-1">A3 Library, {whereIs(room)}<br />Up to {room.capacity} people</p>
                {!mine && conflict && <p role="status" className="mt-1 text-sm text-orange">Overlaps {conflict}. {ask && "Book anyway?"}</p>}
                <CampusTour from="booking" room={room.id} />
              </div>
              <div className="flex flex-wrap gap-2 pb-1 [&>.btn]:min-h-11! [&>.btn]:grow [&>.btn]:px-2.5!">
                {conversationId ? <button type="button" className="press btn btn-sm btn-plain" onClick={() => open(o)}><MapPin size={14} /> Review room</button> : <Link href={link} onClick={onNavigate} className="press btn btn-sm btn-plain"><MapPin size={14} /> Map</Link>}
                {mine ? <span className="btn btn-sm btn-tint pointer-events-none"><Check size={14} strokeWidth={3} /> Booked</span> : (
                  <>
                    {ask && <button type="button" className="press btn btn-sm btn-plain" disabled={checking} onClick={() => setPending("")}>Not now</button>}
                    <button type="button" disabled={checking} onClick={async () => {
                      setError("");
                      if (conflict && !ask) { setPending(key); return; }
                      setPending("");
                      setChecking(true);
                      try {
                        const r = await bookAvailableRoom(o, (...args) => {
                          if (roomConflicts(o.date, o.slot, latest.current.timeline) !== conflict) return { ok: false, error: scheduleChanged };
                          return latest.current.bookLibraryRoom(...args);
                        });
                        if (!r.ok) setError(r.error);
                      } finally { setChecking(false); }
                    }} className="press btn btn-sm btn-primary">{ask ? "Book anyway" : "Book"}</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p className="border-t border-sep px-3.5 py-2.5 text-[0.82rem] text-red" role="alert">{error}</p>}
      <p className="t-caption border-t border-sep px-3.5 py-2.5">Saved in this browser only, with an Undo. One two-hour slot per day.</p>
    </section>
  );
}
