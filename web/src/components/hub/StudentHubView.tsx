"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, CalendarDays, Shapes, CalendarRange, CheckSquare, ChevronDown, Landmark, Library, LifeBuoy, MapPin, Users, X } from "lucide-react";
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
import { DemoBadge, featureTitleStyle } from "@/components/ui/kit";
import { SPRING } from "@/lib/hooks";

const SECTIONS = [
  { id: "timetable", title: "Timetable", description: "Your week, class changes and calendar export.", icon: CalendarDays, tone: "green" },
  { id: "assignments", title: "Assignments", description: "Track coursework, deadlines and Moodle status.", icon: CheckSquare, tone: "cream" },
  { id: "map", title: "Campus map", description: "Search buildings, rooms and key campus places.", icon: MapPin, tone: "green" },
  { id: "courses", title: "Courses", description: "See your semester, degree outlook and GE credits.", icon: BookOpen, tone: "cream" },
  { id: "clubs", title: "Clubs & events", description: "Browse events, clubs and activities around campus.", icon: Users, tone: "green" },
  { id: "finance", title: "Finance", description: "Review balances, instalments and payment history.", icon: Landmark, tone: "cream" },
  { id: "bookings", title: "Bookings", description: "Reserve a library room, or ask for rooms and equipment for a club event.", icon: CalendarRange, tone: "green" },
  { id: "helpdesk", title: "Help desk", description: "Report a leak, air-con or other hostel fault as an AskA ticket.", icon: LifeBuoy, tone: "green" },
  { id: "electives", title: "GE planner", description: "Plan next semester's general electives, checked against your timetable and credits.", icon: Shapes, tone: "cream" },
] as const;

export type HubSection = (typeof SECTIONS)[number]["id"];

// Older links use section=library or section=events: both open Bookings on that tab.
type BookingTab = "library" | "events";
const BOOKING_TABS: { id: BookingTab; label: string; icon: typeof Library }[] = [
  { id: "library", label: "Library rooms", icon: Library },
  { id: "events", label: "Club events", icon: CalendarRange },
];
const isBookingTab = (value: string | null): value is BookingTab => value === "library" || value === "events";
const toSection = (value: string | null): HubSection | null => {
  if (isBookingTab(value)) return "bookings";
  return SECTIONS.some((section) => section.id === value) ? value as HubSection : null;
};

