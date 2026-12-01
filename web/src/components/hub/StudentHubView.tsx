"use client";

import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen, CalendarDays, Shapes, CalendarRange, CheckSquare, ChevronRight, Landmark, Library, LifeBuoy, MapPin, Users, ChevronUp } from "lucide-react";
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
import { DemoBadge, SkipStaggerEntrance } from "@/components/ui/kit";
import { SPRING } from "@/lib/hooks";

const SECTIONS = [
  { id: "timetable", category: "academics", title: "Timetable", description: "Your week, class changes and calendar export.", icon: CalendarDays, tone: "green" },
  { id: "assignments", category: "academics", title: "Assignments", description: "Track coursework, deadlines and Moodle status.", icon: CheckSquare, tone: "cream" },
  { id: "map", category: "campus", title: "Campus map", description: "Search buildings, rooms and key campus places.", icon: MapPin, tone: "green" },
  { id: "courses", category: "academics", title: "Courses", description: "See your semester, degree outlook and GE credits.", icon: BookOpen, tone: "cream" },
  { id: "clubs", category: "campus", title: "Clubs & events", description: "Browse events, clubs and activities around campus.", icon: Users, tone: "green" },
  { id: "finance", category: "services", title: "Finance", description: "Review balances, instalments and payment history.", icon: Landmark, tone: "cream" },
  { id: "bookings", category: "campus", title: "Bookings", description: "Reserve a library room, or ask for rooms and equipment for a club event.", icon: CalendarRange, tone: "green" },
  { id: "helpdesk", category: "services", title: "Help desk", description: "Report a leak, air-con or other hostel fault as an AskA ticket.", icon: LifeBuoy, tone: "green" },
  { id: "electives", category: "academics", title: "GE planner", description: "Plan next semester's general electives, checked against your timetable and credits.", icon: Shapes, tone: "cream" },
] as const;

type HubCategory = "all" | "academics" | "campus" | "services";
const CATEGORY_FILTERS: { id: HubCategory; label: string }[] = [
  { id: "all", label: "All" },
  { id: "academics", label: "Academics" },
  { id: "campus", label: "Campus life" },
  { id: "services", label: "Services" },
];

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
  const [category, setCategory] = useState<HubCategory>("all");
  const open = selected !== null;
  const visibleSections = category === "all" ? SECTIONS : SECTIONS.filter((s) => s.category === category);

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
      const mapOwnsHeight = selected === "map";
      frame.style.overflow = reduceMotion || mapOwnsHeight ? "visible" : "clip";
      if (reduceMotion || mapOwnsHeight) panelHeight.jump(target);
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
      <header className="workspace-header relative">
        <div className={`workspace-header-copy ${selected ? "pr-14" : ""}`}>
          <div className="mb-2 flex flex-wrap items-center gap-2"><p className="t-eyebrow">Your campus, in one place</p><DemoBadge /></div>
          <h1 className="workspace-title">Student hub</h1>
          <p className="t-sub mt-2 max-w-2xl">Choose a campus service.</p>
        </div>
        {selected && (
          <button onClick={() => select(null)} className="press glass grid h-11 w-11 place-items-center rounded-full absolute right-0 top-9 sm:top-5" aria-label="Collapse selected section" title="Collapse section">
            <ChevronUp size={20} />
          </button>
        )}
      </header>

      {selected ? (
        <>
          <nav
            ref={navRef}
            className="hub-nav"
            aria-label="Student hub sections"
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
              const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>(".hub-nav-item"));
              const current = document.activeElement instanceof HTMLButtonElement ? items.indexOf(document.activeElement) : -1;
              if (current < 0 || items.length === 0) return;
              e.preventDefault();
              const nextIdx = e.key === "Home"
                ? 0
                : e.key === "End"
                  ? items.length - 1
                  : (current + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
              items[nextIdx]?.focus();
            }}
          >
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
          <div role="group" aria-label="Filter campus services" className="mb-3 flex max-w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {CATEGORY_FILTERS.map((f) => {
              const count = f.id === "all" ? SECTIONS.length : SECTIONS.filter((s) => s.category === f.id).length;
              const activeFilter = category === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={activeFilter}
                  onClick={() => setCategory(f.id)}
                  className={`press inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${activeFilter ? "bg-accent text-accent-fg" : "bg-surface text-label-2 ring-1 ring-sep hover:bg-surface-2 hover:text-label"}`}
                >
                  <span>{f.label}</span>
                  <span className={`tnum text-[0.7rem] ${activeFilter ? "opacity-85" : "text-label-3"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          <div ref={gridRef} className="hub-grid" aria-label="Student hub sections">
            {visibleSections.map(({ id, title, description, icon: Icon, tone }) => (
              <motion.button
                initial={false}
                whileInView={{ opacity: 1, scale: 1, y: 0 }}
                whileHover={reduceMotion ? undefined : { scale: 1.005 }}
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
                  <span className="hub-tile-title">{title}</span>
                  <span className="hub-tile-summary">{description}</span>
                </span>
                <span className="hub-tile-chevron" aria-hidden><ChevronRight /></span>
              </motion.button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
