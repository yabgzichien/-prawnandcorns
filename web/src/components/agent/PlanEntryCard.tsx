"use client";

import { useState } from "react";
import { CalendarCheck, CheckCircle2, Pencil } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { dateLabel } from "@/lib/events/checks";
import type { EntryDraft } from "@/lib/plans/entries";
import { useApp } from "@/lib/state";
import { EntryEditor } from "@/components/plans/EntryEditor";

type Card = Extract<AgentCard, { kind: "plan-entry" }>;

/** The assistant's reading of what the student said. They edit the fields and press Add; only then is it saved, in this browser. */
export function PlanEntryCard({
  card,
  historical,
  cardState,
  onCardStateChange,
}: {
  card: Card;
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
}) {
  const { saveEntry, personalEvents, reminders, todos } = useApp();
  const [saved, setSaved] = useState<{ draft: EntryDraft; summary?: string } | null>(
    cardState?.status === "saved" ? { draft: card.reading.draft, summary: cardState.summary } : null,
  );
  const [skipped, setSkipped] = useState(cardState?.status === "rejected");

  const resolvedSaved = saved ?? (cardState?.status === "saved" ? { draft: card.reading.draft, summary: cardState.summary } : null);
  const resolvedSkipped = skipped || cardState?.status === "rejected";

  if (resolvedSaved) {
    const d = resolvedSaved.draft;
    const stillInPlans = cardState?.savedId
      ? personalEvents.some((e) => e.id === cardState.savedId)
        || reminders.some((r) => r.id === cardState.savedId)
        || todos.some((t) => t.id === cardState.savedId)
      : true;
    return (
      <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-surface px-3.5 py-3">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-green" aria-hidden />
        <p className="min-w-0 text-[0.92rem] [overflow-wrap:anywhere]">
          {resolvedSaved.summary ? (
            <>
              <span className="font-semibold">Previously saved:</span> {resolvedSaved.summary}.{" "}
              {!stillInPlans ? "It was later removed from your plans." : "Saved in this browser."}
            </>
          ) : (
            <>
              <span className="font-semibold">{d.kind === "todo" ? "Added to your to-do list" : "Added to your calendar"}:</span> {d.title.trim()}{d.date ? `, ${dateLabel(d.date)}${d.start ? ` ${d.start}` : ""}` : ""}. Saved in this browser. You can edit or remove it on Today, and the Undo in the message at the bottom takes it back.
            </>
          )}
        </p>
      </div>
    );
  }
  if (resolvedSkipped) return <p className="t-caption rounded-2xl bg-surface px-3.5 py-3">Not added. Nothing was saved.</p>;

  return (
    <div className="overflow-hidden rounded-2xl bg-surface" aria-label={card.reading.kind === "todo" ? "New to-do" : "New calendar entry"}>
      <div className="flex items-center gap-2 border-b border-sep px-3.5 py-2.5">
        {card.reading.kind === "todo" ? <Pencil size={15} className="text-label-2" aria-hidden /> : <CalendarCheck size={15} className="text-label-2" aria-hidden />}
        <p className="t-caption font-semibold text-label">
          {historical ? "Historical draft, check details before adding. Not saved yet." : "Check the details, then add. Not saved yet."}
        </p>
      </div>
      <div className="px-3.5 py-3">
        <EntryEditor
          initial={card.reading.draft}
          mode="create"
          idPrefix="agent-entry"
          autoFocus={false}
          notes={card.reading.notes}
          onCancel={() => {
            setSkipped(true);
            onCardStateChange?.({ status: "rejected", summary: "Not added. Nothing was saved.", at: new Date().toISOString() });
          }}
          onSave={(d) => {
            const r = saveEntry(d);
            if (!r.ok) return r;
            setSaved({ draft: d });
            onCardStateChange?.({ status: "saved", summary: r.summary, savedId: r.id, at: new Date().toISOString() });
            return { ok: true };
          }}
        />
      </div>
    </div>
  );
}
