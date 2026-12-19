"use client";

import { CalendarRange, Library } from "lucide-react";
import { AssignmentsView } from "@/components/pages/AssignmentsView";
import { ClubsView } from "@/components/pages/ClubsView";
import { CoursesView } from "@/components/pages/CoursesView";
import { FinanceView } from "@/components/pages/FinanceView";
import { LibraryView } from "@/components/library/LibraryView";
import { HelpDeskView } from "@/components/helpdesk/HelpDeskView";
import { EventsView } from "@/components/events/EventsView";
import { ElectivesView } from "@/components/electives/ElectivesView";
import { TimetableView } from "@/components/pages/TimetableView";
import { MapView } from "@/components/map/MapView";
import { updateWorkspaceContext, type WorkspaceTask } from "@/lib/workspace-task";
import { LibraryWorkspace } from "@/components/workspace/LibraryWorkspace";
import type { HubSection } from "./sections";

export type BookingTab = "library" | "events";
const BOOKING_TABS: { id: BookingTab; label: string; icon: typeof Library }[] = [
  { id: "library", label: "Library rooms", icon: Library },
  { id: "events", label: "Club events", icon: CalendarRange },
];

/** One campus tool's workspace. Used in the chat (as a card) and on its own page at /hub?section=<id>. */
export function ToolView({
  section,
  bookingTab = "library",
  onBookingTab,
  libraryKey,
  task,
  mapFocus,
  mapWalk,
}: {
  section: HubSection;
  bookingTab?: BookingTab;
  onBookingTab?: (tab: BookingTab) => void;
  libraryKey?: string;
  task?: WorkspaceTask | null;
  mapFocus?: string;
  mapWalk?: { to: string; from?: string } | null;
}) {
  switch (section) {
    case "timetable": return task?.kind === "timetable" ? <TimetableView initialDay={task.day} onDayChange={day => updateWorkspaceContext(task.id, { kind: "timetable", day })} /> : <TimetableView />;
    case "assignments": return task?.kind === "assignments" ? <AssignmentsView initialAssignmentIds={task.assignmentIds} initialShowAll={task.showAll} initialFilter={task.filter} onContextChange={(showAll, filter) => updateWorkspaceContext(task.id, { kind: "assignments", showAll, filter })} /> : <AssignmentsView />;
    case "map": return task?.kind === "map" ? <MapView embedded initialFocus={mapFocus ?? task.destination} initialWalk={mapWalk} onDestinationChange={destination => updateWorkspaceContext(task.id, { kind: "map", destination })} /> : <MapView embedded initialFocus={mapFocus} initialWalk={mapWalk} />;
    case "courses": return <CoursesView />;
    case "clubs": return <ClubsView />;
    case "finance": return <FinanceView />;
    case "helpdesk": return <HelpDeskView />;
    case "electives": return <ElectivesView />;
    case "bookings":
      return (
        <>
          <div role="tablist" aria-label="Booking type" className="mb-4 flex flex-wrap gap-2">
            {BOOKING_TABS.map(({ id, label, icon: Icon }) => (
              <button key={id} data-live-control={id === "library" ? "library_rooms" : "club_events"} type="button" role="tab" aria-selected={bookingTab === id} onClick={() => onBookingTab?.(id)} className={`press btn btn-sm ${bookingTab === id ? "btn-primary" : "btn-plain"}`}>
                <Icon size={15} aria-hidden /> {label}
              </button>
            ))}
          </div>
          {bookingTab === "library" ? (task?.kind === "library" ? <LibraryWorkspace task={task} /> : <LibraryView key={libraryKey} />) : <EventsView />}
        </>
      );
  }
}
