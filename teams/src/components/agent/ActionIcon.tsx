import {
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Clock,
  Compass,
  DoorOpen,
  GitBranch,
  GraduationCap,
  HeartHandshake,
  ListTodo,
  Mail,
  MapPin,
  Receipt,
  SlidersHorizontal,
  Ticket,
  UserX,
  Users,
  Wrench,
} from "lucide-react";
import type { ActionIconId } from "@/lib/agent-actions";

export function ActionIcon({
  name,
  size = 16,
  className = "",
}: {
  name: ActionIconId;
  size?: number;
  className?: string;
}) {
  const props = { size, strokeWidth: 1.75, className, "aria-hidden": true as const };
  switch (name) {
    case "clock": return <Clock {...props} />;
    case "calendar-clock": return <CalendarClock {...props} />;
    case "calendar-days": return <CalendarDays {...props} />;
    case "calendar-plus": return <CalendarPlus {...props} />;
    case "bell": return <Bell {...props} />;
    case "list-todo": return <ListTodo {...props} />;
    case "book-open": return <BookOpen {...props} />;
    case "graduation-cap": return <GraduationCap {...props} />;
    case "compass": return <Compass {...props} />;
    case "user-x": return <UserX {...props} />;
    case "door-open": return <DoorOpen {...props} />;
    case "calendar-check": return <CalendarCheck {...props} />;
    case "map-pin": return <MapPin {...props} />;
    case "users": return <Users {...props} />;
    case "wrench": return <Wrench {...props} />;
    case "mail": return <Mail {...props} />;
    case "receipt": return <Receipt {...props} />;
    case "git-branch": return <GitBranch {...props} />;
    case "calendar-range": return <CalendarRange {...props} />;
    case "ticket": return <Ticket {...props} />;
    case "heart-handshake": return <HeartHandshake {...props} />;
    case "sliders-horizontal": return <SlidersHorizontal {...props} />;
  }
}
