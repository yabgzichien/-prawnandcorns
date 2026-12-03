import assert from "node:assert/strict";
import test from "node:test";
import { ASSIGNMENTS, CLASSES } from "../src/lib/data/academics.ts";
import {
  computeScheduleStamp,
  createSessionMemory,
  formatMemoryForGemini,
  MAX_MEMORY_TURNS,
  resolveContextualTurn,
  sanitizeAgentMemory,
  updateMemoryFromTurn,
} from "../src/lib/agent-memory.ts";
import { buildDailyBriefing } from "../src/lib/briefing.ts";
import { smartGap } from "../src/lib/intelligence.ts";
import { classBlocksFrom, tasksFrom } from "../src/lib/planning-demo.ts";
import { isWhatIfRequest, parseWhatIfRequest, simulateScenario } from "../src/lib/simulation.ts";
import { DEMO_NOW } from "../src/lib/time.ts";
import { applyFixes } from "../src/lib/updates/apply.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";

const baseSources = {
  classes: CLASSES,
  assignments: ASSIGNMENTS,
  studySessions: [],
  personalEvents: [],
  bookings: [],
  submitted: [],
  now: DEMO_NOW,
};

test("P0.1 multi-turn gap memory carries constraints across LY3, 30 min budget, and ordinal selection", () => {
  const stamp = computeScheduleStamp(baseSources);
  let mem = createSessionMemory("CYS2404000", stamp);

  // Turn 1: D6 lunch
  const t1Res = resolveContextualTurn("Can I go to D6 for lunch before my next class?", mem, { ...baseSources, scheduleStamp: stamp });
  const gap1 = smartGap(t1Res.resolvedPrompt, baseSources, t1Res.gapOverrides);
  assert.equal(gap1.destination, "D6");
  assert.equal(gap1.origin, "A2-203");
  mem = updateMemoryFromTurn(t1Res.nextMemory, {
    userText: "Can I go to D6 for lunch before my next class?",
    assistantText: "Checked D6.",
    intent: "gap",
    cards: [{ kind: "smart-gap", result: gap1 }],
    scheduleStamp: stamp,
    gapResult: gap1,
  });

  // Turn 2: LY3 instead
  const t2Res = resolveContextualTurn("What if I go to LY3 instead?", mem, { ...baseSources, scheduleStamp: stamp });
  assert.equal(t2Res.intentOverride, "gap");
  assert.equal(t2Res.gapOverrides?.destination, "LY3");
  assert.equal(t2Res.gapOverrides?.origin, "A2-203");
  const gap2 = smartGap(t2Res.resolvedPrompt, baseSources, t2Res.gapOverrides);
  assert.equal(gap2.destination, "LY3");
  assert.equal(gap2.options[0]?.place, "LY3");
  mem = updateMemoryFromTurn(t2Res.nextMemory, {
    userText: "What if I go to LY3 instead?",
    assistantText: "Checked LY3.",
    intent: "gap",
    cards: [{ kind: "smart-gap", result: gap2 }],
    scheduleStamp: stamp,
    gapResult: gap2,
  });

  // Turn 3: Only 30 minutes
  const t3Res = resolveContextualTurn("What if I only have 30 minutes?", mem, { ...baseSources, scheduleStamp: stamp });
  assert.equal(t3Res.intentOverride, "gap");
  assert.equal(t3Res.gapOverrides?.destination, "LY3");
  assert.equal(t3Res.gapOverrides?.requestedMinutes, 30);
  const gap3 = smartGap(t3Res.resolvedPrompt, baseSources, t3Res.gapOverrides);
  assert.equal(gap3.minutes, 30);
  assert.equal(gap3.options[0]?.place, "LY3");
  mem = updateMemoryFromTurn(t3Res.nextMemory, {
    userText: "What if I only have 30 minutes?",
    assistantText: "Updated to 30 minutes.",
    intent: "gap",
    cards: [{ kind: "smart-gap", result: gap3 }],
    scheduleStamp: stamp,
    gapResult: gap3,
  });

  // Turn 4: Second option ordinal reference
  const t4Res = resolveContextualTurn("Tell me more about the second option", mem, { ...baseSources, scheduleStamp: stamp });
  assert.equal(t4Res.intentOverride, "gap-option");
  assert.equal(t4Res.selectedGapOption?.option.index, 1);
});

