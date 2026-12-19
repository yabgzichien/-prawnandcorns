"use client";

import { CampusTour } from "@/components/map/CampusTour";
import { useBookingClock } from "@/lib/library/useBookingClock";

import { useEffect, useRef, useState } from "react";
import { Check, MapPin } from "lucide-react";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { fetchLibraryDay } from "@/lib/library/client";
import { checkBooking, SLOTS } from "@/lib/library/policy";
import { LIBRARY_ROOM_BY_ID, whereIs } from "@/lib/library/rooms";
import { overlapWith } from "@/lib/library/overlap";
import { classBlocksFrom } from "@/lib/planning-demo";
import { getTriggeredEvents } from "@/lib/world/storage";
import { updateWorkspaceContext, type LibraryTask } from "@/lib/workspace-task";
import { LibraryView } from "@/components/library/LibraryView";
import { RoomLocator } from "@/components/library/RoomLocator";
import { PageHeader } from "@/components/ui/kit";

export function LibraryWorkspace({ task }: { task: LibraryTask }) {
  const now = useBookingClock();
  const { bookings, hydrated, bookLibraryRoom, studySessions, personalEvents } = useApp();
  const { data } = useCampus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef<AbortController | null>(null);
  const bookLatest = useRef(bookLibraryRoom);
  useEffect(() => { bookLatest.current = bookLibraryRoom; }, [bookLibraryRoom]);
  useEffect(() => () => { inFlight.current?.abort(); }, []);

  const selection = task.selection;
  if (!selection) return <LibraryView initialMine={task.mine} initialDate={task.browseDate}
    onBrowseChange={(date, mine) => updateWorkspaceContext(task.id, { kind: "library", selection: null, mine, browseDate: date })}
    onReviewSlot={slot => { setError(""); updateWorkspaceContext(task.id, { kind: "library", selection: slot, mine: false, browseDate: slot.date }); }} />;
  const room = LIBRARY_ROOM_BY_ID[selection.roomId];
  const booked = bookings.some(b => b.roomId === selection.roomId && b.date === selection.date && b.slot === selection.slot);
  const rules = checkBooking(selection, bookings, now);
  const clash = overlapWith(selection.date, selection.slot, [
    ...classBlocksFrom(data.classes),
    ...studySessions.map(s => ({ label: s.title, start: s.start, end: s.end })),
    ...personalEvents.map(e => ({ label: e.title, start: e.start, end: e.end })),
  ]);
  async function confirm() {
    if (inFlight.current || !selection || booked || !hydrated || !rules.ok) return;
    const controller = new AbortController();
    inFlight.current = controller; setBusy(true); setError("");
    try {
      const day = await fetchLibraryDay(selection.date, getTriggeredEvents(), controller.signal);
      if (controller.signal.aborted) return;
      if (day.rooms.find(r => r.id === selection.roomId)?.slots[selection.slot]?.status !== "available") {
        setError("This room is no longer available. Browse rooms for another slot."); return;
      }
      const result = bookLatest.current(selection.roomId, selection.date, selection.slot, selection.people);
      if (!result.ok) setError(result.error);
    } catch { if (!controller.signal.aborted) setError("Could not check room availability. Nothing was booked. Try again."); }
    finally { inFlight.current = null; if (!controller.signal.aborted) setBusy(false); }
  }
  return <>
    <PageHeader title="Review room" sub="Library booking" />
    <section className="card space-y-4 p-4 sm:p-6" aria-label="Library booking workspace">
      <div><h2 className="t-title">{room.name}</h2><p className="t-sub flex items-center gap-1"><MapPin size={15} /> A3 Library, {whereIs(room)}</p></div>
      <CampusTour from="booking" room={room.id} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm"><dt className="text-label-2">Date</dt><dd className="font-medium">{selection.date}</dd><dt className="text-label-2">Time</dt><dd className="font-medium">{SLOTS[selection.slot].start} to {SLOTS[selection.slot].end}</dd><dt className="text-label-2">Capacity</dt><dd>Up to {room.capacity} people</dd></dl>
      <details><summary className="press cursor-pointer py-2 text-sm font-medium text-accent">Room location</summary><RoomLocator roomId={room.id} /></details>
      {booked ? <p role="status" className="flex items-center gap-2 text-green"><Check size={18} /> Booked in this browser</p> : <>
        {clash && <p role="status" className="text-sm text-orange">This slot overlaps with {clash.label}. Check your schedule before booking.</p>}
        {(error || !rules.ok) && <p role="alert" className="text-sm text-red">{error || (!rules.ok ? rules.error : "")}</p>}
        <button type="button" disabled={busy || !hydrated || !rules.ok} onClick={confirm} className="press btn btn-primary min-h-11 disabled:opacity-40">{busy ? "Checking availability..." : "Confirm booking"}</button>
      </>}
      <button type="button" disabled={busy} onClick={() => { setError(""); updateWorkspaceContext(task.id, { kind: "library", selection: null, mine: booked, browseDate: selection.date }); }} className="press btn btn-plain min-h-11">{booked ? "View library rooms" : "Choose another room"}</button>
      <p className="t-caption">Availability is checked again before saving. No real library reservation is made.</p>
    </section>
  </>;
}
