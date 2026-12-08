import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluate } from "../scripts/kb-eval.ts";
import { isCampusInfoQuestion, offlineAnswer } from "../src/lib/knowledge/offline.ts";
import { loadIndex, searchKnowledge } from "../src/lib/knowledge/search.ts";
import type { KnowledgeIndex } from "../src/lib/knowledge/types.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { createSessionMemory, updateMemoryFromTurn } from "../src/lib/agent-memory.ts";
import { vectorSearchFromEnv } from "../src/lib/knowledge/vector.ts";

const index = loadIndex(JSON.parse(readFileSync(new URL("../knowledge/index.json", import.meta.url), "utf8")) as KnowledgeIndex);

test("keyword retrieval on the real snapshot meets the eval bar", async () => {
  const r = await evaluate();
  // 40 of 43 keeps the earlier 28 of 30 (about 93%) after the handbook questions were added.
  assert.ok(r.hits >= 40, `expected page in the top 4 for only ${r.hits} of ${r.total}:\n${r.misses.join("\n")}`);
  // Keyword search may call an off-topic question uncertain, never found.
  assert.deepEqual(r.leaks.filter((l) => l.includes("-> found")), []);
  // The handbooks answer the wifi and pool questions, so they moved to inScope; 4 of the remaining 6 keeps 5 of 8.
  assert.ok(r.outTotal - r.leaks.length >= 4, r.leaks.join("\n"));
});

test("university questions go to public-page search; the student's own records keep their routes", () => {
  for (const q of [
    "how much is tuition for software engineering",
    "how do I apply for a hostel room",
    "what are the entry requirements for foundation in science",
    "which school offers a journalism degree",
    "what does the student handbook say about attendance",
  ]) assert.equal(isCampusInfoQuestion(q), true, q);
  for (const q of [
    "how much do I owe in fees",
    "what are my fees this semester",
    "book a study room for 2 tomorrow at 3pm",
    "the air-con in my room is leaking",
    "where is my next class",
    "what is due this week",
  ]) assert.equal(isCampusInfoQuestion(q), false, q);
});

test("the offline answer quotes the page and cites it; nothing found gives no answer", async () => {
  const found = await searchKnowledge("how do I apply for on campus accommodation", index);
  const text = offlineAnswer("how do I apply for on campus accommodation", found);
  assert.ok(text?.includes("[1]") && text.includes("> "), text ?? "no answer");
  assert.ok(!text?.includes("OUTSIDE SENDER TEXT"));
  assert.equal(offlineAnswer("how do I cook rice", await searchKnowledge("how do I cook rice", index)), null);
});

test("search_campus_info returns wrapped passages and a code-built sources card", async () => {
  const exec = createDemoExecutor({ prompt: "x", context: sanitizeDemoContext({}), apiKey: "", model: "gemini-2.5-flash", searchKnowledge: (q) => searchKnowledge(q, index) });
  const out = await exec("search_campus_info", { query: "what are the tuition fees" });
  assert.equal(out.card?.kind, "sources");
  const v = out.value as { coverage: string; results: { n: number; text: string }[] };
  assert.notEqual(v.coverage, "none");
  assert.ok(v.results.every((r) => r.text.startsWith("<<<OUTSIDE SENDER TEXT")));

  const off = createDemoExecutor({ prompt: "x", context: sanitizeDemoContext({}), apiKey: "", model: "gemini-2.5-flash" });
  const none = await off("search_campus_info", { query: "tuition" });
  assert.match(String((none.value as { error: string }).error), /not available/);
});

test("memory keeps only page titles from a sources answer, never the quoted text", async () => {
  const search = await searchKnowledge("how much are the tuition fees", index);
  const next = updateMemoryFromTurn(createSessionMemory(), {
    userText: "how much are the tuition fees",
    assistantText: "Here is what Tuition Fees says [1]: > a long quoted passage from the page",
    cards: [{ kind: "sources", search, query: "how much are the tuition fees" }],
    scheduleStamp: "",
  });
  const said = next.recentTurns.at(-1)?.text ?? "";
  assert.match(said, /^Answered from public XMUM pages: /);
  assert.ok(!said.includes("quoted passage"));
});

test("vector search stays off unless switched on with both keys", () => {
  assert.equal(vectorSearchFromEnv({ OPENROUTER_API_KEY: "k", NEXT_PUBLIC_SUPABASE_URL: "u", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "p" }), null);
  assert.equal(vectorSearchFromEnv({ KB_EMBEDDINGS_ENABLED: "true", NEXT_PUBLIC_SUPABASE_URL: "u", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "p" }), null);
  assert.equal(typeof vectorSearchFromEnv({ KB_EMBEDDINGS_ENABLED: "true", OPENROUTER_API_KEY: "k", NEXT_PUBLIC_SUPABASE_URL: "u", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "p" }), "function");
});
