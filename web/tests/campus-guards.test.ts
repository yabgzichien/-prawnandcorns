import test from "node:test";
import assert from "node:assert/strict";
import { requiredServices, serviceStatus, officialRequest } from "../src/lib/campus-access.ts";
import { makeModelGuidedRequest, formatModelContinuation } from "../src/lib/model-guided-questions.ts";
import { nextGuidedQuestion, setGuidedAnswer, startGuidedFlow } from "../src/lib/guided-questions.ts";
import { createDemoExecutor, sanitizeDemoContext } from "../src/lib/gemini-tools.ts";
import { runGeminiToolLoop } from "../src/lib/gemini-agent.ts";
import { checkBooking } from "../src/lib/library/policy.ts";
import { LIBRARY_ROOM_BY_ID } from "../src/lib/library/rooms.ts";

test("official access stays unavailable for every demo and refusal state", () => {
  assert.deepEqual(requiredServices("Show my timetable"), ["ac"]);
  assert.deepEqual(requiredServices("Plan my week"), ["moodle", "ac"]);
  assert.deepEqual(requiredServices("", ["get_demo_finance", "read_notice"]), ["finance", "mail"]);
  assert.deepEqual(requiredServices("hello"), []);
  assert.match(officialRequest("Connect my real Moodle")!, /Moodle.*not connected.*unavailable/);
  for (const id of ["moodle", "ac", "finance", "mail"] as const) {
    for (const [enabled, failed, declined, expected] of [[false,false,false,"Not connected"], [false,false,true,"Connect later"], [true,false,false,"Sync active"], [true,true,false,"Refresh failed"]] as const) {
      const status = serviceStatus(id, enabled, failed, declined);
      assert.equal(status.official, "unavailable");
      assert.equal(status.demo, expected);
      assert.match(status.purpose, /read access/);
    }
  }
});

test("official service requests never invoke a model, a demo lookup or an authorization action", async () => {
  for (const prompt of ["Read my real Moodle assignments", "Connect Academic Centre", "Check my official fees", "Check my real inbox"]) {
    const stop = async () => { throw Error("No external or simulated data should be requested"); };
    const result = await runGeminiToolLoop({ prompt, apiKey:"offline", executeTool:stop, fetcher:stop });
    assert.match(result.text, /Official access is unavailable/);
    assert.deepEqual(result.cards, []);
    assert.deepEqual(result.tools, []);
  }
});

test("booking rechecks the selected room limits without changing any bookings", () => {
  const check = (roomId: string, people: number) => checkBooking({roomId, people, date:"2026-12-15", slot:1}, []).ok;
  for (const value of [0, -1, 1.5, 3]) assert.equal(check("N201", value), false);
  assert.equal(check("N201", 2), true);
  assert.equal(check("SSR3", 4), false);
  assert.equal(check("SSR3", 5), true);
  assert.equal(check("SSR3", 10), true);
  assert.equal(check("SSR3", 11), false);
});

test("numbers, options, continuation and room tools enforce party size", async () => {
  const original = "Find a study room";
  const request = makeModelGuidedRequest(original, [{ prompt: "How many people?", inputType: "number", options: ["0", "11", "2"], min: 0, max: 50, required: false }, { prompt: "When?", inputType: "time" }])!;
  const q = request.flow.questions[0];
  assert.deepEqual(q.options, ["2"]);
  for (const value of ["0","-1","1.5","11","100","1","10"]) {
    const valid = value === "1" || value === "10";
    const state = setGuidedAnswer(startGuidedFlow(), q, value);
    assert.equal(nextGuidedQuestion(request.flow, state).index, valid ? 1 : 0);
    const continuation = formatModelContinuation(request, [{ questionId:"q1", prompt:q.prompt, answer:value }, { questionId:"q2", prompt:"When?", answer:"15:00" }]);
    assert.equal(!!continuation, valid);
    const run = createDemoExecutor({ prompt: original + "\nHow many people?: " + value + "\nWhen?: 15:00", context:sanitizeDemoContext({}), apiKey:"", model:"test" });
    const result = await run("find_library_rooms", { request: "Find a library room tomorrow for 2" });
    if (!valid) {
      assert.equal(result.card, undefined);
      assert.match(result.summary, /whole number/);
    } else {
      assert.ok(result.card?.kind === "rooms");
      assert.ok(result.card.options.length);
      for (const o of result.card.options) {
        const room = LIBRARY_ROOM_BY_ID[o.roomId];
        assert.equal(o.people, Number(value));
        assert.ok(room.capacity >= Number(value) && (room.minPax ?? 1) <= Number(value));
      }
    }
  }
  const run = createDemoExecutor({ prompt: original, context:sanitizeDemoContext({}), apiKey:"", model:"test" });
  for (const request of ["room for 0", "room for -1 people", "room for 1.5 people", "room for 11 people"]) {
    assert.equal((await run("find_library_rooms", { request })).card, undefined);
  }
});
