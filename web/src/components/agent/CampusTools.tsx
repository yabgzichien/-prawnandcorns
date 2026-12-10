"use client";

import { useId } from "react";
import { Check, ChevronDown, LayoutGrid } from "lucide-react";
import { SECTIONS, type HubSection } from "@/components/hub/sections";

/**
 * The campus tools, inside the assistant: each opens its workspace as a card in the chat. `compact` is the list in
 * Explore tools; the default is the chips on the empty chat.
 */
export function CampusTools({
  onOpen,
  compact = false,
  bar = false,
  current,
  featuredOnly = false,
}: {
  onOpen: (section: HubSection) => void;
  compact?: boolean;
  /** One dropdown above the conversation, so the tools stay in reach after the chat starts without taking its space. */
  bar?: boolean;
  /** The tool shown in the latest answer, marked in the bar. */
  current?: HubSection;
  /** Keep the empty mobile conversation focused on common tasks. */
  featuredOnly?: boolean;
}) {
  const menuId = useId();
  if (bar) {
    return (
      <nav aria-label="Campus tools">
        <button
          type="button"
          popoverTarget={menuId}
          className="press inline-flex min-h-11 items-center gap-2 rounded-full border border-sep bg-surface px-4 text-[0.82rem] font-semibold text-label hover:border-accent/40 hover:bg-surface-2"
        >
          <LayoutGrid size={16} strokeWidth={1.75} className="shrink-0 text-accent" aria-hidden />
          Campus tools
          <ChevronDown size={15} className="shrink-0 text-label-2" aria-hidden />
        </button>
        {/* a popover sits above the sheet and closes itself on Escape or an outside tap */}
        <ul
          id={menuId}
          popover="auto"
          onBeforeToggle={(event) => {
            if (event.newState !== "open") return;
            const menu = event.currentTarget;
            const trigger = menu.previousElementSibling!.getBoundingClientRect();
            // open upwards from the composer, downwards from a page header
            const up = trigger.top > window.innerHeight / 2;
            menu.style.setProperty("--menu-shift", up ? "14px" : "-14px");
            menu.style.transformOrigin = up ? "bottom left" : "top left";
            menu.style.top = up ? "auto" : `${trigger.bottom + 4}px`;
            menu.style.bottom = up ? `${window.innerHeight - trigger.top + 4}px` : "auto";
            menu.style.left = `${Math.max(8, Math.min(trigger.left, window.innerWidth - 248))}px`;
            menu.style.maxHeight = `${(up ? trigger.top : window.innerHeight - trigger.bottom) - 12}px`;
          }}
          className="compass-menu fixed inset-auto m-0 w-60 overflow-y-auto rounded-2xl border border-sep bg-surface p-1.5 text-label shadow-lg"
        >
          {SECTIONS.map(({ id, title, description, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                onClick={(event) => { event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover(); onOpen(id); }}
                title={description}
                aria-current={current === id ? "true" : undefined}
                className={`press flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[0.86rem] font-medium ${current === id ? "bg-accent-soft text-accent" : "hover:bg-surface-2"}`}
              >
                <Icon size={16} strokeWidth={1.75} className="shrink-0 text-accent" aria-hidden />
                <span className="min-w-0 flex-1">{title}</span>
                {current === id && <Check size={16} className="shrink-0" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    );
  }
  if (compact) {
    return (
      <section aria-label="Campus tools">
        <h4 className="px-2 pb-1 text-[0.68rem] font-semibold uppercase tracking-wide text-label-3">Campus tools</h4>
        <div className="space-y-0.5">
          {SECTIONS.map(({ id, title, description, icon: Icon }) => (
            <button key={id} type="button" onClick={() => onOpen(id)} data-tool-item className="press flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2">
              <Icon size={16} strokeWidth={1.75} className="shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.84rem] font-medium text-label">{title}</span>
                <span className="block truncate text-[0.72rem] text-label-2">{description}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <nav aria-label="Campus tools" className="mt-5">
      <h4 className="mb-2 text-[0.72rem] font-semibold uppercase tracking-wide text-label-3">Campus tools</h4>
      {/* small chips, so the empty chat still fits beside Today without scrolling */}
      <ul className="flex flex-wrap gap-1.5">
        {SECTIONS.filter(({ id }) => !featuredOnly || id === "timetable" || id === "assignments" || id === "map").map(({ id, title, description, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onOpen(id)}
              title={description}
              className="press inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sep/80 bg-surface px-3 py-1.5 text-[0.8rem] font-medium text-label transition-colors hover:border-accent/40 hover:bg-surface-2"
            >
              <Icon size={15} strokeWidth={1.75} className="shrink-0 text-accent" aria-hidden />
              <span className="whitespace-nowrap">{title}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
