import assert from "node:assert/strict";
import test from "node:test";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { demoStudyProposal } from "../src/lib/planning-demo.ts";
import { buildCampusContext } from "../src/lib/agent-tools/server-context.ts";

function fixture(prompt: string, events: string[] = [], studySessions: unknown[] = []) {
  const context = sanitizeDemoContext({ campus: { asOf: { ac: events, moodle: [], mail: [], finance: events } }, studySessions });
  return { context, run: createDemoExecutor({ prompt, context, apiKey: "", model: "test" }) };
}

test("same snapshot gives the same study sessions before and after a make-up, including occupied slots", async () => {
  const prompt = "Help me plan my week";
  const initial = await fixture(prompt).run("propose_study_plan", {});
  assert.ok(initial.card?.kind === "study-plan");
  const first = initial.card.proposal.sessions;
  assert.deepEqual(first.slice(0, 2).map(s => s.start.slice(11, 16)), ["13:30", "14:30"]);
  for (const events of [[], ["recovery-monday-makeup"]]) {
    for (const saved of [[], first.slice(0, 1)]) {
      const { run, context } = fixture(prompt, events, saved);
      const { card } = await run("propose_study_plan", {});
      assert.ok(card?.kind === "study-plan");
      assert.deepEqual(card.proposal, demoStudyProposal(prompt, [], context.studySessions, buildCampusContext(context).data));
      assert.equal((await run("get_demo_timetable", {})).card, undefined);
    }
  }
});

test("timetable reads before and after the move keep the correct room and original room", async () => {
  for (const events of [[], ["move-class-tue"]]) {
    const { run } = fixture("Show my timetable for tomorrow", events);
    const { card, value } = await run("get_demo_timetable", {});
    assert.ok(card?.kind === "schedule");
    assert.equal(card.label, "Tuesday 24 Nov");
    assert.ok(card.items.every(c => c.day === 1));
    const lecture = card.items.find(c => c.courseId === "cst1103");
    assert.equal(lecture?.room, events.length ? "A1-210" : "A4-301");
    if (events.length) {
      assert.equal(lecture?.originalRoom, "A4-301");
      assert.match(JSON.stringify(value), /"originalRoom":"A4-301"/);
    }
  }
});

test("direct academic and finance questions get reviewable cards", async () => {
  for (const [prompt, name, kind] of [
    ["What's my next class?", "get_demo_timetable", "class"],
    ["Where is my Tuesday CST1103 class?", "get_demo_timetable", "class"],
    ["What are my deadlines?", "get_demo_assignments", "deadlines"],
    ["When is my next fee due?", "get_demo_finance", "fees"],
  ]) {
    const { run } = fixture(prompt, ["move-class-tue", "finance-instalment-2"]);
    const { card } = await run(name, {});
    assert.equal(card?.kind, kind, prompt);
    if (card?.kind === "class" && prompt.includes("CST")) assert.equal(card.session.room, "A1-210");
  }
});
