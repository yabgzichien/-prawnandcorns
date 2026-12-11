export type AgentActivityPhase =
  | "thinking"
  | "searching"
  | "planning"
  | "composing"
  | "awaiting_confirmation"
  | "done"
  | "stopped"
  | "error";

export type AgentOrbState = "working" | "searching" | "weaving" | "composing" | "listening" | "connecting";

export type AgentActivityState = {
  phase: AgentActivityPhase;
  orbState: AgentOrbState | null;
  borderBeam: boolean;
  label: string;
};

export type AgentActivityInput = {
  done: boolean;
  status?: "complete" | "stopped" | "error";
  text: string;
  tools: readonly { tool: string; status: "running" | "done" | "stopped" }[];
  cards: readonly { kind: string }[];
};

const PLANNING_TOOLS = new Set([
  "propose_study_plan",
  "demo.study_plan",
  "plan_goal",
  "goal.plan",
  "propose_day_recovery",
  "propose_updates",
  "detect_conflicts",
  "evaluate_smart_gap",
  "simulate_what_if",
  "assess_commitment",
  "assess_reported_lecturer_absence",
  "timetable.analyze_reported_absence",
  "suggest_general_electives",
  "electives.suggest_sets",
  "electives.check_clashes",
  "prepare_calendar_entry",
  "prepare_preference",
  "prepare_event_application",
  "prepare_leave_slip",
  "plan_sick_day",
  "prepare_aska_ticket",
  "aska.prepare_ticket",
  "draft_email",
  "email.compose",
  "dashboard.plan_changes",
  "dashboard.apply",
  "check_event_fit",
  "timetable.check_clash",
]);

const CONFIRMATION_CARD_KINDS = new Set([
  "study-plan",
  "updates",
  "day-recovery",
  "goal-plan",
  "leave",
  "day-off",
  "aska",
  "event",
  "event-fit",
  "plan-entry",
  "preference",
  "email",
]);

/**
 * Derive visual status indicators strictly from the agent's real execution state.
 * Never invents synthetic thinking or search steps.
 */
export function deriveAgentActivity(message: AgentActivityInput): AgentActivityState {
  if (message.done) {
    if (message.status === "error") {
      return { phase: "error", orbState: null, borderBeam: false, label: "Unable to complete request" };
    }
    if (message.status === "stopped") {
      return { phase: "stopped", orbState: null, borderBeam: false, label: "Stopped" };
    }
    if (message.cards.some((card) => CONFIRMATION_CARD_KINDS.has(card.kind))) {
      return {
        phase: "awaiting_confirmation",
        orbState: null,
        borderBeam: false,
        label: "Waiting for your confirmation",
      };
    }
    return { phase: "done", orbState: null, borderBeam: false, label: "Done" };
  }

  const activeTool = message.tools.find((tool) => tool.status === "running");
  if (activeTool) {
    if (PLANNING_TOOLS.has(activeTool.tool)) {
      return {
        phase: "planning",
        orbState: "weaving",
        borderBeam: true,
        label: "Preparing...",
      };
    }
    return {
      phase: "searching",
      orbState: "searching",
      borderBeam: true,
      label: "Checking information...",
    };
  }

  if (message.text.trim().length > 0) {
    return {
      phase: "composing",
      orbState: "composing",
      borderBeam: false,
      label: "Responding...",
    };
  }

  if (message.tools.length === 0) {
    return {
      phase: "thinking",
      orbState: "working",
      borderBeam: false,
      label: "Thinking...",
    };
  }

  return {
    phase: "composing",
    orbState: "composing",
    borderBeam: false,
    label: "Preparing...",
  };
}

/** "get_timetable" or "campus.findRoom" become "Get timetable" or "Find room". */
export function toolLabel(tool: string): string {
  const base = tool.split(".").pop() ?? tool;
  const words = base.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words ? words[0].toUpperCase() + words.slice(1) : tool;
}

/** One line for the steps toggle. Null when no tool actually ran, so there is nothing worth opening. The names are listed once, inside. */
export function stepsSummary(tools: readonly { tool: string; status: "running" | "done" | "stopped" }[]): string | null {
  const n = tools.filter(t => t.status === "done").length;
  return n === 0 ? null : `Used ${n} ${n === 1 ? "tool" : "tools"}`;
}
