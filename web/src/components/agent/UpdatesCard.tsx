"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronRight, Clock, Copy, ExternalLink, Mail, Pencil, Sparkles, Undo2 } from "lucide-react";
import { extraHardBlocks } from "@/lib/intelligence";
import { checkFix, type FixCheck } from "@/lib/updates/validate";
import { alternativeSlots, studyClashes } from "@/lib/updates/resolve";
import type { Fix, UpdatesProposal } from "@/lib/updates/types";
import type { CardResolutionState } from "@/lib/chat-history/types";
import { classBlocksFrom, tasksWithGoals } from "@/lib/planning-demo";
import { asMalaysiaIso, type StudySession } from "@/lib/planning";
import { composeLecturerEmail, mailtoHref } from "@/lib/email";
import { DEMO_NOW, dateShort, dayShort, timeOf } from "@/lib/time";
import { useApp } from "@/lib/state";
import { useCampus } from "@/lib/sync/CampusProvider";
import { InvitationAdvice } from "./EventAlternatives";
import { Pill } from "@/components/ui/kit";
import { RippleSummary, RippleFollowThrough } from "./RippleSummary";
import { AssignmentFollowThrough } from "./AssignmentFollowThrough";
import { SendEmailButton, useSentMail } from "@/components/mail/SendEmail";
import { habitSignalsFromReview, recordHabits } from "@/lib/habits";

const when = (iso: string) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? `${dayShort(d)} ${dateShort(d)}, ${timeOf(d)}` : "invalid time"; };
const range = (a: string, b: string) => `${when(a)} to ${timeOf(new Date(b))}`;
const dayIndexMY = (ms: number) => Math.floor((ms + 8 * 3600_000) / 86400_000);
function formatDaysLeft(dueIso: string, nowMs: number): string {
  const dueMs = Date.parse(dueIso);
  if (!Number.isFinite(dueMs)) return "";
  const days = dayIndexMY(dueMs) - dayIndexMY(nowMs);
  if (days < 0) return "";
  if (days === 0) return " (due today)";
  if (days === 1) return " (1 day left)";
  return ` (${days} days left)`;
}
function formatDuration(startIso: string, endIso: string): string {
  const mins = Math.round((Date.parse(endIso) - Date.parse(startIso)) / 60_000);
  if (!Number.isFinite(mins) || mins <= 0) return "";
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs && rem ? `${hrs} hr ${rem} min` : hrs ? `${hrs} hr` : `${rem} min`;
}
const isChange = (f: Fix) => f.type === "add_study_session" || f.type === "move_study_session" || f.type === "remove_study_session" || f.type === "add_reminder" || f.type === "add_calendar_event";
const editable = (f: Fix) => f.type === "add_study_session" || f.type === "move_study_session" || f.type === "add_reminder" || f.type === "add_calendar_event";

function title(fix: Fix, sessions: StudySession[]): string {
  switch (fix.type) {
    case "add_study_session": return `Add study session "${fix.title}", ${range(fix.start, fix.end)}`;
    case "move_study_session": {
      const s = sessions.find((x) => x.id === fix.sessionId);
      return `Move study session "${s?.title ?? fix.sessionId}"${s ? ` from ${range(s.start, s.end)}` : ""} to ${range(fix.start, fix.end)}`;
    }
    case "remove_study_session": return `Remove study session "${sessions.find((x) => x.id === fix.sessionId)?.title ?? fix.sessionId}"`;
    case "add_reminder": return `Add reminder: ${fix.title} (${when(fix.at)})`;
    case "add_calendar_event": return `Add to your calendar: ${fix.title}, ${range(fix.start, fix.end)}${fix.place ? `, ${fix.place}` : ""}`;
    case "acknowledge": return fix.summary;
    case "ask_question": return fix.question;
  }
}

const local = (iso: string) => iso.slice(0, 16);
const fromLocal = (v: string) => `${v}:00+08:00`;

/**
 * The approval card. The agent proposes; nothing here is saved until the student approves.
 * Each row can be unticked or edited, and a single Undo restores the plan as it was.
 */
