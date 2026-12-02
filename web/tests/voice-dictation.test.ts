import assert from "node:assert/strict";
import test from "node:test";
import { appendTranscript, dictationErrorMessage, supportsAudioRecording } from "../src/lib/voice-dictation.ts";

test("appends final transcript after existing typed text without submitting or clearing it", () => {
  assert.equal(appendTranscript("Help me", "plan my week"), "Help me plan my week");
  assert.equal(appendTranscript("Help me ", " plan my week "), "Help me plan my week");
  assert.equal(appendTranscript("", "What is next?"), "What is next?");
  assert.equal(appendTranscript("Already typed", "   "), "Already typed");
});

test("permission and microphone failures get actionable messages", () => {
  assert.match(dictationErrorMessage("not-allowed")!, /permission was denied/i);
  assert.match(dictationErrorMessage("audio-capture")!, /microphone was found/i);
  assert.equal(dictationErrorMessage("aborted"), null);
});

test("supportsAudioRecording checks MediaRecorder and getUserMedia safely", () => {
  assert.equal(supportsAudioRecording({ MediaRecorder: undefined, navigator: undefined }), false);
  assert.equal(
    supportsAudioRecording({
      MediaRecorder: function Mock() {} as unknown as typeof MediaRecorder,
      navigator: { mediaDevices: { getUserMedia: async () => ({} as MediaStream) } } as unknown as Navigator,
    }),
    true,
  );
});