export function StudentHubView() {
  const params = useSearchParams();
  const reduceMotion = useReducedMotion();
  const rawSection = params.get("section");
  const selected = toSection(rawSection);
  const bookingTab: BookingTab = rawSection === "events" ? "events" : "library";
  const anchorRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const [navHeight, setNavHeight] = useState(0);
  const open = selected !== null;

  // Things that stick inside a section sit below the bar, so publish its height.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => setNavHeight(nav.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [open]);

  // Start each section from the top, and keep its button in view in the narrow scrolling row.
  useEffect(() => {
    const anchor = anchorRef.current;
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(".is-selected");
    if (!anchor || !nav || !active) return;
    const behavior = reduceMotion ? "auto" : "smooth";
    nav.scrollTo({ left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2 });
    window.scrollTo({ top: anchor.getBoundingClientRect().top + window.scrollY, behavior });
  }, [selected, reduceMotion]);

  const select = (id: HubSection | BookingTab | null) => {
    const next = new URLSearchParams(window.location.search);
    if (id === "bookings") next.set("section", bookingTab);
    else if (id) next.set("section", id); else next.delete("section");
    if (id === "events") { next.delete("room"); next.delete("date"); next.delete("slot"); }
    window.history.pushState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
  };

  return (
    <div className="hub-page" style={{ "--hub-nav-cover": `${open ? navHeight : 0}px` } as CSSProperties}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 pt-1 sm:mb-8">
        <div>
          <div className="mb-2 flex items-center gap-3"><p className="t-eyebrow">Your campus, in one place</p><DemoBadge /></div>
          <h1 className="t-display" style={featureTitleStyle}>Student hub</h1>
          <p className="t-sub mt-2 max-w-2xl">Choose a section to bring its full workspace into focus.</p>
        </div>
        {selected && (
          <button onClick={() => select(null)} className="press btn btn-plain" aria-label="Collapse selected section">
            <X size={16} /> Collapse
          </button>
        )}
      </header>

      {selected ? (
        <>
          <div ref={anchorRef} aria-hidden />
          <nav ref={navRef} className="hub-nav" aria-label="Student hub sections">
            {SECTIONS.map(({ id, title, icon: Icon }) => {
              const active = selected === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => select(active ? null : id)}
                  aria-expanded={active}
                  aria-controls="hub-content"
                  aria-pressed={active}
                  className={`hub-nav-item press ${active ? "is-selected" : ""}`}
                >
                  <Icon aria-hidden />
                  {title}
                </button>
              );
            })}
          </nav>
          <motion.section
            id="hub-content"
            key="hub-content"
            aria-live="polite"
            aria-label={`${SECTIONS.find((section) => section.id === selected)?.title} details`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={SPRING}
            className="hub-content-panel"
          >
            <div hidden={selected !== "timetable"}><TimetableView /></div>
            <div hidden={selected !== "assignments"}><AssignmentsView /></div>
            <div hidden={selected !== "map"}><MapView embedded /></div>
            <div hidden={selected !== "courses"}><CoursesView /></div>
            <div hidden={selected !== "clubs"}><ClubsView /></div>
            <div hidden={selected !== "finance"}><FinanceView /></div>
            {selected === "bookings" && (
              <>
                <div role="tablist" aria-label="Booking type" className="mb-4 flex flex-wrap gap-2">
                  {BOOKING_TABS.map(({ id, label, icon: Icon }) => (
                    <button key={id} type="button" role="tab" aria-selected={bookingTab === id} onClick={() => select(id)} className={`press btn btn-sm ${bookingTab === id ? "btn-primary" : "btn-plain"}`}>
                      <Icon size={15} aria-hidden /> {label}
                    </button>
                  ))}
                </div>
                {bookingTab === "library" ? <LibraryView key={params.toString()} /> : <EventsView />}
              </>
            )}
            {selected === "helpdesk" && <HelpDeskView />}
            {selected === "electives" && <ElectivesView />}
          </motion.section>
        </>
      ) : (
        <>
          <motion.div layout className="hub-grid" aria-label="Student hub sections">
            {SECTIONS.map(({ id, title, description, icon: Icon, tone }) => (
              <motion.button
                layout
                key={id}
                type="button"
                onClick={() => select(id)}
                aria-expanded={false}
                className={`hub-tile press hub-tile-${tone}`}
                initial={reduceMotion ? false : { opacity: 0, scale: 0.88, y: 24 }}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                whileHover={reduceMotion ? undefined : { scale: 1.045, y: -8, boxShadow: "0 22px 48px rgb(33 63 104 / 0.14)" }}
                whileFocus={reduceMotion ? undefined : { scale: 1.045, y: -8, boxShadow: "0 22px 48px rgb(33 63 104 / 0.14)" }}
                viewport={{ once: true, amount: 0.6 }}
                transition={reduceMotion ? { duration: 0 } : SPRING}
              >
                <motion.span layout className="hub-tile-icon"><Icon aria-hidden /></motion.span>
                <motion.span layout className="hub-tile-copy">
                  <span className="hub-tile-title" style={{ fontFamily: '"Abril Fatface", Georgia, serif', fontWeight: 700, letterSpacing: "0.01em", WebkitTextStroke: "0.25px currentColor" }}>{title}</span>
                  <span className="hub-tile-summary">{description}</span>
                </motion.span>
                <motion.span layout className="hub-tile-chevron" aria-hidden><ChevronDown /></motion.span>
              </motion.button>
            ))}
          </motion.div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 flex items-center gap-2 px-1 text-sm text-label-2">
            Select a tile to open its details.
          </motion.p>
        </>
      )}
    </div>
  );
}
