"use client";

import { useState, type MouseEvent } from "react";
import { ArrowLeft, MessageCircle, PanelRightClose } from "lucide-react";
import { SECTIONS, type HubSection } from "@/components/hub/sections";
import { ToolView, type BookingTab } from "@/components/hub/ToolView";
import { useWorkspaceTask } from "@/components/workspace/useWorkspaceTask";
import { MasterCalendar } from "../home/MasterCalendar";
import { CampusTools } from "./CampusTools";

/** A campus tool as its own page beside the chat, on screens wide enough for two columns. */
export function ToolPage({ section, focus, walk, taskId, conversationId, backTo, chatHidden = false, onToggleChat, onOpen, onFollow, onBack, onLeave }: {
  section: HubSection;
  /** A room or place to show when the map opens. */
  focus?: string;
  /** Optional walking directions to start immediately when the map opens. */
  walk?: { to: string; from?: string };
  taskId?: string;
  conversationId: string;
  /** The page a link here was followed from, which Back returns to. Without one, Back returns to the chat. */
  backTo?: HubSection;
  /** Whether the companion chat column beside this tool is collapsed on desktop. */
  chatHidden?: boolean;
  onToggleChat?: () => void;
  /** Picking from the menu starts afresh. */
  onOpen: (section: HubSection) => void;
  /** Following a link keeps this page to come back to. */
  onFollow: (section: HubSection, focus?: string) => void;
  onBack: () => void;
  /** The assistant covers the app, so it closes when a link goes somewhere that is not a tool. */
  onLeave: () => void;
}) {
  const stored = useWorkspaceTask(taskId ?? null);
  const task = stored?.conversationId === conversationId ? stored : null;
  const [bookingTab, setBookingTab] = useState<BookingTab>("library");
  const calendarDate = section === "timetable" && focus?.match(/^calendar:(\d{4}-\d{2}-\d{2})$/)?.[1];
  const title = calendarDate ? "Dashboard" : SECTIONS.find((s) => s.id === section)?.title ?? "Campus tool";
  const followLink = (event: MouseEvent) => {
    const link = (event.target as Element).closest("a[href^='/']");
    if (!link || link.getAttribute("target") === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const url = new URL(link.getAttribute("href")!, window.location.origin);
    const asked = url.searchParams.get("section");
    const tool = SECTIONS.find((s) => s.id === (asked === "library" ? "bookings" : asked));
    // a plain tool link switches this page; one carrying more detail goes to its own route
    if (url.pathname !== "/hub" || !tool || [...url.searchParams.keys()].some((key) => key !== "section" && key !== "q")) { onLeave(); return; }
    event.preventDefault();
    onFollow(tool.id, url.searchParams.get("q") ?? undefined);
  };
  const backTitle = SECTIONS.find((s) => s.id === backTo)?.title ?? "Ask Compass";
  return (
    <section aria-label={`${title} page`} data-tool-page={section} className={`flex min-h-0 min-w-0 flex-1 flex-col bg-surface ${chatHidden ? "" : "border-r border-sep"}`}>
      {/* same padding as the chat header beside it, so the two bottom borders line up and the menu does not touch the divider */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sep px-3 pb-2 pt-3">
        <button type="button" onClick={onBack} className="press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 text-[0.82rem] font-semibold text-label-2 hover:bg-surface-2">
          <ArrowLeft size={16} aria-hidden="true" /> Back to {backTitle}
        </button>
        <div className="flex items-center gap-2">
          <CampusTools bar onOpen={onOpen} current={section} />
          {onToggleChat && (
            <button
              type="button"
              onClick={onToggleChat}
              aria-pressed={!chatHidden}
              aria-label={chatHidden ? "Show Compass chat" : "Hide Compass chat"}
              title={chatHidden ? "Show Compass chat" : "Hide Compass chat"}
              className="press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-sep bg-surface px-3 text-[0.8rem] font-semibold text-label hover:bg-surface-2"
            >
              {chatHidden ? <MessageCircle size={15} aria-hidden="true" /> : <PanelRightClose size={15} aria-hidden="true" />}
              <span>{chatHidden ? "Show chat" : "Hide chat"}</span>
            </button>
          )}
        </div>
      </div>
      {/* keyed by tool, so each one starts at its top and rises in when you switch tools */}
      <div key={`${section}:${focus ?? ""}:${walk?.to ?? ""}:${walk?.from ?? ""}`} onClickCapture={followLink} className="anim-rise min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4 sm:p-6">
        <div className={`mx-auto w-full ${section === "map" && chatHidden ? "max-w-none" : "max-w-6xl"}`}>
          {calendarDate ? <section aria-label="Updated dashboard" className="p-4"><MasterCalendar initialDate={calendarDate} /></section> : <ToolView section={section} bookingTab={bookingTab} onBookingTab={setBookingTab} task={task} mapFocus={focus} mapWalk={walk} />}
        </div>
      </div>
    </section>
  );
}
