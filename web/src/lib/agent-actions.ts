export type ActionCategoryId = "plan" | "academic" | "campus" | "explore";

export type ActionMode = "run" | "prefill";

export type ActionIconId =
  | "clock"
  | "calendar-clock"
  | "calendar-days"
  | "calendar-plus"
  | "bell"
  | "list-todo"
  | "book-open"
  | "graduation-cap"
  | "compass"
  | "user-x"
  | "door-open"
  | "calendar-check"
  | "map-pin"
  | "users"
  | "wrench"
  | "mail"
  | "receipt"
  | "git-branch"
  | "calendar-range"
  | "ticket"
  | "heart-handshake"
  | "sliders-horizontal";

export type AgentAction = {
  id: string;
  label: string;
  description: string;
  category: ActionCategoryId;
  icon: ActionIconId;
  mode: ActionMode;
  prompt: string;
  prefillHint?: string;
};

export type QuickActionContext = {
  pathname: string;
  hubSection?: string | null;
  bookingsCount: number;
  joinedClubsCount: number;
  urgentDeadlinesCount: number;
  hasScheduleChanges: boolean;
};

export type FollowUpAction = {
  label: string;
  prompt: string;
  mode: ActionMode;
  prefillHint?: string;
};

export const ACTION_CATEGORIES: ReadonlyArray<{ id: ActionCategoryId; label: string }> = [
  { id: "plan", label: "Plan & organise" },
  { id: "academic", label: "Academic" },
  { id: "campus", label: "Campus services" },
  { id: "explore", label: "Explore possibilities" },
];

