"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { DemoBadge } from "@/components/ui/kit";
import { useApp } from "@/lib/state";
import { SECTIONS, type HubSection } from "./sections";
import { ToolView, type BookingTab } from "./ToolView";

export type { HubSection };

// Older links use section=library or section=events: both open Bookings on that tab.
const isBookingTab = (value: string | null): value is BookingTab => value === "library" || value === "events";
const toSection = (value: string | null): HubSection | null => {
  if (isBookingTab(value)) return "bookings";
  return SECTIONS.some((section) => section.id === value) ? value as HubSection : null;
};

/**
 * One campus tool on its own page, for older links and the agent's cards. The assistant opens tools inside the chat;
 * without a section this goes back to Today.
 */
export function StudentHubView() {
  const params = useSearchParams();
  const router = useRouter();
  const { openAgent } = useApp();
  const rawSection = params.get("section");
  const selected = toSection(rawSection);
  const bookingTab: BookingTab = rawSection === "events" ? "events" : "library";

  useEffect(() => {
    if (!selected) router.replace("/");
  }, [selected, router]);
  if (!selected) return null;

  const section = SECTIONS.find((s) => s.id === selected)!;
  const showTab = (id: BookingTab) => {
    const next = new URLSearchParams(window.location.search);
    next.set("section", id);
    if (id === "events") { next.delete("room"); next.delete("date"); next.delete("slot"); }
    window.history.pushState(null, "", `${window.location.pathname}?${next}`);
  };

  return (
    <div className="hub-page">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 pt-1">
        {/* labels may wrap, so the header fits a phone with large text */}
        <Link href="/" className="press btn btn-sm btn-plain h-auto max-w-full py-2 text-left"><ArrowLeft size={16} className="shrink-0" aria-hidden /><span className="min-w-0">Back to Ask Compass</span></Link>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <DemoBadge />
          <button type="button" onClick={() => openAgent(`Help me with ${section.title.toLowerCase()}`)} className="press btn btn-sm btn-tint h-auto max-w-full py-2 text-left"><Sparkles size={15} className="shrink-0" aria-hidden /><span className="min-w-0">Ask about this</span></button>
        </div>
      </header>
      <section id="hub-content" aria-label={`${section.title} details`} className="hub-content-panel">
        <ToolView section={selected} bookingTab={bookingTab} onBookingTab={showTab} libraryKey={params.toString()} />
      </section>
    </div>
  );
}
