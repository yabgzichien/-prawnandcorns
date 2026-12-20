import { test } from "node:test";
import assert from "node:assert/strict";
import { roomDecision, studyDecision, spokenDecision, appendLiveText, decodePcm16, liveAudioLevel, issueLiveToken, liveKey, liveModel, liveSetup, pcm16, tokenRequest } from "../src/lib/live-protocol.ts";

test("Live uses only a direct Gemini credential and leaves OpenRouter independent", () => {
  assert.equal(liveKey({ OPENROUTER_API_KEY: "router" }), "");
  assert.equal(liveKey({ GEMINI_LIVE_API_KEY: "live", GEMINI_API_KEY: "text" }), "live");
  assert.equal(liveModel({ GEMINI_LIVE_MODEL: "gemini-3.8-live" }), "gemini-3.8-live");
  assert.equal(liveModel({ GEMINI_LIVE_MODEL: "../other" }), "gemini-3.1-flash-live-preview");
});

test("token is bounded, single-use and locked to voice setup", () => {
  const now = Date.parse("2026-12-24T00:00:00Z");
  const request = tokenRequest("gemini-test", now);
  assert.equal(request.uses, 1);
  assert.equal(Date.parse(request.newSessionExpireTime) - now, 60_000);
  assert.equal(Date.parse(request.expireTime) - now, 360_000);
  assert.deepEqual(request.bidiGenerateContentSetup, liveSetup("gemini-test"));
  assert.deepEqual(request.bidiGenerateContentSetup.generationConfig.responseModalities, ["AUDIO"]);
  const names = request.bidiGenerateContentSetup.tools[0].functionDeclarations.map(fn => fn.name);
  assert.deepEqual(names, ["conversation_context", "draft_event", "draft_email", "find_live_rooms", "choose_live_room", "get_live_bookings", "propose_cancellation", "review_action", "end_call", "get_malaysia_clock", "get_demo_timetable", "get_demo_assignments", "show_walking_route", "run_campus_agent", "confirm_campus_action", "control_screen"]);
});

test("token request uses server key in header and returns only short-lived credential", async () => {
  const result = await issueLiveToken("secret-never-return", "gemini-test", undefined, async (url, init) => {
    assert.match(String(url), /v1beta\/auth_tokens$/);
    assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "secret-never-return");
    return Response.json({ name: "auth_tokens/test" });
  });
  assert.deepEqual(result, { token: "auth_tokens/test", model: "gemini-test" });
  await assert.rejects(() => issueLiveToken("secret", "gemini-test", undefined, async () => Response.json({ error: "secret" }, { status: 403 })), /Check the key/);
});

test("PCM converts signed little-endian samples and clamps peaks", () => {
  const samples = new Float32Array([-2, -0.5, 0, 0.5, 2, NaN]);
  const bytes = pcm16(samples);
  assert.deepEqual([...bytes.slice(0, 4)], [0, 128, 0, 192]);
  const decoded = decodePcm16(bytes);
  assert.equal(decoded[0], -1);
  assert.ok(Math.abs(decoded[3] - 0.5) < 0.001);
  assert.ok(decoded[4] < 1 && decoded[4] > 0.99);
  assert.equal(decoded[5], 0);
});

test("transcript accepts snapshots and deltas", () => {
  assert.equal(appendLiveText("Hello", "Hello Compass"), "Hello Compass");
  assert.equal(appendLiveText("Hello", " Compass"), "Hello Compass");
});

test("audio worklet downsamples 48 kHz and 44.1 kHz to 16 kHz across render blocks", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const source = await readFile(new URL("../public/live-audio-worklet.js", import.meta.url), "utf8");
  for (const sampleRate of [44100, 48000]) {
    const chunks: Float32Array[] = [];
    let capture: { process: (inputs: Float32Array[][]) => boolean } | undefined;
    class WorkletBase { port = { postMessage: (chunk: Float32Array) => chunks.push(chunk) }; }
    runInNewContext(source, { Float32Array, sampleRate, AudioWorkletProcessor: WorkletBase, registerProcessor: (_name: string, ctor: new () => typeof capture) => { capture = new ctor(); } });
    assert.ok(capture);
    for (let i = 0; i < sampleRate; i += 128) {
      const input = new Float32Array(Math.min(128, sampleRate - i)).fill(0.25);
      assert.equal(capture.process([[input]]), true);
    }
    assert.equal(chunks.length, 50);
    assert.ok(chunks.every(c => c.length === 320 && c.every(v => v === 0.25)));
  }
});

test("visual amplitude remains bounded and quiet for silence", () => {
  assert.equal(liveAudioLevel(new Float32Array(320)), 0);
  assert.equal(liveAudioLevel(new Float32Array([NaN, Infinity])), 0);
  assert.ok(liveAudioLevel(new Float32Array(320).fill(.1)) > .4);
  assert.equal(liveAudioLevel(new Float32Array(320).fill(1)), 1);
});

