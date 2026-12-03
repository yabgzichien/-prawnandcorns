"use client";

import { useSyncExternalStore } from "react";
import { getWorkspaceTask, subscribeWorkspaceTasks } from "@/lib/workspace-task";

export function useWorkspaceTask(id: string | null) {
  return useSyncExternalStore(subscribeWorkspaceTasks, () => getWorkspaceTask(id), () => null);
}
