import { BookOpen, CalendarDays, CalendarRange, CheckSquare, Landmark, LifeBuoy, MapPin, Shapes, Users } from "lucide-react";

/**
 * The campus tools. They open from the assistant on Today (there is no Student hub page any more), each in its own
 * workspace at /hub?section=<id>, which older links and the agent's cards still use.
 */
export const SECTIONS = [
  { id: "timetable", title: "Timetable", description: "Your week, class changes and calendar export.", icon: CalendarDays },
  { id: "assignments", title: "Assignments", description: "Track coursework, deadlines and Moodle status.", icon: CheckSquare },
  { id: "map", title: "Campus map", description: "Search buildings, rooms and key campus places.", icon: MapPin },
  { id: "courses", title: "Courses", description: "See your semester, degree outlook and GE credits.", icon: BookOpen },
  { id: "clubs", title: "Clubs & events", description: "Browse events, clubs and activities around campus.", icon: Users },
  { id: "finance", title: "Finance", description: "Review balances, instalments and payment history.", icon: Landmark },
  { id: "bookings", title: "Bookings", description: "Reserve a library room, or ask for rooms and equipment for a club event.", icon: CalendarRange },
  { id: "helpdesk", title: "Help desk", description: "Report a leak, air-con or other hostel fault as an AskA ticket.", icon: LifeBuoy },
  { id: "electives", title: "GE planner", description: "Plan next semester's general electives, checked against your timetable and credits.", icon: Shapes },
] as const;

export type HubSection = (typeof SECTIONS)[number]["id"];

/** Where a tool opens. Bookings opens on its library tab. */
export const toolHref = (id: HubSection): string => `/hub?section=${id === "bookings" ? "library" : id}`;
