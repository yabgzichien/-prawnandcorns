"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Clock,
  Compass,
  DoorOpen,
  GitBranch,
  GraduationCap,
  HeartHandshake,
  ListTodo,
  Mail,
  MapPin,
  PenLine,
  Receipt,
  SlidersHorizontal,
  Ticket,
  UserX,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  ACTION_CATEGORIES,
  AGENT_ACTIONS,
  type ActionCategoryId,
  type ActionIconId,
  type AgentAction,
} from "@/lib/agent-actions";
import { CampusTools } from "./CampusTools";
import type { HubSection } from "@/components/hub/sections";

export function ActionIcon({
  name,
  size = 16,
  className = "",
}: {
  name: ActionIconId;
  size?: number;
  className?: string;
}) {
  const props = { size, strokeWidth: 1.75, className, "aria-hidden": true as const };
  switch (name) {
    case "clock": return <Clock {...props} />;
    case "calendar-clock": return <CalendarClock {...props} />;
    case "calendar-days": return <CalendarDays {...props} />;
    case "calendar-plus": return <CalendarPlus {...props} />;
    case "bell": return <Bell {...props} />;
    case "list-todo": return <ListTodo {...props} />;
    case "book-open": return <BookOpen {...props} />;
    case "graduation-cap": return <GraduationCap {...props} />;
    case "compass": return <Compass {...props} />;
    case "user-x": return <UserX {...props} />;
    case "door-open": return <DoorOpen {...props} />;
    case "calendar-check": return <CalendarCheck {...props} />;
    case "map-pin": return <MapPin {...props} />;
    case "users": return <Users {...props} />;
    case "wrench": return <Wrench {...props} />;
    case "mail": return <Mail {...props} />;
    case "receipt": return <Receipt {...props} />;
    case "git-branch": return <GitBranch {...props} />;
    case "calendar-range": return <CalendarRange {...props} />;
    case "ticket": return <Ticket {...props} />;
    case "heart-handshake": return <HeartHandshake {...props} />;
    case "sliders-horizontal": return <SlidersHorizontal {...props} />;
  }
}

type CategoryFilter = "all" | ActionCategoryId;

export function ExploreToolsPopover({
  id,
  onOpenChange,
  onSelectAction,
  onOpenTool,
}: {
  id: string;
  onOpenChange?: (open: boolean) => void;
  onSelectAction: (action: AgentAction) => void;
  onOpenTool: (section: HubSection) => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState<CategoryFilter>("all");

  useEffect(() => {
    const el = popoverRef.current;
    if (!el) return;
    const onToggle = (event: Event) => {
      const nextOpen = "newState" in event ? (event as ToggleEvent).newState === "open" : el.matches(":popover-open");
      onOpenChange?.(nextOpen);
      if (nextOpen) {
        requestAnimationFrame(() => {
          listRef.current?.querySelector<HTMLButtonElement>("[data-tool-item]")?.focus({ preventScroll: true });
        });
      }
    };
    el.addEventListener("toggle", onToggle);
    return () => el.removeEventListener("toggle", onToggle);
  }, [onOpenChange]);

  const hidePopover = () => {
    const el = popoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    try {
      if (el?.matches(":popover-open")) el.hidePopover?.();
    } catch {
      el?.hidePopover?.();
    }
  };

  const visibleGroups = useMemo(() => {
    return ACTION_CATEGORIES
      .filter((cat) => category === "all" || cat.id === category)
      .map((cat) => ({
        ...cat,
        items: AGENT_ACTIONS.filter((action) => action.category === cat.id),
      }));
  }, [category]);

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp" && event.key !== "Home" && event.key !== "End") {
      return;
    }
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-tool-item]") ?? [])];
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    if (event.key === "Home") {
      items[0].focus();
      return;
    }
    if (event.key === "End") {
      items[items.length - 1].focus();
      return;
    }
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIdx = idx < 0 ? 0 : (idx + delta + items.length) % items.length;
    items[nextIdx].focus();
  };

  return (
    <div
      id={id}
      ref={popoverRef}
      popover="auto"
      role="region"
      aria-label="Explore tools"
      className="explore-tools-popover compass-assistant-surface"
    >
      <div className="flex max-h-[inherit] flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-sep px-4 py-3">
          <div>
            <h3 className="text-[0.94rem] font-semibold text-label">Explore tools</h3>
            <p className="text-[0.74rem] text-label-2">Choose a campus action without remembering long prompts.</p>
          </div>
          <button
            type="button"
            onClick={hidePopover}
            aria-label="Close Explore tools"
            className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-2 text-label-2 hover:text-label"
          >
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1 border-b border-sep px-3 py-2" role="group" aria-label="Tool categories">
          <button
            type="button"
            aria-pressed={category === "all"}
            onClick={() => setCategory("all")}
            className={`press rounded-full px-2.5 py-1 text-[0.74rem] font-medium transition-colors ${category === "all" ? "bg-accent-soft text-accent" : "text-label-2 hover:bg-surface-2 hover:text-label"}`}
          >
            All
          </button>
          {ACTION_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`press rounded-full px-2.5 py-1 text-[0.74rem] font-medium transition-colors ${category === cat.id ? "bg-accent-soft text-accent" : "text-label-2 hover:bg-surface-2 hover:text-label"}`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div
          ref={listRef}
          onKeyDown={handleListKeyDown}
          className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2.5 py-2.5"
        >
          {category === "all" && <CampusTools compact onOpen={(section) => { hidePopover(); onOpenTool(section); }} />}
          {visibleGroups.map((group) => (
            <section key={group.id} aria-label={group.label}>
              <h4 className="px-2 pb-1 text-[0.68rem] font-semibold uppercase tracking-wide text-label-3">
                {group.label}
              </h4>
              <div className="space-y-0.5">
                {group.items.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    data-tool-item
                    onClick={() => {
                      hidePopover();
                      onSelectAction(action);
                    }}
                    className="press flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2"
                  >
                    <ActionIcon name={action.icon} size={16} className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.84rem] font-medium text-label">{action.label}</span>
                      <span className="block truncate text-[0.72rem] text-label-2">{action.description}</span>
                    </span>
                    {action.mode === "prefill" && (
                      <PenLine
                        size={13}
                        strokeWidth={1.75}
                        className="shrink-0 text-label-3"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="border-t border-sep px-4 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-[0.71rem] text-label-3">
          Read-only tools run immediately. Tools with a pencil prefill the message box.
        </p>
      </div>
    </div>
  );
}
