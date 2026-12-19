import type { StudySession } from "../planning.ts";
import type { TraceStep } from "../trace.ts";

/** What the student wants kept free, for example sports. Approved by the student and saved in this browser only. */
export type ProtectedBlock = { id: string; label: string; /** 0 is Monday */ days: number[]; start: string; end: string };

export type Preferences = {
  /** Hours the agent may place study work in, Malaysia time, inside 09:00 to 21:00. */
  studyWindow: { start: string; end: string };
  protectedBlocks: ProtectedBlock[];
  /** Shortest and longest single work block, in minutes. */
  blockMinutes: { min: number; max: number };
  /** Every session ends at least this long before a deadline. */
  bufferHours: number;
};

/** One thing the student wants finished by a time. */
export type Goal = {
  id: string;
  title: string;
  /** ISO 8601 with +08:00 */
  deadline: string;
  effortMinutes: number;
  /** Set when the goal is part of a Moodle assignment. */
  assignmentId?: string;
  createdAt: string;
};

export const GOAL_LIMITS = { goals: 20, blocks: 12, title: 120, label: 40, minEffort: 30, maxEffort: 2400 } as const;

export const DEFAULT_PREFERENCES: Preferences = {
  studyWindow: { start: "09:00", end: "21:00" },
  protectedBlocks: [],
  blockMinutes: { min: 45, max: 120 },
  bufferHours: 3,
};

export type SessionReason = { sessionId: string; text: string };
export type PlanOption = { id: string; label: string; prefs: Preferences; placedMinutes: number };

export type GoalPlan = {
  sessions: StudySession[];
  rationale: SessionReason[];
  feasible: boolean;
  /** Minutes that could not be placed. Zero when feasible. */
  shortfallMinutes: number;
  /** Labels of routine blocks that fall inside the planning window and were kept free. */
  protectedKept: string[];
  /** Ways out when it does not fit. Each one has been tried and fits. */
  options: PlanOption[];
  assumptions: string[];
  /** The latest a session may end, ISO with +08:00. */
  latestEnd: string;
  /** Hours kept free before the deadline. */
  bufferHours: number;
  trace: TraceStep[];
};
