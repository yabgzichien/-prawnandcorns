"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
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
import { DemoBadge, featureTitleStyle, SkipStaggerEntrance } from "@/components/ui/kit";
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
  const navRef = useRef<HTMLElement>(null);
  const [navHeight, setNavHeight] = useState(0);
  const open = selected !== null;

  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const media = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    const hide = () => { delete grid.dataset.lit; };
    const move = (event: PointerEvent) => {
      if (!media.matches || event.pointerType !== "mouse") return hide();
      for (const tile of grid.querySelectorAll<HTMLElement>(".hub-tile")) {
        const rect = tile.getBoundingClientRect();
        tile.style.setProperty("--spot-x", (event.clientX - rect.left) + "px");
        tile.style.setProperty("--spot-y", (event.clientY - rect.top) + "px");
      }
      grid.dataset.lit = "";
    };
    grid.addEventListener("pointermove", move);
    grid.addEventListener("pointerdown", move);
    grid.addEventListener("pointerleave", hide);
    grid.addEventListener("pointercancel", hide);
    media.addEventListener("change", hide);
    return () => {
      grid.removeEventListener("pointermove", move);
      grid.removeEventListener("pointerdown", move);
      grid.removeEventListener("pointerleave", hide);
      grid.removeEventListener("pointercancel", hide);
      media.removeEventListener("change", hide);
    };
  }, [open]);

  const contentRef = useRef<HTMLDivElement>(null);
  const panelHeight = useMotionValue(0);
  const [visited, setVisited] = useState<HubSection[]>([]);
  const [lastSelected, setLastSelected] = useState(selected);
  if (selected !== lastSelected) {
    setLastSelected(selected);
    if (!selected) setVisited([]);
    else if (lastSelected && !visited.includes(lastSelected)) setVisited([...visited, lastSelected]);
  }

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) {
      panelHeight.jump(0);
      return;
    }
    const frame = content.parentElement!;
    let lastTarget = -1;
    const measure = () => {
      const target = content.offsetHeight;
      if (lastTarget === target) return;
      lastTarget = target;
      frame.style.overflow = reduceMotion ? "visible" : "clip";
      if (reduceMotion) panelHeight.jump(target);
      else animate(panelHeight, target, {
        duration: 0.18, ease: [0.2, 0.8, 0.25, 1],
        onComplete: () => { frame.style.overflow = "visible"; },
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => { observer.disconnect(); panelHeight.stop(); };
  }, [selected, reduceMotion, panelHeight]);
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

  // Keep the selected button in view in the narrow scrolling row.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(".is-selected");
    if (!nav || !active) return;
    const behavior = reduceMotion ? "auto" : "smooth";
    nav.scrollTo({ behavior, left: active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2 });
  }, [selected, reduceMotion]);

  const select = (id: HubSection | BookingTab | null) => {
    const next = new URLSearchParams(window.location.search);
    if (id === "bookings") next.set("section", bookingTab);
    else if (id) next.set("section", id); else next.delete("section");
    if (id === "events") { next.delete("room"); next.delete("date"); next.delete("slot"); }
    window.history.pushState(null, "", `${window.location.pathname}${next.size ? `?${next}` : ""}`);
  };

  const views = {
    timetable: <TimetableView />, assignments: <AssignmentsView />, map: <MapView embedded />,
    courses: <CoursesView />, clubs: <ClubsView />, finance: <FinanceView />,
    bookings: (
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
    ),
    helpdesk: <HelpDeskView />, electives: <ElectivesView />,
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
          <nav ref={navRef} className="hub-nav" aria-label="Student hub sections">
            {SECTIONS.map(({ id, title, icon: Icon }) => {
              const active = selected === id;
              return (
                <motion.button
                  layout={reduceMotion ? false : "position"}
                  initial={reduceMotion || active ? false : { y: 3 }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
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
                </motion.button>
              );
            })}
          </nav>
          <motion.section
            id="hub-content"
            key="hub-content"
            aria-live="polite"
            aria-label={`${SECTIONS.find((section) => section.id === selected)?.title} details`}
            style={{ height: panelHeight }}
            className="relative"
          >
            <div ref={contentRef} className="relative">
              {SECTIONS.map(({ id }) => {
                const active = selected === id;
                const keepMounted = visited.includes(id) && ["timetable", "assignments", "map", "courses", "clubs", "finance"].includes(id);

                return (
                  <div key={id} inert={!active} aria-hidden={!active} className={active ? undefined : "hub-outgoing"}>
                    <AnimatePresence>
                      {(active || keepMounted) && (
                        <motion.div
                          className="hub-content-panel hub-content-inner"
                          initial={reduceMotion ? false : { visibility: active ? "visible" : "hidden", opacity: 0.5, y: -12 }}
                          animate={active ? { visibility: "visible", opacity: 1, y: 0 } : { opacity: 0, y: reduceMotion ? 0 : -12, transitionEnd: { visibility: "hidden" } }}
                          exit={{ opacity: 0, y: reduceMotion ? 0 : -12 }}
                          transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.2, 0.8, 0.25, 1] }}
                        >
                          <SkipStaggerEntrance.Provider value={true}>{views[id]}</SkipStaggerEntrance.Provider>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.section>
        </>
      ) : (
        <>
          <div ref={gridRef} className="hub-grid" aria-label="Student hub sections">
            {SECTIONS.map(({ id, title, description, icon: Icon, tone }) => (
              <motion.button
                initial={{ opacity: 0, scale: 0.88, y: 24 }}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                whileHover={{ scale: 1.045, y: -8 }}
                whileFocus={{ scale: 1.045, y: -8 }}
                viewport={{ once: true, amount: 0.6 }}
                transition={SPRING}
                key={id}
                type="button"
                onClick={() => select(id)}
                aria-expanded={false}
                className={`hub-tile hub-tile-${tone}`}
              >
                <span className="hub-tile-icon"><Icon aria-hidden /></span>
                <span className="hub-tile-copy">
                  <span className="hub-tile-title" style={{ fontFamily: '"Abril Fatface", Georgia, serif', fontWeight: 700, letterSpacing: "0.01em", WebkitTextStroke: "0.25px currentColor" }}>{title}</span>
                  <span className="hub-tile-summary">{description}</span>
                </span>
                <span className="hub-tile-chevron" aria-hidden><ChevronDown /></span>
              </motion.button>
            ))}
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 flex items-center gap-2 px-1 text-sm text-label-2">
            Select a tile to open its details.
          </motion.p>
        </>
      )}
    </div>
  );
}
