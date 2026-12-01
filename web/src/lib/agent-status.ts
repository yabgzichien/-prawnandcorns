export type AgentActivityPhase =
  | "searching"
  | "planning"
  | "composing"
  | "awaiting_confirmation"
  | "done"
  | "stopped"
  | "error";

export type AgentOrbState = "searching" | "weaving" | "composing" | "listening" | "connecting";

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
        label: "Planning your schedule...",
      };
    }
    return {
      phase: "searching",
      orbState: "searching",
      borderBeam: true,
      label: "Checking campus information...",
    };
  }

  if (message.text.trim().length > 0) {
    return {
      phase: "composing",
      orbState: "composing",
      borderBeam: false,
      label: "Writing response...",
    };
  }

  if (message.tools.length === 0) {
    return {
      phase: "searching",
      orbState: "searching",
      borderBeam: true,
      label: "Checking your plans...",
    };
  }

  return {
    phase: "composing",
    orbState: "composing",
    borderBeam: false,
    label: "Preparing your answer...",
  };
}
