"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState } from "react";
import { ChevronDown, ListChecks, Plus } from "lucide-react";
import { dateLabel } from "@/lib/events/checks";
import { emptyDraft, LIMITS, TODO_CATEGORIES, type TodoCategory, type Todo } from "@/lib/plans/entries";
import { SPRING } from "@/lib/hooks";
import { useApp } from "@/lib/state";
import { DEMO_NOW, timeOf } from "@/lib/time";
import { ymd } from "@/lib/library/policy";
import { Segmented } from "@/components/ui/kit";
import { CheckButton, type EntryRef } from "./CalendarGrid";

const TODAY = ymd(DEMO_NOW.getTime());
const dueOrder = (a: Todo, b: Todo) => (a.due ?? "9999").localeCompare(b.due ?? "9999") || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title);
const dueText = (t: Todo) => (t.due ? `${t.due === TODAY ? "Today" : dateLabel(t.due)}${t.time ? `, ${t.time}` : ""}` : "No date");
const isLate = (t: Todo) => !t.done && !!t.due && (t.time ? `${t.due}T${t.time}` < `${TODAY}T${timeOf(DEMO_NOW)}` : t.due < TODAY);
const dateTimeField = "block min-h-[44px] w-full min-w-0 rounded-xl bg-surface-2 px-2 text-[16px] ring-1 ring-sep outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** The student's own to-do list: a quick add line, ticks that respond at once, and a tap to edit. Saved in this browser only. */
export function TodoPanel({ onEdit, onAddDate }: { onEdit: (ref: EntryRef) => void; onAddDate: (date: string) => void }) {
  const { hydrated, todos, saveEntry, setTodoDone } = useApp();
  const reduce = useReducedMotion();
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [error, setError] = useState("");
  const dateField = useRef<HTMLInputElement>(null);
  const [showDone, setShowDone] = useState(false);
  const [category, setCategory] = useState<TodoCategory>("Study");
  const list = useMemo(() => todos.filter((t) => (t.category ?? "Study") === category), [category, todos]);
  const open = useMemo(() => list.filter((t) => !t.done).sort(dueOrder), [list]);
  const done = useMemo(() => list.filter((t) => t.done).sort(dueOrder), [list]);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const result = saveEntry({ ...emptyDraft("todo", date, time), title: text, category });
    if (!result.ok) {
      setError(result.error);
      if (time && !date) dateField.current?.focus();
      return;
    }
    if (date) onAddDate(date);
    setText("");
    setDate("");
    setTime("");
    setError("");
  };

  const row = (t: Todo) => (
    <motion.li
      key={t.id}
      layout={!reduce}
      initial={reduce ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: t.done ? 0.55 : 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={SPRING}
      className="flex items-center gap-1 overflow-hidden"
    >
      <CheckButton checked={t.done} label={`Done: ${t.title}`} onToggle={() => setTodoDone(t.id, !t.done)} size={20} />
      <button type="button" onClick={() => onEdit({ kind: "todo", id: t.id })} aria-label={`${t.title}, ${dueText(t)}${isLate(t) ? ", overdue" : ""}. Edit`} className="press-row min-h-[44px] min-w-0 flex-1 rounded-xl px-2 py-1.5 text-left">
        <span className={`block text-[0.95rem] font-semibold leading-snug [overflow-wrap:anywhere] ${t.done ? "line-through" : ""}`}>{t.title}</span>
        <span className={`t-caption block ${isLate(t) ? "!font-semibold !text-red" : ""}`}>{isLate(t) ? "Overdue, " : t.due ? "Due " : ""}{dueText(t)}</span>
      </button>
    </motion.li>
  );

  const dateRequired = !!error && !!time && !date;

  return (
    <section aria-label="To-do list" className="flex min-w-0 flex-col">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="t-headline flex items-center gap-2 !text-[1.05rem]"><ListChecks size={18} className="text-accent" aria-hidden /> To-do List {hydrated && <span className="t-caption font-semibold">{open.length} open</span>}</h3>
        <Segmented label="To-do category" value={category} options={TODO_CATEGORIES.map((value) => ({ value, label: value }))} onChange={setCategory} />
      </div>

      {hydrated && open.length === 0 && <p className="t-sub mt-3">No open tasks.</p>}
      <ul className="mt-2 empty:hidden">
        <AnimatePresence initial={false}>{open.map(row)}</AnimatePresence>
      </ul>

      {done.length > 0 && (
        <>
          <button type="button" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone} className="press mt-1 inline-flex items-center gap-1 text-[0.88rem] font-semibold text-accent">
            Completed ({done.length}) <ChevronDown size={15} className={showDone ? "rotate-180" : ""} />
          </button>
          {showDone && <ul className="mt-1"><AnimatePresence initial={false}>{done.map(row)}</AnimatePresence></ul>}
        </>
      )}
      <form onSubmit={add} className="mt-3 space-y-2">
        <div className="flex items-center gap-2 rounded-full bg-surface-2 py-1 pl-4 pr-1 ring-1 ring-sep focus-within:ring-2 focus-within:ring-accent">
          <input value={text} onChange={(e) => { setText(e.target.value); setError(""); }} aria-label="New to-do" enterKeyHint="done" autoComplete="off" maxLength={LIMITS.title} placeholder={`Add a to-do to ${category}.`} className="min-h-[40px] min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-label-3" />
          <button type="submit" aria-label="Add this to-do" className="press btn btn-sm btn-primary" disabled={!text.trim()}><Plus size={15} /> Add</button>
        </div>
        <div className="grid max-w-sm grid-cols-2 gap-2.5">
          <label className="t-caption min-w-0 font-semibold">
            Due date <span className="font-normal text-label-3">(optional)</span>
            <input ref={dateField} type="date" value={date} onChange={(e) => { setDate(e.target.value); setError(""); }} className={`${dateTimeField} mt-1`} aria-invalid={dateRequired} aria-describedby={dateRequired ? "new-todo-error" : undefined} />
          </label>
          <label className="t-caption min-w-0 font-semibold">
            Due time <span className="font-normal text-label-3">(optional)</span>
            <input type="time" value={time} onChange={(e) => { setTime(e.target.value); setError(""); }} className={`${dateTimeField} mt-1`} />
          </label>
        </div>
        {error && <p id="new-todo-error" role="alert" className="text-[0.85rem] font-semibold text-red">{error}</p>}
      </form>
    </section>
  );
}