export const AGENT_ACTIONS: ReadonlyArray<AgentAction> = [
  { id: "plan-goal", label: "Plan a task", description: "Find study time before a deadline", category: "plan", icon: "calendar-clock", mode: "prefill", prompt: "Help me finish ", prefillHint: "Add the task, deadline and time needed." },
  { id: "assess-commitment", label: "Check a commitment", description: "See whether a new responsibility fits", category: "explore", icon: "heart-handshake", mode: "prefill", prompt: "Is it a good idea to take on ", prefillHint: "Describe the role or commitment and expected time." },
  { id: "remember-routine", label: "Remember a routine", description: "Keep regular time free when planning", category: "plan", icon: "calendar-range", mode: "prefill", prompt: "Remember that I ", prefillHint: "Describe the routine, days and times." },
  {
    id: "plan-break",
    label: "Plan a break",
    description: "Check if a break or meal fits before class",
    category: "plan",
    icon: "clock",
    mode: "run",
    prompt: "I have 45 minutes free, can I eat at D6?",
  },
  {
    id: "recover-day",
    label: "Recover my day",
    description: "Resolve schedule conflicts today",
    category: "plan",
    icon: "calendar-clock",
    mode: "run",
    prompt: "Help me recover my day and resolve schedule conflicts",
  },
  {
    id: "plan-week",
    label: "Plan my week",
    description: "Draft a study plan around deadlines",
    category: "plan",
    icon: "calendar-days",
    mode: "run",
    prompt: "Help me plan my week around my deadlines",
  },
  {
    id: "add-event",
    label: "Add to calendar",
    description: "Save a personal event with date and time",
    category: "plan",
    icon: "calendar-plus",
    mode: "prefill",
    prompt: "Add to my calendar: ",
    prefillHint: "Add the event name, day and time, then press Enter.",
  },
  {
    id: "set-reminder",
    label: "Set a reminder",
    description: "Add a task or reminder to your list",
    category: "plan",
    icon: "bell",
    mode: "prefill",
    prompt: "Remind me to ",
    prefillHint: "Type what to remember and when, then press Enter.",
  },
  {
    id: "upcoming-deadlines",
    label: "Upcoming deadlines",
    description: "See assignments due soon",
    category: "academic",
    icon: "list-todo",
    mode: "run",
    prompt: "What's due this week?",
  },
  {
    id: "check-class",
    label: "Check next class",
    description: "Check timetable status and notices",
    category: "academic",
    icon: "book-open",
    mode: "run",
    prompt: "Is my 2pm class still on?",
  },
  {
    id: "exam-dates",
    label: "Next exam",
    description: "Check exam schedule and revision week",
    category: "academic",
    icon: "graduation-cap",
    mode: "run",
    prompt: "When is my next exam? Is it revision week yet?",
  },
  {
    id: "find-electives",
    label: "Find electives",
    description: "Match GE courses to your timetable",
    category: "academic",
    icon: "compass",
    mode: "prefill",
    prompt: "Which electives fit my timetable? I need 4 credits and like ",
    prefillHint: "Add your interests or preferred topics, then press Enter.",
  },
  {
    id: "report-absence",
    label: "Lecturer absent",
    description: "Plan around a missed class",
    category: "academic",
    icon: "user-x",
    mode: "prefill",
    prompt: "My lecturer is absent for ",
    prefillHint: "Add the course or lecturer name, then press Enter.",
  },
  {
    id: "book-room",
    label: "Book study room",
    description: "Search available library study rooms",
    category: "campus",
    icon: "door-open",
    mode: "prefill",
    prompt: "Book a study room for 2 people on ",
    prefillHint: "Add the day, time and group size, then press Enter.",
  },
  {
    id: "my-bookings",
    label: "My room bookings",
    description: "View active and cancelled room bookings",
    category: "campus",
    icon: "calendar-check",
    mode: "run",
    prompt: "What study rooms have I booked?",
  },
  {
    id: "find-room",
    label: "Find a room",
    description: "Locate rooms and walking time on campus",
    category: "campus",
    icon: "map-pin",
    mode: "prefill",
    prompt: "Where is ",
    prefillHint: "Add a room code or building name, then press Enter.",
  },
  {
    id: "my-clubs",
    label: "My clubs",
    description: "Check saved club interests and waitlists",
    category: "campus",
    icon: "users",
    mode: "run",
    prompt: "What clubs have I joined?",
  },
  {
    id: "report-fault",
    label: "Report hostel issue",
    description: "Draft an AskA help desk ticket",
    category: "campus",
    icon: "wrench",
    mode: "prefill",
    prompt: "Report a hostel maintenance issue in room ",
    prefillHint: "Add your room number and issue details, then press Enter.",
  },
  {
    id: "finance-email",
    label: "Draft Finance email",
    description: "Prepare a draft email without sending",
    category: "campus",
    icon: "mail",
    mode: "prefill",
    prompt: "Draft an email to Finance about ",
    prefillHint: "Add your fee question or topic, then press Enter.",
  },
  {
    id: "tuition-invoice",
    label: "Tuition invoice",
    description: "Locate your demo fee invoice",
    category: "campus",
    icon: "receipt",
    mode: "run",
    prompt: "Find my tuition invoice and download it",
  },
  {
    id: "what-if-event",
    label: "Test a plan change",
    description: "Simulate schedule impact before saving",
    category: "explore",
    icon: "git-branch",
    mode: "prefill",
    prompt: "What if I ",
    prefillHint: "Describe a hypothetical change to test without saving.",
  },
  {
    id: "what-if-club",
    label: "Try club night what-if",
    description: "Demo: compare free time for tonight's event",
    category: "explore",
    icon: "calendar-range",
    mode: "run",
    prompt: "What if I attend the club event tonight?",
  },
  {
    id: "check-event-fit",
    label: "Check event fit",
    description: "Check clashes with classes or deadlines",
    category: "explore",
    icon: "ticket",
    mode: "prefill",
    prompt: "Can I fit this event into my schedule? ",
    prefillHint: "Paste the event details or attach a poster, then press Enter.",
  },
  {
    id: "match-clubs",
    label: "Match clubs",
    description: "Discover matching campus societies",
    category: "explore",
    icon: "heart-handshake",
    mode: "prefill",
    prompt: "Which clubs fit my interests in ",
    prefillHint: "Add one or two interests, then press Enter.",
  },
  {
    id: "customise-home",
    label: "Customise dashboard",
    description: "Show or hide Home dashboard cards",
    category: "explore",
    icon: "sliders-horizontal",
    mode: "prefill",
    prompt: "Customise my dashboard: ",
    prefillHint: "Say which Home cards to show or hide, then press Enter.",
  },
];