test("Live requires an explicit semantic decision tied to the complete spoken reply", () => {
  const tool = liveSetup("test").tools[0].functionDeclarations.find(fn => fn.name === "confirm_campus_action");
  assert.deepEqual(tool?.parameters?.required, ["actionId", "decision", "reply"]);
  for (const reply of ["Yes, sir.", "That works for me, please reserve it.", "就按你说的时间订吧", "Boleh, teruskan tempahan itu"]) {
    assert.equal(spokenDecision(reply, { decision: "approve", reply }), "approve");
    assert.equal(spokenDecision(reply, { reply }), "unclear");
  }
  assert.equal(spokenDecision("确 定。", { decision: "approve", reply: "确定" }), "approve");
  assert.equal(spokenDecision("Yes, sir.", { decision: "approve", reply: "yes sir" }), "approve");
  assert.equal(spokenDecision("不要", { decision: "decline", reply: "不要" }), "decline");
  for (const reply of ["yes?", "不确定", "确 定 吗", "yes no", "yes but change the room"]) {
    assert.equal(spokenDecision(reply, { decision: "unclear", reply }), "unclear");
  }
});

test("missing speech, clipped consent and malformed decisions never execute", () => {
  const approve = { decision: "approve", reply: "yes" };
  for (const text of ["", "...", "yes but change the room", "I never said yes", "yes no"]) {
    assert.equal(spokenDecision(text, approve), "unclear");
  }
  assert.equal(spokenDecision("不 确 定", { decision: "approve", reply: "确定" }), "unclear");
  assert.equal(spokenDecision("yes", { decision: "approve" }), "unclear");
  assert.equal(spokenDecision("yes", { ...approve, cancel: true }), "unclear");
  assert.equal(spokenDecision("yes", { ...approve, decision: true }), "unclear");
  assert.equal(spokenDecision("yes"), "unclear");
});

test("Live can inspect and navigate the screen without permission to click arbitrary controls", () => {
  const tool = liveSetup("test").tools[0].functionDeclarations.find(fn => fn.name === "control_screen");
  const properties = tool?.parameters?.properties;
  assert.ok(properties && "action" in properties);
  const actions = properties.action?.enum ?? [];
  for (const action of ["inspect", "overview", "walking_steps", "timetable", "assignments", "map_3d"]) assert.ok(actions.includes(action));
  for (const action of ["click", "submit", "cancel_booking", "save", "location", "camera"]) assert.ok(!actions.includes(action));
});

test("a shorter room quote only matches a complete, unconditional spoken yes", () => {
  for (const reply of ["Yes", "Yeah, sure.", "Sure", "Yes. Yes."]) {
    for (const heard of ["Yeah, sure.", "Yes. Yes."]) {
      assert.equal(roomDecision(heard, { decision: "approve", reply }), "approve");
    }
    for (const heard of ["Sure?", "Yes, if it's free", "Yeah, sure, but later", "Yes. No.", "Yes, Yashu", ""]) {
      assert.equal(roomDecision(heard, { decision: "approve", reply }), "unclear");
    }
  }
});

test("room consent rejects short names even when the model approves them", () => {
  for (const reply of ["야수", "Yashu", "Ya shu", "Alex", "Yes?", "Just help me to change to another classroom", "Yes but tomorrow", "换一间吧"]) {
    assert.equal(roomDecision(reply, { decision: "approve", reply }), "unclear");
  }
  const approve = { decision: "approve", reply: "Yes, please." };
  assert.equal(roomDecision("Yeah. Please.", approve), "approve");
  assert.equal(roomDecision("Yeah. Please, but later.", approve), "unclear");
  assert.equal(roomDecision("Yeah. Please.", { ...approve, cancel: true }), "unclear");
  assert.equal(roomDecision("Yeah. Please.", { ...approve, decision: "unclear" }), "unclear");
  assert.equal(roomDecision("好的", { decision: "approve", reply: "好的" }), "approve");
});

test("the N206 photo is an exact match only for N206 and stays inside the silent room category", async () => {
  const { silentRoomPreview, hasSilentTour } = await import("../src/lib/live-tour.ts");
  const setup = liveSetup("test");
  const screen = setup.tools[0].functionDeclarations.find(fn => fn.name === "control_screen");
  const properties = screen?.parameters?.properties;
  assert.ok(properties && "action" in properties);
  assert.equal(properties.action?.enum.includes("tour_silent_study"), hasSilentTour);
  for (const room of ["S221", "N215", "N200", "W241", "SSR1", "A3-601", "N2050"]) assert.equal(silentRoomPreview(room), undefined);
  for (let i = 201; i <= 214; i++) {
    const preview = silentRoomPreview("N " + i);
    if (!hasSilentTour) assert.equal(preview, undefined);
    else {
      assert.equal(preview?.id, "N" + i);
      assert.equal(preview?.exact, i === 206);
      if (i !== 206) assert.match(preview!.label, /Same room type, photo of N206/);
    }
  }
});

