import assert from "node:assert/strict";
import test from "node:test";
import { fixContext, type CampusToolContext } from "../src/lib/agent-tools/campus.ts";
import { alternativeSlots, studyClashes } from "../src/lib/updates/resolve.ts";
import { checkFix } from "../src/lib/updates/validate.ts";
import { EMPTY_PLAN, type Fix, type PlanState } from "../src/lib/updates/types.ts";
import { freeTimesFor, studyMoveFor, type EntryDraft } from "../src/lib/plans/entries.ts";
import type { TimelineItem } from "../src/lib/calendar/timeline.ts";
import { baseCampusData } from "../src/lib/sync/view.ts";
import { classBlocksFrom } from "../src/lib/planning-demo.ts";
import { DEMO_NOW } from "../src/lib/time.ts";

const base = baseCampusData();
const ctxFor = (plan: PlanState) => ({ ...fixContext({ data: base, items: [], changes: [], failed: [], plan, submitted: [], now: DEMO_NOW } as CampusToolContext), changeIds: new Set<string>() });
const why = { reason: "Because.", source: "AC" };

test("a study session that lands on a class gets real free times, each passing the same checks as Approve", () => {
  const plan = EMPTY_PLAN;
  const onClass: Fix = { id: "f1", type: "add_study_session", sessionId: "s1", taskId: "a5", title: "Lab 4", start: "2026-12-15T14:30:00+08:00", end: "2026-12-15T15:30:00+08:00", ...why };
  const ctx = ctxFor(plan);
  assert.ok(!checkFix(onClass, plan, ctx).ok, "the original time overlaps a class");
  const options = alternativeSlots(onClass, plan, ctx);
  assert.equal(options.length, 2);
  for (const o of options) {
    assert.ok(checkFix({ ...onClass, ...o } as Fix, plan, ctx).ok, `${o.start} passes`);
    assert.equal(Date.parse(o.end) - Date.parse(o.start), 3_600_000, "same length");
  }
});

test("course codes in clash messages are shown in capitals", () => {
  assert.ok(classBlocksFrom(base.classes).every((b) => /^[A-Z]{3}\d{4} /.test(b.label)));
});

test("a calendar event over a saved study session can keep its time while the session moves", () => {
  const study = { id: "s1", taskId: "a5", title: "Lab 4", start: "2026-12-15T19:00:00+08:00", end: "2026-12-15T20:00:00+08:00" };
  const event: Fix = { id: "e", type: "add_calendar_event", title: "Club meeting", start: "2026-12-15T19:00:00+08:00", end: "2026-12-15T21:00:00+08:00", ...why };
  assert.deepEqual(studyClashes(event, [study]).map((s) => s.id), ["s1"]);
  const plan: PlanState = { ...EMPTY_PLAN, studySessions: [study], personalEvents: [{ id: "p", title: "Club meeting", start: event.start, end: event.end }] };
  const move: Fix = { id: "m", type: "move_study_session", sessionId: "s1", start: study.start, end: study.end, ...why };
  const [slot] = alternativeSlots(move, plan, ctxFor(plan), 1);
  assert.ok(slot);
  assert.ok(Date.parse(slot.end) <= Date.parse(event.start) || Date.parse(slot.start) >= Date.parse(event.end), "never on the event");
});

const item = (id: string, start: string, end: string): TimelineItem => ({ id, kind: id.startsWith("saved:") ? "saved" : "class", label: "x", title: id, detail: "", start: `2026-12-15T${start}:00+08:00`, end: `2026-12-15T${end}:00+08:00`, allDay: false, date: "2026-12-15", href: "/", tone: "blue" } as TimelineItem);
const draft = (start: string, end: string): EntryDraft => ({ kind: "event", title: "Club meeting", date: "2026-12-15", start, end, place: "" });

test("a manually added event that overlaps gets the nearest free times that day", () => {
  const items = [item("class:a", "14:00", "16:00"), item("class:b", "16:00", "17:00")];
  assert.deepEqual(freeTimesFor(items, draft("10:00", "11:00")), [], "no overlap, nothing to suggest");
  const times = freeTimesFor(items, draft("15:00", "16:00"));
  assert.equal(times.length, 2);
  assert.deepEqual(times[0], { start: "17:00", end: "18:00" }, "the nearest later time first");
  for (const t of times) assert.ok(t.end <= "14:00" || t.start >= "17:00");
});

test("an event over a saved study session offers to move the session to a free time that day", () => {
  const items = [item("class:a", "14:00", "16:00"), item("saved:study:s1", "19:00", "20:00")];
  const plan = { ...EMPTY_PLAN, studySessions: [{ id: "s1", taskId: "a5", title: "Lab", start: items[1].start, end: items[1].end! }] };
  const move = studyMoveFor(items, draft("19:00", "21:00"), plan, ctxFor(plan));
  assert.ok(move);
  assert.equal(move.sessionId, "s1");
  assert.deepEqual(move.from, { start: "19:00", end: "20:00" });
  assert.ok(move.to.start >= "09:00" && move.to.end <= "21:00");
  assert.ok(move.to.end <= "14:00" || (move.to.start >= "16:00" && move.to.end <= "19:00"), "avoids the class and the new event");
});

test("microphone errors read in plain words", async () => {
  const { micMessage } = await import("../src/lib/mic-message.ts");
  assert.match(micMessage(new DOMException("Requested device not found", "NotFoundError")), /No microphone found/);
  assert.match(micMessage(new DOMException("x", "NotAllowedError")), /permission denied/);
  assert.equal(micMessage(new Error("Socket closed")), "Socket closed");
});

test("calendar moves skip late slots and return no move when the earlier slot has passed", () => {
  const study = item("saved:study:s1", "10:00", "11:00");
  const plan = { ...EMPTY_PLAN, studySessions: [{ id: "s1", taskId: "a5", title: "Lab", start: study.start, end: study.end! }] };
  const ctx = { now: "2026-12-15T08:00:00+08:00", classBlocks: [], changeIds: new Set<string>(),
    tasks: [{ id: "a5", title: "Lab", due: study.end!, weight: 1, status: "todo" as const }] };
  const event = draft("10:00", "11:00");
  assert.deepEqual(studyMoveFor([study], event, plan, ctx)?.to, { start: "09:00", end: "10:00" });
  assert.equal(studyMoveFor([study], event, plan, { ...ctx, now: study.start }), null);
});