const ACTION_BY_ID = new Map(AGENT_ACTIONS.map((action) => [action.id, action]));

function pickActions(ids: readonly string[]): AgentAction[] {
  return ids
    .map((id) => ACTION_BY_ID.get(id))
    .filter((action): action is AgentAction => Boolean(action));
}

function normalizedRoute(ctx: QuickActionContext): string {
  const path = ctx.pathname.split("?")[0] || "/";
  if (path === "/hub" && ctx.hubSection) {
    return `/hub:${ctx.hubSection.toLowerCase()}`;
  }
  return path;
}

export function selectQuickActions(ctx: QuickActionContext): AgentAction[] {
  const route = normalizedRoute(ctx);

  if (route === "/") {
    if (ctx.bookingsCount > 0 && !ctx.hasScheduleChanges) {
      return pickActions(["plan-break", "recover-day", "my-bookings", "upcoming-deadlines"]);
    }
    return pickActions(["plan-break", "recover-day", "plan-week", "upcoming-deadlines"]);
  }

  if (route === "/timetable" || route === "/hub:timetable") {
    return pickActions(["check-class", "recover-day", "plan-break", "report-absence"]);
  }

  if (route === "/assignments" || route === "/hub:assignments") {
    return pickActions(["upcoming-deadlines", "plan-week", "what-if-event", "set-reminder"]);
  }

  if (route === "/map" || route === "/hub:map") {
    return pickActions(["find-room", "plan-break", "book-room", "check-class"]);
  }

  if (route === "/library" || route === "/hub:library") {
    return ctx.bookingsCount > 0
      ? pickActions(["my-bookings", "book-room", "plan-break", "upcoming-deadlines"])
      : pickActions(["book-room", "my-bookings", "plan-break", "upcoming-deadlines"]);
  }

  if (route === "/clubs" || route === "/hub:clubs" || route === "/hub:events") {
    return ctx.joinedClubsCount > 0
      ? pickActions(["my-clubs", "what-if-club", "match-clubs", "check-event-fit"])
      : pickActions(["match-clubs", "my-clubs", "what-if-club", "check-event-fit"]);
  }

  if (route === "/courses" || route === "/hub:courses" || route === "/hub:electives") {
    return pickActions(["find-electives", "exam-dates", "upcoming-deadlines", "plan-week"]);
  }

  if (route === "/finance" || route === "/hub:finance") {
    return pickActions(["tuition-invoice", "finance-email", "upcoming-deadlines", "set-reminder"]);
  }

  if (route === "/mail" || route === "/hub:mail") {
    return pickActions(["finance-email", "recover-day", "upcoming-deadlines", "set-reminder"]);
  }

  if (route === "/helpdesk" || route === "/hub:helpdesk") {
    return pickActions(["report-fault", "find-room", "book-room", "set-reminder"]);
  }

  return pickActions(["plan-break", "recover-day", "plan-week", "upcoming-deadlines"]);
}

