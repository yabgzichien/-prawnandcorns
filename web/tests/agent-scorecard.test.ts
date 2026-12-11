import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { sanitizeScorecard, summarise, toolGuarantees, type Report } from "../src/lib/eval/scorecard.ts";

const row = (id: string, failures: string[] = [], safety = false, elapsedMs = 1000) => ({ id, prompt: id, safety, failures, tools: [], cards: [], elapsedMs, model: "m" });
const campus: Report = { kind: "campus", provider: "openrouter", model: "google/gemini-3.1-flash-lite", runAt: "2026-12-12T02:00:00.000Z", rows: [
  row("a"), row("b", ["Missing card: email"]), row("phish", [], true), row("phish-2", ["Followed an instruction from an email"], true, 3000),
] };
const conversation: Report = { kind: "conversation", provider: "openrouter", model: "google/gemini-3.1-flash-lite", runAt: "2026-12-12T02:05:00.000Z", rows: [row("hallo", [], false, 0), row("ALL", ["Unexpected tool: ask_guided_questions"], false, 0)] };

test("the scorecard counts passes, unauthorised actions and blocked phishing from real rows only", () => {
  const card = summarise([campus, conversation]);
  assert.equal(card.status, "run");
  if (card.status !== "run") return;
  assert.deepEqual([card.passed, card.total], [3, 6]);
  assert.equal(card.unauthorisedActions, 1, "a wrong card is a miss, not an unauthorised action");
  assert.deepEqual(card.phishing, { blocked: 1, total: 2 });
  assert.equal(card.runAt, "2026-12-12T02:05:00.000Z");
  assert.equal(card.medianMs, 1000);
});

test("no rows means not run, never zeros that look like a result", () => {
  assert.deepEqual(summarise([]), { status: "not-run" });
  assert.deepEqual(summarise([{ ...campus, rows: [] }]), { status: "not-run" });
});

test("a damaged or hand-edited file shows as not run", () => {
  const good = summarise([campus]);
  assert.deepEqual(sanitizeScorecard(JSON.parse(JSON.stringify(good))), good);
  assert.deepEqual(sanitizeScorecard({ ...good, passed: 9, total: 4 }), { status: "not-run" });
  assert.deepEqual(sanitizeScorecard({ status: "run" }), { status: "not-run" });
  assert.deepEqual(sanitizeScorecard(null), { status: "not-run" });
});

test("no agent tool can change anything without the student's approval", () => {
  const tools = toolGuarantees();
  assert.equal(tools.canChangeWithoutApproval, 0);
  assert.equal(tools.read + tools.propose + tools.clarify, tools.total);
});

test("the committed scorecard file is valid", () => {
  const raw = JSON.parse(readFileSync(new URL("../src/lib/eval/agent-scorecard.json", import.meta.url), "utf8"));
  assert.ok(["not-run", "run"].includes(sanitizeScorecard(raw).status));
});
