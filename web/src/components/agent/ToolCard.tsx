"use client";

import { useState } from "react";
import { SECTIONS, type HubSection } from "@/components/hub/sections";
import { useWorkspaceTask } from "@/components/workspace/useWorkspaceTask";
import { ToolView, type BookingTab } from "@/components/hub/ToolView";

/** A campus tool opened inside the chat: the same live workspace as its page, so the student never leaves the chat. */
export function ToolCard({ section, taskId, conversationId }: { section: HubSection; taskId?: string; conversationId?: string }) {
  const stored = useWorkspaceTask(taskId ?? null);
  const task = stored?.conversationId === conversationId ? stored : null;
  const [bookingTab, setBookingTab] = useState<BookingTab>("library");
  const tool = SECTIONS.find((s) => s.id === section);
  if (!tool) return null;
  return (
    <section aria-label={`${tool.title} in chat`} data-tool-card={section} className="tool-card min-w-0 overflow-hidden rounded-2xl border border-sep bg-surface p-3 sm:p-4">
      <ToolView section={section} bookingTab={bookingTab} onBookingTab={setBookingTab} task={task} />
    </section>
  );
}
