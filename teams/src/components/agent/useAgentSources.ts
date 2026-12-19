"use client";

import { useMemo } from "react";
import type { FitSources } from "@/lib/eventfit/check";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";

/** Everything the cards need to check a plan, an entry or a commitment against the student's real week, from the same state the app shows. */
export function useAgentSources() {
  const { studySessions, personalEvents, bookings, preferences, goals, submitted } = useApp();
  const { data } = useCampus();
  return useMemo(() => {
    const sources: FitSources = { thisWeek: data.classes, studySessions, personalEvents, bookings, assignments: data.assignments };
    return { sources, prefs: preferences, goals, assignments: data.assignments, classes: data.classes, studySessions, submitted };
  }, [data.classes, data.assignments, studySessions, personalEvents, bookings, preferences, goals, submitted]);
}
