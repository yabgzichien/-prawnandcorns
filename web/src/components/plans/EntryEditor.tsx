"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CalendarDays, CheckSquare, Trash2, Undo2 } from "lucide-react";
import { dateLabel, isTime } from "@/lib/events/checks";
import { hourAfter, freeTimesFor, overlapsFor, validateDraft, LIMITS, type EntryDraft, type EntryKind } from "@/lib/plans/entries";
import { ClashResolver } from "./ClashResolver";
import { scheduledAt, timeText } from "@/lib/calendar/timeline";
import { useTimeline } from "@/components/home/useTimeline";
import { assessEntry } from "@/lib/plans/assess";
import { useAgentSources } from "@/components/agent/useAgentSources";
import { Segmented } from "@/components/ui/kit";

const field = "min-h-[44px] w-full min-w-0 rounded-xl bg-surface-2 px-3 text-[16px] ring-1 ring-sep outline-none placeholder:text-label-3 focus-visible:ring-2 focus-visible:ring-accent";
const label = "t-caption mb-1 block font-semibold";

const KIND_OPTIONS: { value: "event" | "todo"; label: string }[] = [{ value: "event", label: "Event" }, { value: "todo", label: "To-do" }];

export type SaveResult = { ok: true } | { ok: false; error: string };

/**
 * One form for adding and editing a calendar event, a reminder or a to-do. Used in the calendar sheet and inside the assistant's card.
 * It never saves by itself: the student presses the button, the app checks the draft again, and only then is it written.
 */
