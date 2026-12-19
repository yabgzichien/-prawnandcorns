import { test } from "node:test";
import assert from "node:assert/strict";
import { isSpokenApproval, appendLiveText, decodePcm16, liveAudioLevel, issueLiveToken, liveKey, liveModel, liveSetup, pcm16, tokenRequest } from "../src/lib/live-protocol.ts";

test("Live uses only a direct Gemini credential and leaves OpenRouter independent", () => {
  assert.equal(liveKey({ OPENROUTER_API_KEY: "router" }), "");
  assert.equal(liveKey({ GEMINI_LIVE_API_KEY: "live", GEMINI_API_KEY: "text" }), "live");
  assert.equal(liveModel({ GEMINI_LIVE_MODEL: "gemini-3.8-live" }), "gemini-3.8-live");
  assert.equal(liveModel({ GEMINI_LIVE_MODEL: "../other" }), "gemini-3.1-flash-live-preview");
});

test("token is bounded, single-use and locked to voice setup", () => {
  const now = Date.parse("2026-12-03T00:00:00Z");
  const request = tokenRequest("gemini-test", now);
  assert.equal(request.uses, 1);
  assert.equal(Date.parse(request.newSessionExpireTime) - now, 60_000);
  assert.equal(Date.parse(request.expireTime) - now, 360_000);
  assert.deepEqual(request.bidiGenerateContentSetup, liveSetup("gemini-test"));
  assert.deepEqual(request.bidiGenerateContentSetup.generationConfig.responseModalities, ["AUDIO"]);
  const names = request.bidiGenerateContentSetup.tools[0].functionDeclarations.map(fn => fn.name);
  assert.deepEqual(names, ["get_demo_timetable", "get_demo_assignments", "run_campus_agent", "confirm_campus_action"]);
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

test("spoken approval accepts standalone replies only", () => {
  for (const text of ["确定。", "确 定", "確 定。", "确 认", "沒 問 題", "Yes,  please.", "確認", "好的！", "Yes, please.", "go ahead"]) assert.ok(isSpokenApproval(text));
  for (const text of ["", "yes?", "yes but change the room", "不要", "不确定", "不 确 定", "确 定 吗", "确 定？", "确定吗", "no", "yes no"]) assert.equal(isSpokenApproval(text), false);
});
