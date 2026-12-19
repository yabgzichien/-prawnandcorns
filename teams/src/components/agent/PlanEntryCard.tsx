"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CalendarCheck, CheckCircle2, Pencil } from "lucide-react";
import type { AgentCard } from "@/lib/agent";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { dateLabel } from "@/lib/events/checks";
import { draftFromEvent, type EntryDraft } from "@/lib/plans/entries";
import { useApp } from "@/lib/state";
import { EntryEditor } from "@/components/plans/EntryEditor";
import { assessEntry } from "@/lib/plans/assess";
import { movesForDisplaced } from "@/lib/plans/displace";
import { tasksWithGoals } from "@/lib/planning-demo";
import { DEMO_NOW } from "@/lib/time";
import { useAgentSources } from "./useAgentSources";

type Card = Extract<AgentCard, { kind: "plan-entry" }>;

/** The assistant's reading of what the student said. They edit the fields and press Add; only then is it saved, in this browser. */
export function PlanEntryCard({
  card,
  calendarActionId,
  historical,
  cardState,
  onCardStateChange,
}: {
  card: Card;
  calendarActionId?: string;
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
}) {
  const { saveEntry, saveAgentCalendarEntry, calendarReceipts, applyUpdates, personalEvents, reminders, todos } = useApp();
  const [saved, setSaved] = useState<{ draft: EntryDraft; summary?: string; id?: string } | null>(
    cardState?.status === "saved" ? { draft: card.reading.draft, summary: cardState.summary } : null,
  );
  const [skipped, setSkipped] = useState(cardState?.status === "rejected");
  const { sources, prefs, goals, assignments, submitted } = useAgentSources();
  const [draft, setDraft] = useState<EntryDraft>(card.reading.draft);
  const [editorKey, setEditorKey] = useState(0);
  const [moveMessage, setMoveMessage] = useState("");
  // The same check the assistant's answer used, so the card and the words agree. It follows the time the student picks.
  const assessment = useMemo(() => (draft.kind === "event" ? assessEntry(draft, sources, prefs, DEMO_NOW) : null), [draft, sources, prefs]);
  const moves = useMemo(() => (assessment && assessment.displaces.length ? movesForDisplaced(draft, assessment.displaces, sources, tasksWithGoals(assignments, goals, submitted), prefs, DEMO_NOW) : []), [assessment, draft, sources, assignments, goals, submitted, prefs]);

  const receipt = calendarActionId ? calendarReceipts?.find(r => r.actionId === calendarActionId) : undefined;
  const restored = receipt ? { draft: draftFromEvent(receipt.entry), summary: `Added calendar entry: ${receipt.entry.title}`, id: receipt.entry.id } : null;
  const resolvedSaved = saved ?? restored ?? (cardState?.status === "saved" ? { draft: card.reading.draft, summary: cardState.summary, id: cardState.savedId } : null);
  const resolvedSkipped = skipped || cardState?.status === "rejected";

  if (resolvedSaved) {
    const d = resolvedSaved.draft;
    const savedId = resolvedSaved.id ?? cardState?.savedId;
    const stillInPlans = savedId
      ? personalEvents.some((e) => e.id === savedId)
        || reminders.some((r) => r.id === savedId)
        || todos.some((t) => t.id === savedId)
      : true;
    return (
      <div role="status" className="flex items-start gap-2.5 rounded-2xl bg-surface px-3.5 py-3">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-green" aria-hidden />
        <p className="min-w-0 text-[0.92rem] [overflow-wrap:anywhere]">
          {resolvedSaved.summary || !stillInPlans ? (
            <>
              <span className="font-semibold">Previously saved:</span> {resolvedSaved.summary ?? d.title}.{" "}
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
      {assessment && assessment.verdict !== "incomplete" && assessment.verdict !== "past" && (
        <div className="space-y-2 border-b border-sep px-3.5 py-3" aria-live="polite" data-testid="entry-assessment">
          <p className={`flex items-start gap-2 text-[0.88rem] font-semibold ${assessment.verdict === "clash" ? "text-red" : assessment.verdict === "tight" ? "text-orange" : "text-green"}`}>
            {assessment.verdict === "clash" ? <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden />}
            <span className="min-w-0 [overflow-wrap:anywhere]">{assessment.headline}</span>
          </p>
          {assessment.alternatives.length > 0 && (
            <div>
              <p className="t-caption mb-1.5">Nearest free times, same length:</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Free times">
                {assessment.alternatives.map((a) => (
                  <button key={`${a.date}${a.start}`} type="button" onClick={() => { setDraft({ ...draft, date: a.date, start: a.start, end: a.end }); setEditorKey((k) => k + 1); setMoveMessage(""); }} className="press btn btn-sm btn-tint min-h-11">{dateLabel(a.date)}, {a.start} to {a.end}</button>
                ))}
              </div>
            </div>
          )}
          {assessment.displaces.length > 0 && (
            <div className="rounded-lg bg-surface-2 px-3 py-2.5">
              <p className="text-[0.82rem]">It sits on {assessment.displaces.length} of your saved study session{assessment.displaces.length === 1 ? "" : "s"}.{moves.length === assessment.displaces.length ? " I found somewhere else for each." : moves.length ? ` I found a new time for ${moves.length}.` : " I could not find another time before the deadline."}</p>
              {moves.length > 0 && (
                <button type="button" onClick={() => { const r = applyUpdates(moves); setMoveMessage(r.ok ? "Moved. Use Undo in the message that appeared to put them back." : r.error); }} className="press btn btn-sm btn-primary mt-2 min-h-11">Move {moves.length === 1 ? "it" : `${moves.length} sessions`}</button>
              )}
              {moveMessage && <p className="t-caption mt-1.5" role="status">{moveMessage}</p>}
            </div>
          )}
        </div>
      )}
      <div className="px-3.5 py-3">
        <EntryEditor
          key={editorKey}
          initial={draft}
          mode="create"
          idPrefix="agent-entry"
          autoFocus={false}
          notes={card.reading.notes}
          onCancel={() => {
            setSkipped(true);
            onCardStateChange?.({ status: "rejected", summary: "Not added. Nothing was saved.", at: new Date().toISOString() });
          }}
          onSave={(d) => {
            const r = d.kind === "event" && calendarActionId
              ? saveAgentCalendarEntry(d, calendarActionId)
              : saveEntry(d);
            if (!r.ok) return r;
            setSaved({ draft: d, id: r.id });
            onCardStateChange?.({ status: "saved", summary: r.summary, savedId: r.id, at: new Date().toISOString() });
            return { ok: true };
          }}
        />
      </div>
    </div>
  );
}