export function UpdatesCard({
  card,
  historical,
  cardState,
  onCardStateChange,
}: {
  card: { proposal: UpdatesProposal };
  historical?: boolean;
  cardState?: CardResolutionState;
  onCardStateChange?: (state: CardResolutionState | null) => void;
}) {
  const { studySessions, reminders, personalEvents, submitted, bookings, goals, applyUpdates, undoLastApply, lastApply, showToast } = useApp();
  const { data, changes } = useCampus();
  const { proposal } = card;
  const [selected, setSelected] = useState<Set<string>>(() => new Set(proposal.fixes.filter((f) => f.type !== "ask_question").map((f) => f.id)));
  const [edits, setEdits] = useState<Record<string, Record<string, string>>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, "asked" | "ignored">>({});
  const [draftFor, setDraftFor] = useState<string | null>(null);
  // Moves Compass added while resolving a clash (keep the new event, move the study session). Not saved until approved.
  const [extras, setExtras] = useState<Fix[]>([]);
  const [status, setStatus] = useState<{ kind: "review" } | { kind: "saved"; applyId: number; summary: string } | { kind: "rejected" }>(() => {
    if (cardState?.status === "saved") return { kind: "saved", applyId: -1, summary: cardState.summary };
    if (cardState?.status === "rejected") return { kind: "rejected" };
    return { kind: "review" };
  });
  const [error, setError] = useState("");

  const effective = useMemo(() => [...proposal.fixes, ...extras].map((f): Fix => ({ ...f, ...(edits[f.id] ?? {}) } as Fix)), [proposal.fixes, extras, edits]);
  const plan = useMemo(() => ({ studySessions, reminders, personalEvents }), [studySessions, reminders, personalEvents]);
  const ctx = useMemo(() => ({
    now: asMalaysiaIso(DEMO_NOW.getTime()), tasks: tasksWithGoals(data.assignments, goals, submitted), classBlocks: [...classBlocksFrom(data.classes), ...extraHardBlocks(bookings)],
    changeIds: new Set(changes.map((c) => c.id)),
  }), [data, submitted, changes, bookings, goals]);
  const effectiveStatus = cardState?.status === "saved" && status.kind === "review"
    ? { kind: "saved" as const, applyId: -1, summary: cardState.summary }
    : cardState?.status === "rejected" && status.kind === "review"
      ? { kind: "rejected" as const }
      : status;
  const reviewing = effectiveStatus.kind === "review";
  const checks = useMemo(() => new Map<string, FixCheck>(effective.map((f) => {
    if (!reviewing) return [f.id, { ok: true } as FixCheck];
    const baseCheck = checkFix(f, plan, ctx);
    if (!baseCheck.ok) return [f.id, baseCheck];
    if (f.type === "add_calendar_event" && personalEvents.some((e) => e.title === f.title && e.start === f.start && e.end === f.end)) {
      return [f.id, { ok: false, error: "Already in your saved plans." }];
    }
    if (f.type === "add_study_session" && studySessions.some((s) => s.title === f.title && s.start === f.start && s.end === f.end)) {
      return [f.id, { ok: false, error: "Already in your saved study plan." }];
    }
    return [f.id, baseCheck];
  })), [effective, plan, ctx, reviewing, personalEvents, studySessions]);
  const chosen = effective.filter((f) => selected.has(f.id) && f.type !== "ask_question");
  const answered = effective.filter((f) => f.type === "ask_question" && answers[f.id]);
  const blocked = chosen.filter((f) => checks.get(f.id)?.ok === false);

  // Notes that only mark notices as reviewed change nothing in the plan, so they are saved at once
  // with an Undo. Anything that adds, moves or removes something still waits for the student.
  const autoTried = useRef(false);
  const onlyAcknowledgements = proposal.fixes.length > 0 && proposal.fixes.every((f) => f.type === "acknowledge");
  const readyToAuto = onlyAcknowledgements && !proposal.ripple?.length && !historical && reviewing && !cardState && chosen.length === proposal.fixes.length && blocked.length === 0;
  useEffect(() => {
    if (!readyToAuto || autoTried.current) return;
    autoTried.current = true;
    const result = applyUpdates(chosen);
    queueMicrotask(() => {
      if (result.ok) {
        setStatus({ kind: "saved", applyId: result.applyId, summary: result.summary });
        onCardStateChange?.({ status: "saved", summary: result.summary, at: new Date().toISOString() });
      } else setError(result.error);
    });
  });

  const singleNewAssignment = Boolean(
    proposal.assignmentMeta &&
    !historical &&
    proposal.ripple?.length === 1 &&
    proposal.ripple[0].kind === "deadline" &&
    proposal.notes.length === 0 &&
    proposal.fixes.every((f) => f.type === "add_study_session" || f.type === "acknowledge") &&
    proposal.fixes.filter((f) => f.type === "add_study_session").length <= 1
  );
  const assignmentId = proposal.ripple?.find((i) => i.assignmentId)?.assignmentId;

  if (effectiveStatus.kind === "rejected") {
    return <div className="rounded-2xl border border-sep bg-surface p-4"><p className="text-[0.9rem] font-medium" role="status">Rejected. Nothing was saved, and these updates are still waiting for review.</p>{singleNewAssignment && assignmentId ? <div className="mt-3"><AssignmentFollowThrough assignmentId={assignmentId} compact /></div> : <RippleFollowThrough impacts={proposal.ripple}/>}</div>;
  }
  if (effectiveStatus.kind === "saved") {
    const canUndo = effectiveStatus.applyId > 0 && lastApply?.id === effectiveStatus.applyId;
    return (
      <div className="rounded-2xl border border-sep bg-surface p-4"><div className="flex flex-wrap items-center gap-3" role="status">
        <CheckCircle2 size={18} className="shrink-0 text-green" aria-hidden />
        <p className="min-w-0 flex-1 text-[0.9rem] font-medium">
          {effectiveStatus.applyId < 0 ? `Previously approved: ${effectiveStatus.summary}` : effectiveStatus.summary}
        </p>
        {canUndo && <button onClick={() => { if (undoLastApply()) { setStatus({ kind: "review" }); onCardStateChange?.(null); } }} className="press btn btn-sm btn-tint"><Undo2 size={14} /> Undo</button>}
      </div>{singleNewAssignment && assignmentId ? <div className="mt-3 border-t border-sep pt-3"><AssignmentFollowThrough assignmentId={assignmentId} compact /></div> : <>{proposal.ripple?.some(i => i.kind === "booking" || i.kind === "event" || i.kind === "travel") && <details className="mt-2"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium text-accent">Other impacts to review</summary><RippleSummary impacts={proposal.ripple.filter(i => i.kind === "booking" || i.kind === "event" || i.kind === "travel")}/></details>}<RippleFollowThrough impacts={proposal.ripple}/></>}</div>
    );
  }

  const changesList = effective.filter((f) => isChange(f));
  const selectedChanges = chosen.filter(isChange).length;
  const selectedNotices = chosen.filter(f => f.type === "acknowledge").length;
  const rippleReview = Boolean(proposal.ripple?.length);
  const notedList = effective.filter((f) => f.type === "acknowledge");
  const questions = effective.filter((f) => f.type === "ask_question");
  const selectableFixes = effective.filter((f) => f.type !== "ask_question");
  const allFixesSelected = selectableFixes.length > 0 && selectableFixes.every((f) => selected.has(f.id));
  const set = (id: string, patch: Record<string, string>) => { setError(""); setEdits((all) => ({ ...all, [id]: { ...(all[id] ?? {}), ...patch } })); };
  const toggle = (id: string) => setSelected((cur) => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAllSelectable = () => {
    setSelected(allFixesSelected ? new Set() : new Set(selectableFixes.map((f) => f.id)));
  };

  const row = (f: Fix) => {
    const check = checks.get(f.id);
    const bad = check && !check.ok ? check.error : "";
    const isSelected = selected.has(f.id);
    const hasConflict = Boolean(bad && isSelected);
    const change = f.type === "acknowledge" ? changes.find(c => c.id === f.changeId) : undefined;
    const record = change?.system === "ac" && change.item.kind === "class" ? "Academic Centre timetable"
      : change?.system === "ac" && change.item.kind === "notice" ? "Academic Centre announcement" : null;
    const original = f.type === "move_study_session" ? studySessions.find(s => s.id === f.sessionId) : undefined;
    return (
      <li key={f.id} className={`py-3 transition-opacity ${hasConflict ? "-mx-1 rounded-xl bg-red-soft/45 px-2.5 ring-1 ring-red/30" : !isSelected ? "opacity-65" : ""}`}>
        <div className="flex items-start gap-3">
          <input type="checkbox" checked={isSelected} onChange={() => toggle(f.id)} aria-label={title(f, studySessions)} className="mt-1 h-5 w-5 shrink-0 accent-[var(--accent)]" />
          <div className="min-w-0 flex-1">
            {record && <p className="mb-1 text-xs font-semibold text-label-2">{record}</p>}
            {f.type === "move_study_session" && original ? <>
              <p className="break-words text-[0.9rem] font-semibold leading-snug">{original.title}</p>
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 text-xs">
                <div className="min-w-0 rounded-lg bg-surface-2 p-2"><p className="text-label-2">Before</p><p className="mt-1 font-medium tabular-nums">{range(original.start, original.end)}</p></div>
                <ArrowRight size={14} className="text-label-2"/>
                <div className="min-w-0 rounded-lg bg-surface-2 p-2"><p className="text-label-2">Proposed</p><p className="mt-1 font-semibold tabular-nums text-accent">{range(f.start, f.end)}</p></div>
              </div>
            </> : <p className="break-words text-[0.9rem] font-semibold leading-snug">{title(f, studySessions)}</p>}
            <p className="t-caption mt-1 break-words">{f.reason}</p>
            <details className="mt-1 text-xs text-label-2"><summary className="cursor-pointer">Source</summary><p className="mt-1">{f.source}</p></details>
            {f.type === "add_calendar_event" && <InvitationAdvice event={{ ...f, id: "" }}/>}
            {f.type !== "add_calendar_event" && f.warning && <p className="mt-1"><Pill tone="orange">{f.warning}</Pill></p>}
            {editing === f.id && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {f.type === "add_reminder" ? (
                  <label className="text-[0.76rem] font-medium text-label-2">Remind me at
                    <input type="datetime-local" step={300} value={local(f.at)} onChange={(e) => set(f.id, { at: fromLocal(e.target.value) })} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface px-2 py-2 text-[0.82rem] text-label" />
                  </label>
                ) : f.type === "add_study_session" || f.type === "move_study_session" || f.type === "add_calendar_event" ? (
                  <>
                    <label className="text-[0.76rem] font-medium text-label-2">Start
                      <input type="datetime-local" step={300} value={local(f.start)} onChange={(e) => set(f.id, { start: fromLocal(e.target.value) })} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface px-2 py-2 text-[0.82rem] text-label" />
                    </label>
                    <label className="text-[0.76rem] font-medium text-label-2">End
                      <input type="datetime-local" step={300} value={local(f.end)} onChange={(e) => set(f.id, { end: fromLocal(e.target.value) })} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface px-2 py-2 text-[0.82rem] text-label" />
                    </label>
                  </>
                ) : null}
              </div>
            )}
            {bad && isSelected && <p className="mt-1.5 text-[0.8rem] text-red" role="alert">{bad}</p>}
            {bad && isSelected && reviewing && <Resolution options={alternativeSlots(f, plan, ctx).map((o) => ({ key: o.start, label: `Move to ${range(o.start, o.end)}`, apply: () => set(f.id, { start: o.start, end: o.end }) }))} />}
            {!bad && isSelected && reviewing && f.type === "add_calendar_event" && (() => {
              const clash = studyClashes(f, studySessions).find((s) => !effective.some((x) => x.type === "move_study_session" && x.sessionId === s.id));
              if (!clash) return null;
              const withEvent = { ...plan, personalEvents: [...plan.personalEvents, { id: `pending:${f.id}`, title: f.title, start: f.start, end: f.end }] };
              const move: Fix = { id: `resolve:${f.id}:${clash.id}`, type: "move_study_session", sessionId: clash.id, start: clash.start, end: clash.end, reason: `Makes room for ${f.title}.`, source: "Compass, to resolve the overlap" };
              const slot = alternativeSlots(move, withEvent, ctx, 1)[0];
              return <Resolution intro={`Keep ${f.title} and move your study session "${clash.title}" instead?`} options={slot ? [{ key: slot.start, label: `Move study to ${range(slot.start, slot.end)}`, apply: () => { setExtras((xs) => [...xs, { ...move, start: slot.start, end: slot.end }]); setSelected((cur) => new Set(cur).add(move.id)); } }] : []} />;
            })()}
          </div>
          {editable(f) && (
            <button
              type="button"
              onClick={() => setEditing(editing === f.id ? null : f.id)}
              aria-expanded={editing === f.id}
              className={`press inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[0.78rem] font-semibold transition-colors ${editing === f.id ? "bg-accent-soft text-accent" : "bg-surface-2 text-accent hover:bg-accent-soft"}`}
              aria-label={`Edit: ${title(f, studySessions)}`}
            >
              <Pencil size={13} aria-hidden /> {editing === f.id ? "Done" : "Edit"}
            </button>
          )}
        </div>
      </li>
    );
  };

  // What the student kept, moved or turned down teaches the next plan. Only study sessions count.
  const learn = (rejectedAll: boolean) => {
    if (historical) return;
    recordHabits(habitSignalsFromReview({ proposed: proposal.fixes, effective, chosen: new Set(chosen.map((f) => f.id)), rejectedAll, at: new Date().toISOString() }));
  };

  const approve = () => {
    setError("");
    const result = applyUpdates([...chosen, ...answered]);
    if (result.ok) {
      learn(false);
      setStatus({ kind: "saved", applyId: result.applyId, summary: result.summary });
      onCardStateChange?.({ status: "saved", summary: result.summary, at: new Date().toISOString() });
    } else setError(result.error);
  };

  if (singleNewAssignment && proposal.assignmentMeta) {
    const meta = proposal.assignmentMeta;
    const studyFix = changesList[0];
    const studyCheck = studyFix ? checks.get(studyFix.id) : undefined;
    const studyBad = studyCheck && !studyCheck.ok ? studyCheck.error : "";
    const studySelected = studyFix ? selected.has(studyFix.id) : false;
    const studyConflict = Boolean(studyBad && studySelected);
    const studyDuration = studyFix && studyFix.type === "add_study_session" ? formatDuration(studyFix.start, studyFix.end) : "";
    const sources = [...new Set([...changesList, ...notedList].map((f) => f.source).filter(Boolean))];
    const workloadParts = [
      meta.weight ? `${meta.weight}% weight` : "",
      meta.otherDeadlines ? `${meta.otherDeadlines} other ${meta.otherDeadlines === 1 ? "deadline" : "deadlines"} before then` : "",
    ].filter(Boolean);

    return (
      <section className="overflow-hidden rounded-2xl border border-sep bg-surface shadow-[var(--shadow-sm)]" aria-label="Review proposed updates">
        <div className="px-3.5 pt-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-label-2">New assignment</h3>
        </div>

        <div className="space-y-1 px-3.5 pb-3 pt-2">
          {meta.course && <p className="text-xs font-semibold text-accent">{meta.course}</p>}
          <p className="break-words text-[1rem] font-extrabold leading-snug tracking-tight text-label">{meta.title}</p>
          <p className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-semibold text-red">
            <Clock size={13} className="shrink-0" aria-hidden />
            <span>Due {when(meta.due)}{formatDaysLeft(meta.due, DEMO_NOW.getTime())}</span>
          </p>
        </div>

        {studyFix && studyFix.type === "add_study_session" && (
          <div className={`mx-3 space-y-2 rounded-xl border p-3 ${studyConflict ? "border-red/50 bg-red-soft/45" : "border-accent bg-accent-soft/35"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${studyConflict ? "text-red" : "text-accent"}`}>You can study at this time</span>
              <button
                type="button"
                onClick={() => setEditing(editing === studyFix.id ? null : studyFix.id)}
                aria-expanded={editing === studyFix.id}
                aria-label={`Edit: ${title(studyFix, studySessions)}`}
                className="press inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-sep bg-surface-2 px-2 py-1 text-xs font-semibold text-accent"
              >
                <Pencil size={12} aria-hidden /> {editing === studyFix.id ? "Done" : "Edit"}
              </button>
            </div>
            <label className={`flex cursor-pointer items-start gap-2.5 transition-opacity ${studySelected ? "" : "opacity-55"}`}>
              <input
                type="checkbox"
                checked={studySelected}
                onChange={() => toggle(studyFix.id)}
                aria-label={title(studyFix, studySessions)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[0.88rem] font-bold leading-snug tabular-nums text-label">{range(studyFix.start, studyFix.end)}</p>
                <p className="mt-0.5 text-xs text-label-2">{studyConflict ? "Conflict detected." : `${studyDuration ? `${studyDuration} free slot. ` : ""}Untick to skip.`}</p>
              </div>
            </label>
            {editing === studyFix.id && (
              <div className="grid gap-2 pt-1 sm:grid-cols-2">
                <label className="text-xs font-medium text-label-2">Start
                  <input type="datetime-local" step={300} value={local(studyFix.start)} onChange={(e) => set(studyFix.id, { start: fromLocal(e.target.value) })} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface-2 px-2 py-2 text-xs text-label" />
                </label>
                <label className="text-xs font-medium text-label-2">End
                  <input type="datetime-local" step={300} value={local(studyFix.end)} onChange={(e) => set(studyFix.id, { end: fromLocal(e.target.value) })} className="mt-1 block w-full min-w-0 rounded-lg border border-sep bg-surface-2 px-2 py-2 text-xs text-label" />
                </label>
              </div>
            )}
            {studyBad && studySelected && <p className="text-xs text-red" role="alert">{studyBad}</p>}
            {studyBad && studySelected && reviewing && <Resolution options={alternativeSlots(studyFix, plan, ctx).map((o) => ({ key: o.start, label: `Move to ${range(o.start, o.end)}`, apply: () => set(studyFix.id, { start: o.start, end: o.end }) }))} />}
          </div>
        )}

        <div className="space-y-2 px-3.5 pb-2 pt-3">
          {assignmentId && <AssignmentFollowThrough assignmentId={assignmentId} compact />}
          <details className="group border-t border-sep pt-2">
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 py-1 text-xs font-semibold text-label-2">
              <ChevronRight size={14} className="shrink-0 transition-transform group-open:rotate-90" aria-hidden />
              Details
            </summary>
            <div className="mt-1.5 space-y-1.5 rounded-lg bg-surface-3 p-2.5 text-xs text-label-2">
              {meta.publishedBy && <p><strong className="text-label">Published by:</strong> {meta.publishedBy}</p>}
              {workloadParts.length > 0 && <p><strong className="text-label">Workload:</strong> {workloadParts.join(", ")}</p>}
              {sources.length > 0 && <p><strong className="text-label">Source:</strong> {sources.join(", ")}</p>}
              {notedList.length > 0 && (
                <div className="space-y-1 border-t border-sep pt-1.5">
                  {notedList.map((n) => (
                    <label key={n.id} className="flex items-start gap-2">
                      <input type="checkbox" checked={selected.has(n.id)} onChange={() => toggle(n.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
                      <span className="min-w-0 flex-1">{n.type === "acknowledge" ? n.summary : n.reason}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </details>
          {error && <p className="rounded-lg bg-red-soft px-3 py-2 text-xs text-red" role="alert">{error}</p>}
        </div>

        <div className="border-t border-sep bg-surface px-3.5 py-2.5" aria-label="Updates review actions">
          <p className="mb-2 text-xs text-label-3">Fictional data. Saved in this browser, with undo.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={approve} disabled={(chosen.length === 0 && answered.length === 0) || blocked.length > 0} className="press btn btn-primary min-h-11 flex-1 justify-center disabled:cursor-not-allowed disabled:opacity-40">
              <Check size={16} /> {selectedChanges > 0 ? `Approve ${selectedChanges} ${selectedChanges === 1 ? "change" : "changes"}` : "Mark reviewed"}
            </button>
            <button type="button" onClick={() => {
              learn(true);
              setStatus({ kind: "rejected" });
              onCardStateChange?.({ status: "rejected", summary: "Rejected. Nothing was saved.", at: new Date().toISOString() });
            }} className="press btn btn-plain min-h-11 flex-1 justify-center">Reject all</button>
          </div>
          {blocked.length > 0 && <p className="mt-2 text-xs text-red" role="status">Pick one of the free times Compass found, edit the time, or untick the highlighted row before approving.</p>}
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-sep bg-surface shadow-[var(--shadow-sm)]" aria-label="Review proposed updates">
      <div className="flex flex-wrap items-start justify-between gap-2 px-3.5 pt-3.5">
        <div><h3 className="text-[0.95rem] font-semibold">{proposal.ripple?.length ? "Review the impact" : "Proposed updates"}</h3><p className="t-caption">{historical ? "Historical proposal, checked against current plans. " : ""}Only your personal plan can change.</p></div>
        {changesList.length > 0 && <Pill tone="orange">Not saved</Pill>}
      </div>

      <div className="p-3.5">
        {proposal.ripple?.length ? <RippleSummary impacts={proposal.ripple}/> : null}
        {proposal.notes.map((n) => <p key={n} className="mb-2 flex gap-2 rounded-lg bg-orange-soft px-3 py-2 text-[0.8rem] text-orange"><AlertTriangle size={15} className="mt-0.5 shrink-0" />{n}</p>)}
        {proposal.fixes.length === 0 && <p className="rounded-lg bg-surface-2 px-3 py-2 text-[0.85rem]">Nothing to change in your plan.</p>}

        {changesList.length > 0 && <>
          <div className="mt-1 flex items-center justify-between gap-2">
            <h4 className="text-[0.9rem] font-semibold">Suggested changes</h4>
            {changesList.length + notedList.length >= 2 && (
              <button type="button" onClick={toggleAllSelectable} className="press text-xs font-semibold text-accent underline-offset-2 hover:underline">
                {allFixesSelected ? "Clear" : "Select all"}
              </button>
            )}
          </div>
          <ul className="divide-y divide-sep">{changesList.map(row)}</ul>
        </>}
        {notedList.length > 0 && <details open={!proposal.ripple?.length || undefined}>
          <summary className="mt-3 min-h-11 cursor-pointer py-3 text-[0.8rem] font-semibold text-label-2">Campus notices ({notedList.length})</summary>
          <div className="flex justify-end">
            {changesList.length === 0 && notedList.length >= 2 && (
              <button type="button" onClick={toggleAllSelectable} className="press text-xs font-semibold text-accent underline-offset-2 hover:underline">
                {allFixesSelected ? "Clear" : "Select all"}
              </button>
            )}
          </div>
          <ul className="divide-y divide-sep">{notedList.map(row)}</ul>
        </details>}
        {questions.length > 0 && <>
          <h4 className="t-eyebrow mt-3">Not sure, so asking you</h4>
          <ul className="divide-y divide-sep">
            {questions.map((f) => f.type !== "ask_question" ? null : (
              <li key={f.id} className="py-3">
                <p className="break-words text-[0.9rem] font-semibold leading-snug">{f.question}</p>
                <p className="mt-1 flex flex-wrap gap-1.5"><Pill tone="blue">from {f.source}</Pill><Pill tone="orange">Low confidence</Pill></p>
                {answers[f.id] ? (
                  <p className="mt-2 text-[0.82rem] font-medium text-label-2" role="status">{answers[f.id] === "asked" ? "Draft ready below. Approve to mark this as reviewed." : "Ignored. Approve to mark this as reviewed."}</p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {f.to && <button type="button" onClick={() => { setAnswers((a) => ({ ...a, [f.id]: "asked" })); setDraftFor(f.id); }} className="press btn btn-sm btn-tint"><Mail size={14} /> Ask {f.to.name.replace(/\s*\(demo\)/i, "")}</button>}
                    <button type="button" onClick={() => setAnswers((a) => ({ ...a, [f.id]: "ignored" }))} className="press btn btn-sm btn-plain">Ignore</button>
                  </div>
                )}
                {draftFor === f.id && f.to && <LecturerDraft name={f.to.name} email={f.to.email} question={`Your message said "${f.quote ?? "something about the schedule"}"`} onToast={showToast} />}
              </li>
            ))}
          </ul>
        </>}

        <RippleFollowThrough impacts={proposal.ripple}/>
        {error && <p className="mt-3 rounded-lg bg-red-soft px-3 py-2 text-[0.8rem] text-red" role="alert">{error}</p>}
        {rippleReview && selectedNotices > 0 && <p className="t-caption mt-2">Also marks {selectedNotices} selected {selectedNotices === 1 ? "notice" : "notices"} as reviewed.</p>}
        <p className="t-caption mt-2">Saved in this browser only. You can undo changes.</p>
      </div>
      <div className="border-t border-sep bg-surface px-3.5 py-3" aria-label="Updates review actions">
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={approve} disabled={(chosen.length === 0 && answered.length === 0) || blocked.length > 0} className="press btn btn-primary min-h-11 flex-1 justify-center disabled:cursor-not-allowed disabled:opacity-40">
            <Check size={16} /> {rippleReview ? selectedChanges > 0 ? `Approve ${selectedChanges} ${selectedChanges === 1 ? "change" : "changes"}` : "Mark as reviewed" : `Approve selected (${chosen.length + answered.length})`}
          </button>
          <button type="button" onClick={() => {
            learn(true);
            setStatus({ kind: "rejected" });
            onCardStateChange?.({ status: "rejected", summary: "Rejected. Nothing was saved.", at: new Date().toISOString() });
          }} className="press btn btn-plain min-h-11 flex-1 justify-center">Reject all</button>
        </div>
        {blocked.length > 0 && <p className="mt-2 text-[0.78rem] text-red" role="status">Pick one of the free times Compass found, edit the time, or untick the highlighted rows before approving.</p>}
      </div>
    </section>
  );
}

/** Concrete ways out of a clash, worked out by code against the same checks as Approve. One tap fills the row; nothing is saved until Approve. */
function Resolution({ options, intro = "Compass found free times:" }: { options: { key: string; label: string; apply: () => void }[]; intro?: string }) {
  if (options.length === 0) return <p className="mt-1.5 text-[0.78rem] text-label-2">No free time of the same length was found nearby. Edit the time or untick this row.</p>;
  return (
    <div className="mt-2 rounded-xl bg-accent-soft px-2.5 py-2" data-testid="clash-resolution">
      <p className="flex items-center gap-1.5 text-[0.78rem] font-semibold text-accent"><Sparkles size={13} aria-hidden /> {intro}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((o) => <button key={o.key} type="button" onClick={o.apply} className="press btn btn-sm btn-tint">{o.label}</button>)}
      </div>
    </div>
  );
}

function LecturerDraft({ name, email, question, onToast }: { name: string; email: string; question: string; onToast: (t: string) => void }) {
  const draft = composeLecturerEmail(name, email, question);
  const [copied, setCopied] = useState(false);
  const { wasSent } = useSentMail();
  return (
    <div className="mt-3 overflow-hidden rounded-xl bg-surface-2">
      <div className="space-y-0.5 border-b border-sep px-3 py-2"><p className="t-caption"><span className="font-semibold text-label">To:</span> {draft.to.name} &lt;{draft.to.email}&gt;</p><p className="t-caption"><span className="font-semibold text-label">Subject:</span> {draft.subject}</p></div>
      <pre className="max-h-[180px] overflow-y-auto whitespace-pre-wrap px-3 py-2 font-sans text-[0.84rem] leading-[1.5]">{draft.body}</pre>
      <div className="flex flex-wrap items-center gap-2 border-t border-sep px-3 py-2">
        <span className="mr-auto text-[0.76rem] font-semibold text-orange">{wasSent(draft) ? "Sent in the demo, not delivered anywhere" : "Not sent yet"}</span>
        <SendEmailButton mail={draft} />
        <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(`Subject: ${draft.subject}\n\n${draft.body}`); setCopied(true); setTimeout(() => setCopied(false), 1600); onToast("Draft copied"); } catch { onToast("Could not copy. Select the text instead."); } }} className="press btn btn-sm btn-plain">{copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied" : "Copy"}</button>
        {mailtoHref(draft) && <a href={mailtoHref(draft)} className="press btn btn-sm btn-plain"><ExternalLink size={14} /> Open in mail app</a>}
      </div>
    </div>
  );
}

