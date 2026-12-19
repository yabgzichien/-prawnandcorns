import assert from "node:assert/strict";
import test from "node:test";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { createSessionMemory } from "../src/lib/agent-memory.ts";

const original = "On Monday 23 Nov at 14:00, which class should I attend, and are any classes at that time cancelled?";
function fixture(prompt: string, events = ["recovery-monday-makeup"], previous = "", submitted: string[] = []) {
  const context = sanitizeDemoContext({ campus: { asOf: { ac: events, moodle: [] } }, submitted });
  if (previous) context.memory = { ...createSessionMemory(), recentTurns: [
    { role: "user", text: previous }, { role: "assistant", text: "MAT1101 in A1-210" },
  ] };
  return createDemoExecutor({ prompt, context, apiKey: "", model: "test" });
}

test("original and challenged attendance answers use the same current snapshot as the card", async () => {
  for (const prompt of [original, "But your card says ENG1101. Are you sure?", "Which is correct?"]) {
    const emitted: string[] = [];
    const result = await runGeminiToolLoop({ prompt, apiKey: "offline", stream: true,
      executeTool: fixture(prompt, undefined, prompt === original ? "" : original),
      fetcher: async () => { throw Error("Unexpected model call"); },
      onEvent: event => { if (event.type === "text") emitted.push(event.text); },
    });
    assert.deepEqual(emitted, [result.text]);
    assert.match(result.text, /Attend ENG1101 Academic English make-up Lecture, 14:00 to 15:00 in A1-210/);
    assert.match(result.text, /Cancelled: MAT1101 .*14:00 to 16:00 in A4-105/);
    assert.match(result.text, /Thursday 26 Nov: MAT1101 .*10:00 to 12:00 in A2-104/);
    const card = result.cards[0];
    assert.ok(card.kind === "schedule");
    assert.equal(card.items.find(i => i.room === "A1-210")?.courseId, "eng1101");
  }
  assert.doesNotMatch(fixture("Are you sure?", [], original).academicAnswer()!.text, /A1-210/);
  assert.doesNotMatch(fixture(original.replace("14:00", "15:00")).academicAnswer()!.text, /Attend ENG/);
});

test("local checks do not change demo submission records or imply official access", async () => {
  for (const local of [[], ["a0", "a1"]]) {
    const run = fixture("Did I submit Vocabulary Quiz 4 and Lab 6 on Moodle?", [], "", local);
    const { tasks } = (await run("get_demo_assignments", {})).value as { tasks: Array<{ id: string; status: string; markedDoneLocally: boolean; submittedInDemo: boolean; officialSubmission: string }> };
    for (const id of ["a0", "a1", "a6"]) {
      const row = tasks.find(t => t.id === id)!;
      assert.equal(row.status, id === "a0" ? "overdue" : id === "a1" ? "todo" : "submitted");
      assert.equal(row.submittedInDemo, id === "a6");
      assert.equal(row.markedDoneLocally, local.includes(id));
      assert.equal(row.officialSubmission, "unknown");
    }
    const text = run.academicAnswer()!.text;
    assert.match(text, /cannot upload.*Submit manually/);
    assert.equal(text.match(/done here only/g)?.length ?? 0, local.length);
  }
});
