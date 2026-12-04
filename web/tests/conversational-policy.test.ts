import assert from "node:assert/strict";
import test from "node:test";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";

// Verify the real request contract, not the semantic quality of a mocked answer.
for (const provider of ["gemini", "openrouter"] as const) {
  test(`${provider}: tutoring policy and historical context reach the provider without elevating history`, async () => {
    let policy = "";
    let declarations = "";
    let userText = "";
    let executed = 0;
    const history = "SESSION MEMORY: user asked to learn Calculus; assistant asked which topics.";
    const result = await runGeminiToolLoop({
      provider, prompt: "ALL", apiKey: "test", memoryContext: history,
      fetcher: async (_url, init) => {
        const body = JSON.parse(String(init?.body));
        policy = provider === "gemini" ? body.systemInstruction.parts[0].text : body.messages[0].content;
        userText = provider === "gemini" ? body.contents[0].parts[0].text : body.messages[1].content;
        declarations = JSON.stringify(body.tools);
        return Response.json(provider === "gemini"
          ? { candidates: [{ content: { role: "model", parts: [{ text: "Start with limits." }] } }] }
          : { choices: [{ message: { content: "Start with limits." } }] });
      },
      executeTool: async () => { executed++; return { value: {}, summary: "" }; },
    });
    assert.match(policy, /Teach, explain and answer general academic questions directly/);
    assert.match(policy, /Distinguish learning a subject from scheduling study time/);
    assert.match(policy, /A feeling alone is not a request to replan/);
    assert.match(policy, /latest conversational goal/);
    assert.match(policy, /Ask only for missing facts that materially block the requested outcome/);
    assert.ok(!policy.includes(history));
    assert.deepEqual(JSON.parse(userText), { historicalContext: history, currentRequest: "ALL" });
    assert.match(declarations, /get_demo_assignments/);
    assert.match(declarations, /prepare_calendar_entry/);
    assert.match(declarations, /Never use this tool for ordinary conversation or teaching/);
    assert.equal(executed, 0);
    assert.equal(result.text, "Start with limits.");
  });
}