export function EntryEditor({ initial, mode, onSave, onDelete, onCancel, submitLabel, autoFocus = true, notes = [], idPrefix = "entry", stickyActions = false }: {
  initial: EntryDraft;
  mode: "create" | "edit";
  onSave: (draft: EntryDraft) => SaveResult;
  onDelete?: () => void;
  onCancel?: () => void;
  submitLabel?: string;
  autoFocus?: boolean;
  /** Things the assistant wants the student to know, such as an assumed end time. */
  notes?: string[];
  idPrefix?: string;
  /** In a sheet: keep the buttons in view while the form scrolls. */
  stickyActions?: boolean;
}) {
  const [d, setD] = useState<EntryDraft>(initial);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);
  const startRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const items = useTimeline();
  // the end follows the start until the student sets an end themselves
  const [endIsAuto, setEndIsAuto] = useState(mode === "create" && (!initial.end || initial.end === hourAfter(initial.start)));

  useEffect(() => { if (autoFocus) titleRef.current?.focus({ preventScroll: true }); }, [autoFocus]);

  const [previousTime, setPreviousTime] = useState<{ start: string; end: string; auto: boolean } | null>(null);
  const set = (patch: Partial<EntryDraft>) => {
    if ("start" in patch || "end" in patch || "date" in patch) setPreviousTime(null);
    setError("");
    setD((cur) => ({ ...cur, ...patch }));
  };
  const setStart = (start: string) => set({ start, ...(d.kind === "event" && endIsAuto && isTime(start) ? { end: hourAfter(start) } : {}) });
  const setKind = (kind: EntryKind) => { setPreviousTime(null); if (stickyActions) formRef.current?.parentElement?.scrollTo({ top: 0 }); setError(""); setD((cur) => ({ ...cur, kind, end: kind === "event" ? cur.end || hourAfter(cur.start) : "" })); };

  const overlaps = useMemo(() => overlapsFor(items, d), [items, d]);
  const { sources, prefs } = useAgentSources();
  const options = useMemo(() => {
    if (!overlaps.length || freeTimesFor(items, d).length || idPrefix === "agent-entry") return null;
    return assessEntry(d, sources, prefs).alternatives.filter(slot => !overlapsFor(items, { ...d, ...slot }).length);
  }, [d, idPrefix, items, overlaps, prefs, sources]);
  const dueConflict = d.kind === "todo" ? scheduledAt(items, d.date, d.start)[0] : undefined;
  const blocking = touched ? validateDraft(d) : null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    const r = onSave(d);
    if (!r.ok) { setError(r.error); if (!d.title.trim()) titleRef.current?.focus(); }
  };

  const id = (k: string) => `${idPrefix}-${k}`;
  const shownError = error || blocking || "";
  const titleError = !!shownError && !d.title.trim();

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="space-y-3.5">
      {mode === "create" && d.kind !== "reminder" && (
        <Segmented label="What are you adding" value={d.kind as "event" | "todo"} options={KIND_OPTIONS} onChange={setKind} />
      )}

      <div>
        <label htmlFor={id("title")} className={label}>Title</label>
        <input id={id("title")} ref={titleRef} value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={120} autoComplete="off" enterKeyHint="done" placeholder={d.kind === "todo" ? "e.g. Buy a calculator" : d.kind === "reminder" ? "e.g. Bring my ID" : "e.g. Dentist appointment"} className={`${field}${titleError ? " ring-red" : ""}`} aria-invalid={titleError} aria-describedby={titleError ? id("title-error") : undefined} />
        {titleError && <p id={id("title-error")} role="alert" className="mt-1 text-sm font-medium text-red">{shownError}</p>}
      </div>

      {d.kind === "todo" && <div>
        <label htmlFor={id("description")} className={label}>Description <span className="font-normal text-label-3">(optional)</span></label>
        <textarea id={id("description")} value={d.description ?? ""} onChange={(e) => set({ description: e.target.value })} maxLength={LIMITS.description} rows={3} placeholder="Add details about this task" className={`${field} block resize-y py-2`} />
      </div>}

      {d.kind === "todo" ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor={id("date")} className={label}>Due date <span className="font-normal text-label-3">(optional)</span></label>
            <input id={id("date")} type="date" value={d.date} onChange={(e) => set(e.target.value ? { date: e.target.value } : { date: "", start: "" })} className={field} />
          </div>
          <div>
            <label htmlFor={id("start")} className={label}>Due time <span className="font-normal text-label-3">(optional)</span></label>
            <input id={id("start")} type="time" value={d.start} onChange={(e) => set({ start: e.target.value })} disabled={!d.date} className={`${field} disabled:opacity-50`} />
          </div>
        </div>
      ) : (
        <>
          <div>
            <label htmlFor={id("date")} className={label}>Date</label>
            <input id={id("date")} type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} className={field} />
          </div>
          <div className={d.kind === "event" ? "grid grid-cols-2 gap-2.5" : ""}>
            <div>
              <label htmlFor={id("start")} className={label}>{d.kind === "event" ? "Starts" : "Time"}</label>
              <input ref={startRef} id={id("start")} type="time" value={d.start} onChange={(e) => setStart(e.target.value)} className={field} />
            </div>
            {d.kind === "event" && (
              <div>
                <label htmlFor={id("end")} className={label}>Ends</label>
                <input id={id("end")} type="time" value={d.end} onChange={(e) => { setEndIsAuto(false); set({ end: e.target.value }); }} className={field} />
              </div>
            )}
          </div>
          {d.kind === "event" && (
            <div>
              <label htmlFor={id("place")} className={label}>Place <span className="font-normal text-label-3">(optional)</span></label>
              <input id={id("place")} value={d.place} onChange={(e) => set({ place: e.target.value })} maxLength={60} autoComplete="off" placeholder="A3-601, Library, Town" className={field} />
            </div>
          )}
        </>
      )}

      {overlaps.length > 0 ? (
        <div className="rounded-2xl border border-sep bg-surface-2 px-3 py-3 text-sm">
          <div role="status" className="flex items-start gap-2">
            <AlertTriangle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-orange" aria-hidden />
            <div className="min-w-0 flex-1">
              {overlaps.map((item, index) => (
                <p key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-semibold [overflow-wrap:anywhere]">{index === 0 && "Overlaps: "}{item.title}</span>
                  <span className="whitespace-nowrap tabular-nums text-label-2">{timeText(item)}</span>
                </p>
              ))}
              <p className="mt-0.5 text-label-2">You can still save this time.</p>
            </div>
          </div>
      {options && <div className="space-y-1.5" role="group" aria-label="Compass suggestions">
        <p className="text-sm font-medium">{options.length ? "Compass found time for the same duration. Pick a time to preview it." : "Keep the class or booking. Ask for another time or the meeting notes."}</p>
        <div className="flex flex-wrap gap-2">
          {options.map(slot => <button type="button" className="press btn btn-sm btn-tint min-h-11" key={slot.date + slot.start}
            onClick={() => { set(slot); setEndIsAuto(false); }}>{dateLabel(slot.date)}, {slot.start} to {slot.end}</button>)}
        </div>
      </div>}
          <ClashResolver draft={d} onUseTime={(time) => {
            set(time);
            setPreviousTime({ start: d.start, end: d.end, auto: endIsAuto });
            setEndIsAuto(false);
          }} />
        </div>
      ) : previousTime && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-accent-soft pl-3 pr-1 text-sm">
          <span role="status" className="tabular-nums">Draft time: <strong>{d.start} to {d.end}</strong></span>
          <button autoFocus type="button" className="press flex min-h-11 scroll-mb-24 items-center gap-1 rounded-lg px-2 font-semibold" onClick={() => {
            setEndIsAuto(previousTime.auto);
            set({ start: previousTime.start, end: previousTime.end });
            startRef.current?.focus();
          }}>
            <Undo2 size={16} strokeWidth={1.75} aria-hidden /> Undo
          </button>
        </div>
      )}
      {dueConflict && <div role="status" className="flex items-start gap-2 rounded-xl bg-orange-soft px-3 py-2.5 text-[0.85rem] text-orange">
        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
        <p>Due during {dueConflict.title}. You can still save it.</p>
      </div>}
      {notes.length > 0 && <p className="t-caption [overflow-wrap:anywhere]">{notes.join(" ")}</p>}
      {shownError && !titleError && <p role="alert" className="text-[0.88rem] font-semibold text-red [overflow-wrap:anywhere]">{shownError}</p>}

      <div className={`flex flex-wrap items-center gap-2 pt-1 ${stickyActions ? "sticky bottom-0 z-10 -mx-5 border-t border-sep bg-surface px-5 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]" : ""}`}>
        {mode === "edit" && onDelete && (
          <button type="button" onClick={onDelete} className="press btn btn-plain mr-auto text-red"><Trash2 size={16} /> Delete</button>
        )}
        <span className="ml-auto flex min-w-0 flex-wrap justify-end gap-2">
          {onCancel && <button type="button" onClick={onCancel} className="press btn btn-plain">Cancel</button>}
          <button type="submit" className="press btn btn-primary">{d.kind === "todo" ? <CheckSquare size={16} /> : <CalendarDays size={16} />} {submitLabel ?? (mode === "edit" ? "Save" : d.kind === "todo" ? "Add to-do" : "Add to calendar")}</button>
        </span>
      </div>
      {d.date && d.kind === "event" && isTime(d.start) && <p className="sr-only" aria-live="polite">{dateLabel(d.date)}, {d.start} to {d.end}</p>}
    </form>
  );
}
