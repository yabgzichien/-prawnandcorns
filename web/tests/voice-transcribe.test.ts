import assert from "node:assert/strict";
import test from "node:test";
import { openRouterAudioFormat, parseAudioDataUrl, sanitizeTranscript, transcribeAudioWithFallback, transcribeAudioWithGemini } from "../src/lib/voice-transcribe.ts";

test("parseAudioDataUrl accepts bounded supported audio data URLs and strips codec params", () => {
  const parsed = parseAudioDataUrl("data:audio/webm;codecs=opus;base64,SGVsbG8=");
  assert.deepEqual(parsed, { mime: "audio/webm", data: "SGVsbG8=" });

  const mp4 = parseAudioDataUrl("data:audio/mp4;base64,AAAA");
  assert.deepEqual(mp4, { mime: "audio/mp4", data: "AAAA" });
});

test("parseAudioDataUrl rejects unsupported mimes, malformed payloads, and oversized clips", () => {
  assert.equal(parseAudioDataUrl("data:text/plain;base64,SGVsbG8="), null);
  assert.equal(parseAudioDataUrl("data:audio/webm;base64,not valid!"), null);
  assert.equal(parseAudioDataUrl(`data:audio/webm;base64,${"A".repeat(2_000_005)}`), null);
});

test("sanitizeTranscript collapses whitespace and strips zero-width characters", () => {
  assert.equal(sanitizeTranscript("  Plan\u200B  my   week\naround\tclasses  "), "Plan my week around classes");
  assert.equal(sanitizeTranscript(null), "");
});

test("transcribeAudioWithGemini posts inline audio and returns sanitized transcript", async () => {
  const transcript = await transcribeAudioWithGemini({
    audio: { mime: "audio/webm", data: "SGVsbG8=" },
    apiKey: "test-key",
    model: "gemini-2.5-flash",
    fetcher: async () => new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript: "  Check   my timetable  " }) }] } }],
    }), { status: 200 }),
  });

  assert.equal(transcript, "Check my timetable");
});

test("transcribeAudioWithGemini formats OpenRouter input_audio requests and maps audio MIME types", async () => {
  assert.equal(openRouterAudioFormat("audio/webm"), "webm");
  assert.equal(openRouterAudioFormat("audio/mp4"), "m4a");
  assert.equal(openRouterAudioFormat("audio/wav"), "wav");
  assert.equal(openRouterAudioFormat("audio/mpeg"), "mp3");
  assert.equal(openRouterAudioFormat("audio/ogg"), "ogg");

  let sentBody: Record<string, unknown> = {};
  const transcript = await transcribeAudioWithGemini({
    audio: { mime: "audio/mp4", data: "AAAA" },
    apiKey: "or-key",
    provider: "openrouter",
    model: "google/gemini-2.5-flash",
    fetcher: async (_url, init) => {
      sentBody = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({
        choices: [{ message: { content: "```json\n{\"transcript\":\"Book a study room\"}\n```" } }],
      }), { status: 200 });
    },
  });

  const messages = sentBody.messages as Array<{ content: Array<{ type: string; input_audio?: { format: string } }> }>;
  assert.equal(messages[0].content[1].type, "input_audio");
  assert.equal(messages[0].content[1].input_audio?.format, "m4a");
  assert.equal(transcript, "Book a study room");
});


test("voice transcription falls back once on a provider rate limit", async () => {
  const models: string[] = [];
  const result = await transcribeAudioWithFallback({ audio: { mime: "audio/mp4", data: "AAAA" }, apiKey: "test-key", provider: "openrouter", model: "google/gemini-2.5-flash", fallbackModel: "google/gemini-2.5-flash-lite", fetcher: async (_, init) => {
    models.push(JSON.parse(String(init?.body)).model);
    return models.length === 1 ? new Response(null, {status:429}) : Response.json({choices:[{message:{content:'{"transcript":"Check my timetable"}'}}]});
  }});
  assert.deepEqual(models,["google/gemini-2.5-flash","google/gemini-2.5-flash-lite"]);
  assert.equal(result,"Check my timetable");
});

test("voice fallback stops after two rate limits and never retries auth errors", async () => {
  for (const status of [404,429,401]) {
    let calls=0;
    await assert.rejects(transcribeAudioWithFallback({audio:{mime:"audio/mp4",data:"AAAA"},apiKey:"test-key",provider:"openrouter",model:"google/gemini-2.5-flash",fallbackModel:"google/gemini-2.5-flash-lite",fetcher:async()=>{calls++;return new Response(null,{status});}}),new RegExp(String(status)));
    assert.equal(calls,status===429||status===404?2:1);
  }
});


test("voice transcription recovers from an unavailable OpenRouter model", async () => {
  const seen: string[] = [];
  const result = await transcribeAudioWithFallback({audio:{mime:"audio/webm",data:"AAAA"},apiKey:"test-key",provider:"openrouter",model:"google/gemini-2.5-flash",fallbackModel:"google/gemini-3.1-flash-lite",fetcher:async(_,init)=>{
    seen.push(JSON.parse(String(init?.body)).model);
    return seen.length===1?new Response(null,{status:404}):Response.json({choices:[{message:{content:'{"transcript":"Check my timetable."}'}}]});
  }});
  assert.equal(result,"Check my timetable.");
  assert.deepEqual(seen,["google/gemini-2.5-flash","google/gemini-3.1-flash-lite"]);
});
