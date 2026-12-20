import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PREFERENCES } from "../src/lib/goals/types.ts";
import { liveAssignment, nextStudyOffer } from "../src/lib/live-assignment.ts";
import type { AgentContext } from "../src/lib/agent.ts";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";

const now = new Date("2026-12-19T19:31:00+08:00");
const original = "I just got a new assignment on Moodle. Can you help me find some time to work on it before the deadline?";
const short = "I just got a new assignment on Moodle";
const slides = { ...ASSIGNMENTS.find(a => a.id === "a5")!, publishedAt: "2026-12-19T12:00:00+08:00" };
const essay = { ...ASSIGNMENTS.find(a => a.id === "a4")!, due: "2026-12-20T19:00:00+08:00", publishedAt: "2026-12-18T13:00:00+08:00" };
const ctx: AgentContext = { widgets: [], submitted: [], studySessions: [], assignments: [essay, slides], timetable: { classes: CLASSES, notices: [] } };
const run = (text: string, input = ctx) => liveAssignment(text, input, undefined, now)!;
const length = (r: ReturnType<typeof run>) => r.proposal?.sessions.reduce((n,s) => n + (Date.parse(s.end) - Date.parse(s.start))/60000, 0);

test("announcement alone and the original request use latest publication, not nearest deadline", () => {
  for (const text of [short, original, "Moodle just posted a new assignment", "Help me schedule my latest assignment"]) {
    const r = run(text);
    assert.equal(r.context?.id, slides.id);
    assert.equal(length(r), 180);
    assert.match(r.answer, /23:59.*estimate.*rehearsing/);
    assert.ok(r.proposal!.sessions.length > 1);
    assert.ok(r.proposal!.sessions.every(s => Date.parse(s.start) >= +now && Date.parse(s.end) <= Date.parse(slides.due)));
  }
});
test("rehearsal slang uses the Moodle deadline and keeps it on revision", () => {
  const r = run("Yeah sure, can you maybe um arrange some of my time to cook with the slides?");
  assert.equal(length(r), 180);
  assert.match(r.answer, /23:59/);
  const edit = liveAssignment("I think around 2 hours.", ctx, r.context, now)!;
  assert.equal(length(edit), 120);
  assert.match(edit.answer, /23:59/);
  assert.equal(liveAssignment("I will cook the assignment inside your library. Can you book a silent room?", ctx, edit.context, now), undefined);
});
test("uncertainty and revisions keep the assignment and explicit effort", () => {
  const r = run(original);
  const next = liveAssignment("I don't know how to estimate. Shouldn't you estimate it?", ctx, r.context, now)!;
  assert.equal(length(next), 180);
  assert.equal(length(liveAssignment("Make it 45 minutes", ctx, next.context, now)!), 45);
  assert.equal(length(run("Schedule two hours for my new assignment")), 120);
  assert.equal(length(run("Find 90 minutes for my assignment")), 90);
  assert.equal(liveAssignment("Book a study room for two hours", ctx, r.context, now), undefined);
  assert.equal(run("When is my new assignment due?"), undefined);
});
test("unknown order asks for identity, progress is an explicit assumption", () => {
  const input = { ...ctx, assignments: [essay, { ...slides, publishedAt: undefined }] };
  const r = run(short, input);
  assert.match(r.answer, /Which assignment/);
  const selected = liveAssignment(essay.title, input, r.context, now)!;
  assert.match(selected.answer, /assuming you're halfway/);
  assert.equal(length(selected), 120);
});
test("an added deadline wins without publication metadata and a shortfall is disclosed", () => {
  const added = { ...slides, publishedAt: undefined, due: "2026-12-20T00:01:00+08:00" };
  const campus = { data: { live: ["moodle"], assignments: [essay, added], classes: CLASSES }, failed: [], changes: [{ type: "added", system: "moodle", itemKind: "deadline", itemId: "moodle:deadline:" + added.id }] } as unknown as AgentContext["campus"];
  const r = run(short, { ...ctx, campus });
  assert.equal(length(r), 60);
  assert.match(r.answer, /120 minutes remain/);
  assert.equal(run(short, { ...ctx, campus, submitted: [slides.id] }).proposal, undefined);
});
test("saved time is counted and not proposed again", () => {
  const r = run(short);
  const studySessions = r.proposal!.sessions;
  assert.equal(run(short, { ...ctx, studySessions }).proposal, undefined);
  assert.equal(length(run(short, { ...ctx, studySessions: studySessions.slice(0,1) })), 120);
});
test("personal plans and classes exclude occupied slots, a missing timetable blocks approval", () => {
  const personalEvents = [{ id: "busy", title: "Dinner", start: "2026-12-19T20:00:00+08:00", end: "2026-12-19T21:00:00+08:00" }];
  const classes = [{ ...CLASSES[0], day: 6, start: "09:00", end: "11:00", status: "normal" as const }];
  const r = run(short, { ...ctx, personalEvents, timetable: { classes, notices: [] } });
  assert.equal(r.proposal?.sessions[0].start, "2026-12-20T11:00:00+08:00");
  assert.equal(length(r), 180);
  assert.equal(run(short, { ...ctx, timetable: undefined }).proposal, undefined);
  assert.equal(run(short, { ...ctx, assignments: [] }).proposal, undefined);
});
test("stale Moodle data and exhausted windows never produce a save proposal", () => {
  const campus = { data: { live: ["moodle"], assignments: [slides], classes: CLASSES }, failed: [{ system: "moodle", message: "offline" }], changes: [] } as unknown as AgentContext["campus"];
  const unavailable = run(short, { ...ctx, campus });
  assert.equal(unavailable.proposal, undefined);
  assert.match(unavailable.answer, /sync failed/);
  const tooLate = run(short, { ...ctx, assignments: [{ ...slides, due: "2026-12-19T20:00:00+08:00" }] });
  assert.equal(tooLate.proposal, undefined);
  assert.match(tooLate.answer, /180 minutes still needed/);
});

test("the next deadline can offer the free Sunday two-hour block once", () => {
  const at = new Date("2026-12-20T11:00:00+08:00");
  const input = { ...ctx, assignments: [slides] };
  const offer = nextStudyOffer(input, at)!;
  assert.match(offer.answer, /Slides.*21 Dec 23:59.*today.*17:00 to 19:00/);
  const sessions = offer.proposal!.sessions;
  assert.equal(sessions.length, 1);
  assert.equal(sessions[0].start, "2026-12-20T17:00:00+08:00");
  assert.equal(sessions[0].end, "2026-12-20T19:00:00+08:00");
  assert.deepEqual(liveAssignment("Find time for those slides", input, offer.context, at)?.proposal, offer.proposal);
  assert.deepEqual(liveAssignment("Can you schedule my slides today from 5 PM to 7 PM?", input, undefined, at)?.proposal, offer.proposal);
  assert.equal(nextStudyOffer({ ...input, studySessions: sessions }, at), undefined);
  assert.equal(nextStudyOffer({ ...input, submitted: [slides.id] }, at), undefined);
  assert.equal(nextStudyOffer(ctx, at), undefined);
  assert.equal(nextStudyOffer(input, now), undefined);
  assert.equal(nextStudyOffer(input, new Date(sessions[0].start)), undefined);
  assert.equal(nextStudyOffer({ ...input, preferences: { ...DEFAULT_PREFERENCES, protectedBlocks: [
    { id: "sport", label: "Sport", days: [6], start: "18:00", end: "19:00" },
  ] } }, at), undefined);
  assert.equal(nextStudyOffer({ ...input, studySessions: [{ ...sessions[0], taskId: "other" }] }, at), undefined);
  assert.equal(nextStudyOffer({ ...input, assignments: [{ ...slides, due: "2026-12-20T18:00:00+08:00" }] }, at), undefined);
});
