"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useMediaQuery } from "@/lib/hooks";
import { SECTIONS, type HubSection } from "@/components/hub/sections";
import { useWorkspaceTask } from "@/components/workspace/useWorkspaceTask";
import { ToolView, type BookingTab } from "@/components/hub/ToolView";

/** A campus tool opened inside the chat: the same live workspace as its page, so the student never leaves the chat. */
export function ToolCard({ section, taskId, conversationId }: { section: HubSection; taskId?: string; conversationId?: string }) {
  const stored = useWorkspaceTask(taskId ?? null);
  const task = stored?.conversationId === conversationId ? stored : null;
  const [bookingTab, setBookingTab] = useState<BookingTab>("library");
  const desktop = useMediaQuery("(min-width: 1024px)");
  const tool = SECTIONS.find((s) => s.id === section);
  if (!tool) return null;
  // wide screens show tools as a page beside the chat, so a card saved in an older chat is only a shortcut to it
  if (desktop) return (
    <button type="button" data-tool-card={section} onClick={() => window.dispatchEvent(new CustomEvent("compass:select-tool", { detail: section }))} className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-sep bg-surface px-4 text-[0.86rem] font-semibold text-accent">
      Open {tool.title} <ArrowRight size={16} aria-hidden="true" />
    </button>
  );
  return (
    <section aria-label={`${tool.title} in chat`} data-tool-card={section} className="tool-card min-w-0 overflow-hidden rounded-2xl border border-sep bg-surface p-3 sm:p-4">
      <ToolView section={section} bookingTab={bookingTab} onBookingTab={setBookingTab} task={task} />
    </section>
  );
}
