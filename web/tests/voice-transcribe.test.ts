import assert from "node:assert/strict";
import test from "node:test";
import { openRouterAudioFormat, parseAudioDataUrl, sanitizeTranscript, transcribeAudioWithGemini } from "../src/lib/voice-transcribe.ts";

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