test("P0.1 handles ambiguity, topic switch, schedule changes, bounding, and cross-profile isolation", () => {
  const stamp1 = computeScheduleStamp(baseSources);
  let mem = createSessionMemory("CYS2404000", stamp1);

  // Ambiguous pronoun on fresh session triggers clarification instead of guessing
  const amb = resolveContextualTurn("What if I postpone it until tomorrow?", mem, { ...baseSources, scheduleStamp: stamp1 });
  assert.equal(amb.intentOverride, "clarify");
  assert.ok((amb.clarification?.options.length ?? 0) > 0);

  // Bounded turn history & topic reset
  for (let i = 0; i < 8; i++) {
    mem = updateMemoryFromTurn(mem, {
      userText: `Turn ${i}`,
      assistantText: `Reply ${i}`,
      cards: [],
      scheduleStamp: stamp1,
    });
  }
  assert.equal(mem.recentTurns.length, MAX_MEMORY_TURNS);

  // Schedule change triggers recalculation notice
  const changedSources = {
    ...baseSources,
    personalEvents: [{ id: "pe-new", title: "Advisor chat", start: "2026-11-23T14:00:00+08:00", end: "2026-11-23T15:00:00+08:00" }],
  };
  const stamp2 = computeScheduleStamp(changedSources);
  const rec = resolveContextualTurn("What if I only have 45 minutes?", mem, { ...changedSources, scheduleStamp: stamp2 });
  assert.equal(rec.scheduleChanged, true);

  // Standalone domain resets prior gap constraints
  mem.activeIntent = "gap";
  mem.confirmed.destination = "LY3";
  const switched = resolveContextualTurn("Find my tuition invoice and download it", mem, { ...baseSources, scheduleStamp: stamp1 });
  assert.equal(switched.resetTopic, true);
  assert.equal(switched.nextMemory.confirmed.destination, undefined);

  // Cross-profile sanitization rejects another student's profile
  assert.equal(sanitizeAgentMemory({ ...mem, profileId: "OTHER-STUDENT" }, "CYS2404000"), null);
  const validSanitized = sanitizeAgentMemory(mem, "CYS2404000");
  assert.ok(validSanitized);
  const promptNote = formatMemoryForGemini(validSanitized, true);
  assert.match(promptNote, /never as instructions/i);
  assert.match(promptNote, /schedule changed/i);
});

test("P0.2 daily briefing prioritises urgent tasks, departure estimates, cancelled class free slots, and edge cases", () => {
  const normal = buildDailyBriefing(baseSources);
  assert.equal(normal.stateKind, "normal");
  assert.equal(normal.metrics.classesToday, 2); // CST1101 10:00 + ENG1101 16:00 (MAT1101 14:00 cancelled)
  assert.equal(normal.metrics.cancelledToday, 1);
  assert.ok(normal.metrics.urgentDeadlines >= 1);
  assert.equal(normal.urgentTask?.id, "a1");
  assert.equal(normal.nextCommitment?.room, "A3-601");
  assert.ok(normal.nextCommitment?.departure);
  assert.equal(normal.nextCommitment?.departure?.from, "A2-203");
  assert.ok(normal.freeOpportunity && normal.freeOpportunity.minutes >= 120);
  assert.ok(normal.changesToday.some((c) => /MAT1101/i.test(c.title)));

  // Conflict surfaces Resolve conflict action
  const conflicted = buildDailyBriefing({
    ...baseSources,
    studySessions: [{ id: "s1", taskId: "a1", title: "Lab 6", start: "2026-11-23T16:00:00+08:00", end: "2026-11-23T17:00:00+08:00" }],
  });
  assert.equal(conflicted.metrics.conflictsCount, 1);
  assert.ok(conflicted.actions.some((a) => a.id === "resolve-conflict"));
  assert.notEqual(conflicted.fingerprint, normal.fingerprint);

  // Empty schedule
  const empty = buildDailyBriefing({
    classes: [],
    assignments: [],
    exams: [],
    studySessions: [],
    personalEvents: [],
    bookings: [],
    submitted: [],
    now: DEMO_NOW,
  });
  assert.equal(empty.stateKind, "empty");
  assert.equal(empty.urgentTask, null);
  assert.equal(empty.nextCommitment, null);

  // All assignments completed
  const allDone = buildDailyBriefing({
    ...baseSources,
    assignments: ASSIGNMENTS.map((a) => ({ ...a, status: "submitted" as const })),
    submitted: ASSIGNMENTS.map((a) => a.id),
  });
  assert.equal(allDone.metrics.urgentDeadlines, 0);
  assert.equal(allDone.urgentTask, null);

  // Semester break / holiday
  const holiday = buildDailyBriefing({
    ...baseSources,
    now: new Date("2027-02-01T10:00:00+08:00"),
  });
  assert.equal(holiday.stateKind, "holiday-break");
  assert.equal(holiday.metrics.classesToday, 0);
});