test("spoken save and repeated yes tolerate only complete affirmative variants", () => {
  const reply = "Yeah, that works for me. Go ahead and save it.";
  const approve = { decision: "approve", reply };
  const heard = "Yeah, there that works for me. Go ahead and save it.";
  assert.equal(spokenDecision(heard, approve), "approve");
  assert.equal(spokenDecision(heard.replace("there", "that"), approve), "approve");
  assert.equal(spokenDecision(heard.replace("there", "not"), approve), "unclear");
  for (const text of [heard + " Wait.", heard + " But only Monday.", "No. " + heard, "Go ahead and save it."]) {
    assert.equal(spokenDecision(text, approve), "unclear");
  }
  assert.equal(spokenDecision(heard, { ...approve, cancel: true }), "unclear");
  assert.equal(spokenDecision(heard, { ...approve, decision: "unclear" }), "unclear");
  const yes = { decision: "approve", reply: "Yes." };
  assert.equal(roomDecision("Yes, yes.", yes), "approve");
  assert.equal(roomDecision("Yeah. Yeah.", yes), "approve");
  assert.equal(roomDecision("Yeah. Yeah?", yes), "unclear");
  assert.equal(roomDecision("Yeah. Yeah, but wait.", yes), "unclear");
  assert.equal(roomDecision("Yes, yes?", yes), "unclear");
  assert.equal(roomDecision("Yes, yes, but later", yes), "unclear");
});

test("a complete yes okay quote can vary in pronunciation but cannot drop a condition", () => {
  const approval = { decision: "approve", reply: "yes, okay" };
  assert.equal(spokenDecision("Yeah. Okay.", approval), "approve");
  for (const text of ["Yeah, okay?", "Yes okay?", "Yeah, okay if it fits", "No, yeah okay", "Yeah. Okay. Wait."]) {
    assert.equal(spokenDecision(text, approval), "unclear");
  }
  assert.equal(spokenDecision("Yeah. Okay.", { ...approval, decision: "unclear" }), "unclear");
});

test("a complete proceed reply confirms only the matching room proposal", () => {
  const approve = { decision: "approve", reply: "Yes. Proceed." };
  assert.equal(roomDecision("Yes. Proceed.", approve), "approve");
  assert.equal(roomDecision("Yes. Proceed.", { ...approve, reply: "Yes" }), "unclear");
  for (const reply of ["Craig", "Yes, proceed?", "Yes, proceed if free", "Yes, proceed but later"]) {
    assert.equal(roomDecision(reply, { ...approve, reply }), "unclear");
  }
});
test("room confirmations accept whole short replies across speech decoders", () => {
  for (const heard of ["Yes", "Yes. Yes.", "Yeah, sure.", "Sure thing!", "Yep", "Of course", "OK", "Yeah, go ahead", "Sure, go ahead.", "Go ahead, please.", "Please go ahead", "Yes please", "Yes, book it anyway.", "Go ahead and book it."]) {
    for (const reply of ["Yes", "Sure", "Go ahead"]) {
      assert.equal(roomDecision(heard, { decision: "approve", reply }), "approve", heard + " / " + reply);
    }
  }
  for (const heard of ["Yes, but wait", "Sure?", "Not sure", "Go ahead if it's free", "Yes. Actually no.", "Go ahead and save it", "Yes, book N202", "Sure, go ahead later", "Go ahead and cancel it", "Yes, go ahead?"]) {
    for (const [text, reply] of [[heard, "Yes"], ["Sure", heard]]) {
      assert.equal(roomDecision(text, { decision: "approve", reply }), "unclear", heard);
    }
  }
  for (const decision of ["decline", "unclear", undefined]) {
    assert.equal(roomDecision("Sure, go ahead", { decision, reply: "Sure" }), "unclear");
  }
  assert.equal(roomDecision("Sure", {decision:"approve", reply:"Go ahead", cancel:true}), "unclear");
  assert.equal(spokenDecision("Sure, go ahead", {decision:"approve", reply:"Sure"}), "unclear");
});

test("study confirmation allows short consent but keeps changes and questions pending", () => {
  for (const text of ["Yes.", "Yeah, sure.", "Yes, yes", "Sure thing", "Sure, go ahead!", "OK, please", "Go ahead", "Yes, go ahead and save it."]) {
    for (const reply of ["Sure", "Yes", "Go ahead"]) {
      assert.equal(studyDecision(text, {decision: "approve", reply}), "approve", text);
    }
  }
  for (const text of ["Go ahead?", "Sure, but wait", "Not sure", "Yes if possible", "No. Yes.", "Yes, later.", "Go ahead and book it", "Yes, but make it 45 minutes"]) {
    assert.equal(studyDecision(text, {decision: "approve", reply: "Yes"}), "unclear");
    assert.equal(studyDecision(text, {decision: "approve", reply: text}), "unclear");
  }
  assert.equal(studyDecision("No", {decision: "decline", reply: "No"}), "decline");
});
