/**
 * DEMO POLICY, NOT XMUM POLICY. These numbers are invented so the commitment advice has something honest to
 * compute. They are shown to the student and the agent says so. Change them here and nowhere else.
 */
export const ADVICE_POLICY = {
  /** Hours a week a committee style commitment takes when the student does not say. */
  defaultHoursPerWeek: 3,
  /** Hours of work an assignment is assumed to need, per percent of the course mark, rounded up and capped. */
  hoursPerWeightPercent: 0.6,
  maxHoursPerAssignment: 12,
  /** Regular self-study a week for each credit the student takes, on top of any assignment. */
  selfStudyHoursPerCredit: 1.5,
  /** Hours a week of revision for each exam that starts within the next few weeks. */
  examPrepHoursPerWeek: 3,
  examPrepWeeks: 3,
  /** Time a day that is not available for study: meals, rest, getting around. */
  reservedMinutesPerDay: 150,
  /** Weekly slack, free hours minus hours owed, at or above which a commitment comfortably fits. */
  comfortableSlackHours: 6,
  /** How far ahead the check looks when the student gives no dates. */
  defaultWeeks: 4,
  maxWeeks: 6,
  /** A deadline this heavy, or an exam, close after a commitment date is a pressure point. */
  pressureWindowHours: 48,
} as const;

export const POLICY_NOTE = "These are demo rules, not XMUM policy: regular study takes 1.5 hours a week for each credit, an assignment takes 0.6 hours per percent of its mark, revision takes 3 hours a week for an exam within 3 weeks, and 2.5 hours a day are kept for meals and rest.";