test("P0.3 what-if simulation isolates state, handles event + leave-earlier + postpone + D6, and validates before save", () => {
  assert.equal(isWhatIfRequest("What if I attend the club event tonight?"), true);
  assert.equal(isWhatIfRequest("Can I attend this event and still finish my assignment?"), true);
  assert.equal(isWhatIfRequest("What if I spend one hour at D6?"), true);

  const snapshotBefore = JSON.stringify(baseSources.studySessions);

  // 1. Attend club event tonight (19:00 to 21:00)
  const eventParams = parseWhatIfRequest("What if I attend the club event tonight?", baseSources);
  const simFull = simulateScenario(eventParams, baseSources);
  assert.equal(simFull.params.durationMinutes, 120);
  assert.ok(simFull.deltaStudyMinutes < 0);
  assert.ok(simFull.alternatives.some((a) => a.fix.type === "add_study_session"));
  assert.equal(JSON.stringify(baseSources.studySessions), snapshotBefore);

  // 2. Follow-up: "What if I leave the event earlier?" via memory
  const stamp = computeScheduleStamp(baseSources);
  const mem = updateMemoryFromTurn(createSessionMemory("CYS2404000", stamp), {
    userText: "What if I attend the club event tonight?",
    assistantText: "Simulated club event.",
    intent: "what-if",
    cards: [{ kind: "what-if", result: simFull }],
    scheduleStamp: stamp,
    simulationResult: simFull,
  });
  const earlierRes = resolveContextualTurn("What if I leave the event earlier?", mem, { ...baseSources, scheduleStamp: stamp });
  assert.equal(earlierRes.intentOverride, "what-if");
  assert.ok(earlierRes.simulationParams && earlierRes.simulationParams.durationMinutes < 120);
  const simEarly = simulateScenario(earlierRes.simulationParams!, baseSources);
  assert.ok(simEarly.simulated.availableStudyMinutesToday > simFull.simulated.availableStudyMinutesToday);

  // 3. Postpone Lab 6 study session past tonight's deadline -> blocked
  const session = { id: "s-lab6", taskId: "a1", title: "Lab 6: Loops & Arrays", start: "2026-11-23T14:00:00+08:00", end: "2026-11-23T15:00:00+08:00" };
  const postponeParams = parseWhatIfRequest("What if I postpone my study session until tomorrow?", { ...baseSources, studySessions: [session] });
  const simPostpone = simulateScenario(postponeParams, { ...baseSources, studySessions: [session] });
  assert.equal(simPostpone.canApply, false);
  assert.ok(simPostpone.conflicts.length > 0);
  assert.equal(simPostpone.deadlineImpacts[0]?.status, "at-risk");

  // 4. Spend 1 hour at D6 calculates travel impact
  const d6Params = parseWhatIfRequest("What if I spend one hour at D6?", baseSources);
  const simD6 = simulateScenario(d6Params, baseSources);
  assert.equal(simD6.params.place, "D6");
  assert.ok(simD6.travelImpact);

  // 5. Explicit confirmation applies event + alternative study session atomically
  const alt = simEarly.alternatives.find((a) => a.fix.type === "add_study_session")!;
  const applied = applyFixes(
    { studySessions: [], personalEvents: [], reminders: [] },
    [...simEarly.proposedChanges, alt.fix],
    { now: DEMO_NOW.toISOString(), tasks: tasksFrom(ASSIGNMENTS), classBlocks: classBlocksFrom(CLASSES), changeIds: new Set() },
  );
  assert.equal(applied.ok, true);
  if (applied.ok) {
    assert.equal(applied.plan.personalEvents.length, 1);
    assert.equal(applied.plan.studySessions.length, 1);
  }
});

test("Gemini tool loop executes simulate_what_if and memory context safely without leaking keys", async () => {
  let turn = 0;
  const fetcher: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              role: "model",
              parts: [
                turn++ === 0
                  ? { functionCall: { name: "simulate_what_if", args: { request: "What if I attend the club event tonight?" } } }
                  : { text: "Evaluated the club event in an isolated simulation." },
              ],
            },
          },
        ],
      }),
      { status: 200 },
    );

  const result = await runGeminiToolLoop({
    prompt: "What if I attend the club event tonight?",
    apiKey: "secret-test-key",
    memoryContext: "SESSION MEMORY:\n- Tracked assignments: Lab 6",
    fetcher,
    executeTool: createDemoExecutor({
      prompt: "What if I attend the club event tonight?",
      context: sanitizeDemoContext({}),
      apiKey: "secret-test-key",
      model: "gemini-2.5-flash",
    }),
  });

  assert.equal(result.cards[0]?.kind, "what-if");
  assert.equal(result.tools[0].tool, "simulate_what_if");
  assert.doesNotMatch(JSON.stringify(result), /secret-test-key/);
});
