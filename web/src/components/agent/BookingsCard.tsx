"use client";

import { useBookingClock } from "@/lib/library/useBookingClock";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createWorkspaceTask } from "@/lib/workspace-task";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, MapPin } from "lucide-react";
import { getMyLibraryBookings, type BookingFilter, type BookingViewStatus, type MyLibraryBookingsResult } from "@/lib/library/bookings";
import { useApp } from "@/lib/state";
import { timeOf } from "@/lib/time";
import { cancelDeadline } from "@/lib/library/policy";
import { getTriggeredEvents } from "@/lib/world/storage";
import { Pill } from "@/components/ui/kit";

const STATUS_LABEL: Record<BookingViewStatus, string> = {
  "in-progress": "In progress",
  upcoming: "Upcoming",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_TONE: Record<BookingViewStatus, "green" | "blue" | "orange" | "red"> = {
  "in-progress": "green",
  upcoming: "blue",
  completed: "orange",
  cancelled: "red",
};

const BASE_FILTERS: { id: BookingFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "upcoming", label: "Upcoming" },
  { id: "recent", label: "Recent" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

/** Compact interactive view of the student's saved and cancelled library bookings. Read-only unless the student explicitly confirms cancelling a row. */
export function BookingsCard({ result, onNavigate, historical, conversationId }: { result: MyLibraryBookingsResult; onNavigate: () => void; historical?: boolean; conversationId?: string }) {
  const now = useBookingClock();
  const router = useRouter();
  const { hydrated, bookings, cancelledBookings, cancelLibraryBooking } = useApp();
  const [filter, setFilter] = useState<BookingFilter>(result.filter);
  const [dateFilter, setDateFilter] = useState<string | undefined>(result.dateFilter);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string>("");

  const live = useMemo(() => {
    if (!hydrated) {
      return result;
    }
    return getMyLibraryBookings({
      bookings,
      cancelledBookings,
      events: getTriggeredEvents(),
      filter,
      date: dateFilter,
      now,
    });
  }, [hydrated, bookings, cancelledBookings, filter, dateFilter, result, now]);

  const hasAny = live.activeCount > 0 || live.completedCount > 0 || live.cancelledCount > 0;
  const visibleFilters = BASE_FILTERS.filter((f) => f.id !== "completed" || live.completedCount > 0 || filter === "completed");
  const showRolePills =
    live.activeCount + live.completedCount > 1 &&
    Boolean(live.mostRecentBooking && live.nextScheduledBooking && live.mostRecentBooking.id !== live.nextScheduledBooking.id);

  return (
    <section className="overflow-hidden rounded-2xl bg-surface" aria-label="Your library room bookings">
      <div className="flex flex-wrap items-center gap-2 border-b border-sep px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-[0.95rem] font-semibold">
            <CalendarClock size={15} className="shrink-0 text-accent" aria-hidden="true" />
            <span>Your library bookings</span>
            {historical && <Pill tone="teal">Live browser state</Pill>}
          </h3>
          <p className="t-caption">
            {live.activeCount} active{live.completedCount > 0 ? `, ${live.completedCount} completed` : ""}{live.cancelledCount > 0 ? `, ${live.cancelledCount} cancelled` : ""}
          </p>
          {historical && (live.activeCount !== result.activeCount || live.cancelledCount !== result.cancelledCount) && (
            <p className="mt-0.5 text-[0.75rem] font-medium text-accent">Updated from your latest browser bookings since this message.</p>
          )}
        </div>
        {conversationId ? <button type="button" className="press btn btn-sm btn-plain" onClick={() => { const task = createWorkspaceTask(conversationId, { kind: "library", selection: null, mine: true }); onNavigate(); router.push("/workspace?task=" + task.id); }}>Library rooms</button> : <Link href="/hub?section=library" onClick={onNavigate} className="press btn btn-sm btn-plain">Library rooms</Link>}
      </div>

      {hasAny && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-sep px-3.5 py-2" role="group" aria-label="Filter library bookings">
          {visibleFilters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => { setFilter(f.id); setConfirmId(null); setError(""); }}
                className={`press rounded-full px-2.5 py-1 text-[0.75rem] font-semibold ${active ? "bg-accent text-accent-fg" : "bg-surface-2 text-label-2"}`}
              >
                {f.label}
              </button>
            );
          })}
          {dateFilter && (
            <button
              type="button"
              onClick={() => { setDateFilter(undefined); setConfirmId(null); setError(""); }}
              className="press ml-auto rounded-full bg-surface-2 px-2.5 py-1 text-[0.75rem] font-semibold text-accent"
            >
              Show all dates ({live.dateFilterLabel})
            </button>
          )}
        </div>
      )}

      {live.items.length === 0 ? (
        <div className="space-y-2 px-3.5 py-3.5 text-[0.88rem] text-label-2" role="status">
          <p>{live.message}</p>
          {dateFilter && hasAny && (
            <button
              type="button"
              onClick={() => { setDateFilter(undefined); setError(""); }}
              className="press btn btn-sm btn-plain"
            >
              Show all dates
            </button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-sep">
          {live.items.map((item) => {
            const mapHref = `/hub?section=library&room=${item.roomId}&date=${item.date}&slot=${item.slot}`;
            const confirming = confirmId === item.id;
            const isNext = showRolePills && live.nextScheduledBooking?.id === item.id;
            const isRecent = showRolePills && live.mostRecentBooking?.id === item.id;
            return (
              <li key={`${item.status}-${item.id}`} className="flex flex-wrap items-start gap-3 px-3.5 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[0.95rem] font-semibold text-label">
                      {item.roomId}, {item.roomName}
                    </span>
                    <Pill tone={STATUS_TONE[item.status]}>{STATUS_LABEL[item.status]}</Pill>
                    {isNext && <Pill tone="green">Next up</Pill>}
                    {isRecent && <Pill tone="orange">Most recent</Pill>}
                    {item.closedRemark && (
                      <Pill tone="red">
                        <AlertTriangle size={11} className="mr-1 inline" aria-hidden="true" />
                        {item.closedRemark}
                      </Pill>
                    )}
                  </div>
                  <p className="text-[0.85rem] font-medium text-label">
                    {item.dateLabel}, {item.startTime} to {item.endTime}
                  </p>
                  <p className="t-caption">{item.location}</p>
                  {item.status !== "cancelled" && (
                    <p className="t-caption">
                      {item.canCancel
                        ? `Cancel by ${timeOf(cancelDeadline(item))} (Malaysia time).`
                        : `Cancellation closed at ${timeOf(cancelDeadline(item))} (Malaysia time).`}
                    </p>
                  )}
                </div>

                {item.status !== "cancelled" && item.status !== "completed" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={mapHref} onClick={onNavigate} className="press btn btn-sm btn-plain">
                      <MapPin size={14} aria-hidden="true" /> Map
                    </Link>
                    {item.canCancel && !confirming && (
                      <button
                        type="button"
                        onClick={() => { setConfirmId(item.id); setError(""); }}
                        className="press btn btn-sm btn-plain text-red"
                      >
                        Cancel booking
                      </button>
                    )}
                    {confirming && item.canCancel && (
                      <div className="flex items-center gap-1.5" role="group" aria-label={`Confirm cancelling ${item.roomId}`}>
                        <button
                          type="button"
                          onClick={() => {
                            const res = cancelLibraryBooking(item.id);
                            if (!res.ok) setError(res.error);
                            else setError("");
                            setConfirmId(null);
                          }}
                          className="press btn btn-sm btn-primary"
                        >
                          Confirm cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="press btn btn-sm btn-plain"
                        >
                          Keep
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && <p className="border-t border-sep px-3.5 py-2.5 text-[0.82rem] text-red" role="alert">{error}</p>}
      <p className="t-caption border-t border-sep px-3.5 py-2.5">
        Read from bookings saved in this browser. Bookings outside Compass are not visible. Nothing changes unless you confirm.
      </p>
    </section>
  );
}
