import test from "node:test";
import assert from "node:assert/strict";
import { smartGap, recoverDay } from "../src/lib/intelligence.ts";
import { CLASSES, ASSIGNMENTS } from "../src/lib/data/academics.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { applyFixes } from "../src/lib/updates/apply.ts";
import { classBlocksFrom, tasksFrom } from "../src/lib/planning-demo.ts";
const base = { classes: CLASSES, assignments: ASSIGNMENTS, studySessions: [], personalEvents: [], bookings: [], submitted: [], now: DEMO_NOW };
const iso = (t: string) => `2026-11-23T${t}:00+08:00`;
test("gap uses current timetable and caps a requested 45 minutes, with outbound and return travel", () => {
  const r = smartGap("I have 45 minutes, can I eat at D6?", base);
  assert.equal(r.minutes, 45);
  assert.equal(r.origin, "A2-203");
  assert.equal(r.next?.room, "A3-601");
  assert.ok(r.options.length > 0);
  for (const o of r.options) {
    assert.equal(o.total, o.outbound + o.activity + o.onward + o.buffer);
    assert.equal(o.fits, o.total <= r.minutes);
  }
});
test("a saved commitment shortens the gap, an ongoing one blocks it", () => {
  const event = { id: "p1", title: "Meeting", start: iso("13:40"), end: iso("14:00"), place: "A3" };
  assert.equal(smartGap("45 minute gap", { ...base, personalEvents: [event] }).minutes, 20);
  assert.equal(smartGap("45 minute gap", { ...base, personalEvents: [{ ...event, start: iso("13:00") }] }).minutes, 0);
});
test("unknown location cannot produce a confident fit", () => {
  const r = smartGap("Can I eat?", { ...base, classes: CLASSES.filter(c => c.day !== 0 || c.start > "13:20") });
  assert.equal(r.origin, null);
  assert.equal(r.options.length, 0);
});
test("recovery proposes only moves for actual conflicts, preserves duration and respects deadline", () => {
  const session = { id: "s1", taskId: "a1", title: "Lab 6", start: iso("16:00"), end: iso("17:00") };
  const free = { ...session, id: "s2", start: iso("14:00"), end: iso("15:00") };
  const result = recoverDay({ ...base, studySessions: [session, free] });
  assert.equal(result.proposal.fixes.length, 1);
  const fix = result.proposal.fixes[0];
  assert.equal(fix.type, "move_study_session");
  if (fix.type !== "move_study_session") return;
  assert.equal(fix.sessionId, "s1");
  assert.equal(Date.parse(fix.end) - Date.parse(fix.start), 3600000);
  assert.ok(Date.parse(fix.end) <= Date.parse(ASSIGNMENTS.find(a => a.id === session.taskId)!.due));
  assert.equal(applyFixes({ studySessions: [session, free], personalEvents: [], reminders: [] }, [fix], { now: DEMO_NOW.toISOString(), tasks: tasksFrom(ASSIGNMENTS), classBlocks: classBlocksFrom(CLASSES), changeIds: new Set() }).ok, true);
  assert.equal(session.start, iso("16:00"));
});
test("recovery does not touch a conflict-free plan or cancel a booking", () => {
  assert.equal(recoverDay(base).proposal.fixes.length, 0);
  const booking = { id: "b1", roomId: "N201", date: "2026-11-23", slot: 3 };
  const result = recoverDay({ ...base, bookings: [booking] });
  assert.equal(result.proposal.fixes.length, 0);
});

test("a new mock make-up class causes a previously safe confirmed plan to be recovered", async () => {
  const { demoStudyProposal } = await import("../src/lib/planning-demo.ts");
  const { buildWorld } = await import("../src/lib/world/world.ts");
  const plan = demoStudyProposal("Help me plan my week", [], []);
  assert.equal(recoverDay({ ...base, studySessions: plan.sessions }).conflicts.length, 0);
  const changed = buildWorld(["recovery-monday-makeup"]);
  const result = recoverDay({ ...base, classes: changed.classes, studySessions: plan.sessions });
  assert.equal(result.conflicts.length, 2);
  assert.equal(result.proposal.fixes.length, 2);
  const applied = applyFixes({ studySessions: plan.sessions, personalEvents: [], reminders: [] }, result.proposal.fixes, { now: DEMO_NOW.toISOString(), tasks: tasksFrom(ASSIGNMENTS), classBlocks: classBlocksFrom(changed.classes), changeIds: new Set() });
  assert.equal(applied.ok, true);
  if (applied.ok) assert.equal(recoverDay({ ...base, classes: changed.classes, studySessions: applied.plan.studySessions }).conflicts.length, 0);
});

test("Gemini tool loop exposes real deterministic gap and recovery cards with measured trace", async () => {
  const { createDemoExecutor, sanitizeDemoContext } = await import("../src/lib/gemini-tools.ts");
  const { runGeminiToolLoop } = await import("../src/lib/gemini-agent.ts");
  for (const [name, prompt, kind] of [["evaluate_smart_gap", "45 minute gap", "smart-gap"], ["propose_day_recovery", "Recover my day", "day-recovery"]] as const) {
    let turn = 0;
    const fetcher: typeof fetch = async () => new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [turn++ === 0 ? { functionCall: { name, args: {} } } : { text: "Here is the result." }] } }] }), { status: 200 });
    const result = await runGeminiToolLoop({ prompt, apiKey: "test", fetcher, executeTool: createDemoExecutor({ prompt, context: sanitizeDemoContext({}), apiKey: "test", model: "gemini-2.5-flash" }) });
    assert.equal(result.cards[0]?.kind, kind);
    assert.equal(result.tools[0].tool, name);
    assert.ok((result.tools[0].elapsedMs ?? -1) >= 0);
    assert.doesNotMatch(JSON.stringify(result), /apiKey/);
  }
});
