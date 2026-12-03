# XMUM Compass: Voice Dictation

## Permanent implementation rule

Compass voice dictation is API-only. Use MediaRecorder to capture a short audio clip and the existing `/api/transcribe` server route to transcribe it through the configured AI provider. Never use browser SpeechRecognition, on-device recognition, language packs or native speech fallback. Without recorder support or a configured provider, disable the microphone and retain manual text input.

## Interaction

- Press the microphone, grant access and speak. Stop to transcribe, or recording stops automatically after 25 seconds.
- Display recording, transcription, success and errors in a small floating status pill immediately above the microphone. No status content below the composer and no composer-height changes from speech feedback.
- Append the returned transcript to the typed draft. The user edits and explicitly sends the text. Never automatically send a prompt.
- Cancel pending audio capture or upload when switching conversation or closing the assistant. Release microphone tracks. API errors retain the typed draft and allow retry; there is no native speech fallback.

## Data and release boundaries

The server validates origin, body size and audio type. Audio is sent to the configured Gemini or OpenRouter provider for transcription; Compass does not persist recordings. Provider processing is subject to the provider's policies. API keys stay server-side. No changes to remote API authorization or credentials are needed for this UI fix. Use fictional demo data only.

## Verification

- `web/tests/voice-dictation.test.ts` and `web/tests/voice-transcribe.test.ts`: recording capability, transcript merging, audio validation and provider request behavior.
- `web/tests-e2e/desktop-voice-recovery.spec.ts`: mocked API transcription, no native recognition, missing provider, API failure, draft retention and mic-anchored status geometry.
- `web/tests-e2e/voice-dictation.spec.ts`: small viewport recorder flow, denied permission, cancellation and disabled mic without provider.
- Actual microphone input, provider compatibility and physical Safari/Chrome testing are still required. Mock tests are not evidence of successful real audio transcription.
