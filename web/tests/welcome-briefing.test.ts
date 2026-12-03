import assert from "node:assert/strict";
import test from "node:test";
import { buildWelcomeBriefing } from "../src/lib/sync/welcome-briefing.ts";
import { baseCampusData } from "../src/lib/sync/view.ts";

test("welcome briefing names the student and prioritises overdue work before upcoming classes", () => {
  const result = buildWelcomeBriefing({ first: "Sam", assistantName: "Compass", data: { ...baseCampusData(), live: ["ac", "moodle"] }, failed: [] });
  assert.match(result.text, /^Hey, Sam\. I'm Compass/);
  assert.ok(result.text.indexOf("Needs attention:") >= 0);
  assert.ok(result.text.indexOf("Needs attention:") < result.text.indexOf("Next class:"));
  assert.match(result.text, /connected demo campus data/);
  assert.ok(result.suggestions.includes("Help me plan my week"));
});

test("welcome briefing never claims unconnected or failed campus data was read", () => {
  const data = baseCampusData();
  const unconnected = buildWelcomeBriefing({ first: "Sam", assistantName: "Compass", data, failed: [] });
  assert.match(unconnected.text, /don't have a successful read/);
  assert.doesNotMatch(unconnected.text, /Next class:|Upcoming deadlines:|Needs attention:/);
  const partial = buildWelcomeBriefing({ first: "Sam", assistantName: "Compass", data: { ...data, live: ["moodle", "ac"] }, failed: ["moodle"] });
  assert.match(partial.text, /Next class:/);
  assert.doesNotMatch(partial.text, /Upcoming deadlines:|Needs attention:/);
  assert.match(partial.text, /briefing is partial/);
});
