"use client";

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
  /** One scrolling row above the conversation, so the tools stay in reach after the chat starts. */
  bar?: boolean;
  /** The tool shown in the latest answer, marked in the bar. */
  current?: HubSection;
  /** Keep the empty mobile conversation focused on common tasks. */
  featuredOnly?: boolean;
}) {
  if (bar) {
    return (
      <nav aria-label="Campus tools" className="border-b border-sep px-4 py-2 sm:px-5">
        <ul className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
          {SECTIONS.map(({ id, title, description, icon: Icon }) => (
            <li key={id} className="shrink-0">
              <button
                type="button"
                onClick={() => onOpen(id)}
                title={description}
                aria-current={current === id ? "true" : undefined}
                className={`press inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-[0.78rem] font-medium transition-colors ${current === id ? "border-accent/50 bg-accent-soft text-accent" : "border-sep/80 bg-surface text-label hover:border-accent/40 hover:bg-surface-2"}`}
              >
                <Icon size={14} strokeWidth={1.75} className="shrink-0 text-accent" aria-hidden />
                <span className="whitespace-nowrap">{title}</span>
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
