"use client";

import { useState } from "react";
import { dateLabel } from "@/lib/events/checks";
import { assessEntry, type Slot } from "@/lib/plans/assess";
import { draftFromEvent } from "@/lib/plans/entries";
import { useApp } from "@/lib/state";
import type { PersonalEvent } from "@/lib/updates/types";
import { useAgentSources } from "./useAgentSources";

const label = (slot: Slot) => dateLabel(slot.date) + ", " + slot.start + " to " + slot.end;

export function InvitationAdvice({ event }: { event: PersonalEvent }) {
  const { sources, prefs } = useAgentSources();
  const check = assessEntry(draftFromEvent(event), sources, prefs);
  if (check.verdict !== "clash") return null;
  return <div className="mt-2 space-y-1 text-sm" role="status">
    <p className="font-semibold">{check.headline}</p>
    <p>Keep your existing commitment and untick this invitation. Ask the organiser for notes{check.alternatives.length ? " or suggest " + label(check.alternatives[0]) + " for a catch-up" : ""}. The original invitation stays at its announced time.</p>
  </div>;
}

export function PersonalEventMove({ id }: { id: string }) {
  const { sources, prefs } = useAgentSources();
  const { personalEvents, saveEntry } = useApp();
  const [review, setReview] = useState<{ event: PersonalEvent; slot: Slot } | null>(null);
  const [error, setError] = useState("");
  const event = personalEvents.find(e => e.id === id);
  if (!event) return <p className="t-caption">This event is no longer in your calendar.</p>;
  const draft = draftFromEvent(event);
  const check = assessEntry(draft, sources, prefs);
  if (check.verdict !== "clash") return <p className="t-caption">No current clash to resolve for this event.</p>;
  const slot = check.alternatives[0];
  if (!slot) return <p className="text-sm">Keep the class. Ask for meeting notes or agree another date with the organiser.</p>;
  const matched = review && review.event === event && label(review.slot) === label(slot);
  return <div className="mt-2 space-y-1 text-sm">
    <p>Keep the class. If {event.title} is flexible, move your calendar entry to <strong>{label(slot)}</strong>. Check with the organiser first. Only your copy will change.</p>
    {matched ? <>
      <p>Current time: {label(draft)}</p>
      <button type="button" className="press btn btn-primary btn-sm min-h-11" onClick={() => {
        const result = saveEntry({ ...draft, ...slot });
        if (!result.ok) setError(result.error);
        else setReview(null);
      }}>Confirm new event time</button>
      <button type="button" className="press btn btn-plain btn-sm min-h-11" onClick={() => setReview(null)}>Keep current time</button>
    </> : <button type="button" className="press btn btn-sm btn-tint min-h-11" onClick={() => { setReview({ event, slot }); setError(""); }}>Review new event time</button>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