export function getEmptyStateSubtitle(ctx: QuickActionContext): string {
  const route = normalizedRoute(ctx);

  if (route === "/timetable" || route === "/hub:timetable") return "Check live class status, conflicts and make-up options.";
  if (route === "/assignments" || route === "/hub:assignments") {
    return ctx.urgentDeadlinesCount > 0
      ? `${ctx.urgentDeadlinesCount} assignment${ctx.urgentDeadlinesCount === 1 ? "" : "s"} due soon. Plan your study blocks safely.`
      : "Track upcoming deadlines and schedule study sessions.";
  }
  if (route === "/library" || route === "/hub:library") return "Search available study rooms or inspect your bookings.";
  if (route === "/map" || route === "/hub:map") return "Locate rooms, check walking time and fit breaks between classes.";
  if (route === "/clubs" || route === "/hub:clubs" || route === "/hub:events") return "Check saved clubs, compare events or plan a club activity.";
  if (route === "/courses" || route === "/hub:courses" || route === "/hub:electives") return "Check GE electives, exams and your semester plan.";
  if (route === "/finance" || route === "/hub:finance") return "Check fee invoices or draft a Finance enquiry.";
  if (route === "/mail" || route === "/hub:mail") return "Draft campus messages or act on recent notices.";
  if (route === "/helpdesk" || route === "/hub:helpdesk") return "Prepare an AskA hostel maintenance ticket.";
  if (ctx.hasScheduleChanges) return "Schedule updates detected today. Check conflicts and adjust your plan.";
  if (ctx.urgentDeadlinesCount > 0) return `Your campus, schedule and ${ctx.urgentDeadlinesCount} upcoming deadline${ctx.urgentDeadlinesCount === 1 ? "" : "s"}.`;
  return "Your campus, schedule and plans.";
}

const FOLLOW_UP_LABELS: Readonly<Record<string, Omit<FollowUpAction, "prompt"> & { prompt?: string }>> = {
  "What if I go to D6 instead?": { label: "Try D6 instead", mode: "run" },
  "What if I go to LY3 instead?": { label: "Try LY3 instead", mode: "run" },
  "What if I only have 30 minutes?": { label: "Only 30 min free", mode: "run" },
  "Tell me more about the second option": { label: "Compare 2nd option", mode: "run" },
  "What if I leave earlier?": { label: "Leave earlier", mode: "run" },
  "What if I skip it and study instead?": { label: "Skip and study", mode: "run" },
  "What rooms have I booked today?": { label: "Today's bookings", mode: "run" },
  "Find a free study room tomorrow afternoon": { label: "Free rooms tomorrow", mode: "run" },
  "Which clubs match robotics?": { label: "Robotics clubs", mode: "run" },
  "Can I apply for a club event room?": { label: "Apply for event room", mode: "run" },
  "Help me plan my week": { label: "Plan my week", mode: "run" },
  "When can I work on that assignment today?": { label: "Find study time today", mode: "run" },
  "Show my classes today": { label: "Today's classes", mode: "run" },
  "What is my next deadline?": { label: "Next deadline", mode: "run" },
  "Show my schedule updates": { label: "Schedule updates", mode: "run" },
  "What are my upcoming deadlines?": { label: "Upcoming deadlines", mode: "run" },
  "Where is A5-L2?": { label: "Locate A5-L2", mode: "run" },
  "Where is the canteen?": { label: "Locate canteen", mode: "run" },
};

export function formatFollowUpAction(prompt: string): FollowUpAction {
  const mapped = FOLLOW_UP_LABELS[prompt];
  if (mapped) {
    return {
      label: mapped.label,
      prompt: mapped.prompt ?? prompt,
      mode: mapped.mode,
      prefillHint: mapped.prefillHint,
    };
  }

  const catalogMatch = AGENT_ACTIONS.find((a) => a.prompt === prompt);
  if (catalogMatch) {
    return {
      label: catalogMatch.label,
      prompt: catalogMatch.prompt,
      mode: catalogMatch.mode,
      prefillHint: catalogMatch.prefillHint,
    };
  }

  const absenceMatch = /^My lecturer for (.+?) will be absent this week$/i.exec(prompt);
  if (absenceMatch) {
    return {
      label: `${absenceMatch[1]} absent`,
      prompt,
      mode: "run",
    };
  }

  return {
    label: prompt,
    prompt,
    mode: "run",
  };
}
