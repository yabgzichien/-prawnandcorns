import { demoFetch } from "@/lib/demo-fetch";
/**
 * Client-side voice dictation via MediaRecorder and /api/transcribe.
 * Prompts are never auto-sent and audio is not retained.
 */

/** Append a transcript without removing an unfinished typed question. */
export function appendTranscript(existing: string, spoken: string): string {
  const addition = spoken.trim();
  if (!addition) return existing;
  if (!existing.trim()) return addition;
  return existing + (/\s$/.test(existing) ? "" : " ") + addition;
}

export function dictationErrorMessage(error: string): string | null {
  switch (error) {
    case "aborted": return null;
    case "not-allowed":
    case "service-not-allowed": return "Microphone permission was denied. Check your browser settings and try again.";
    case "audio-capture": return "No working microphone was found. Check your device's microphone settings.";
    default: return "Voice recording stopped unexpectedly. You can retry or type your question.";
  }
}

export interface DictationCallbacks {
  onStart(): void;
  onMeter?(analyser: AnalyserNode | null): void;
  onFinal(text: string): void;
  onError(message: string): void;
  onEnd(): void;
}

export interface DictationSession {
  start(): void;
  stop(): void;
  cancel(): void;
}

export function supportsAudioRecording(host: { MediaRecorder?: typeof MediaRecorder; navigator?: Navigator } = window): boolean {
  return typeof host.MediaRecorder !== "undefined" && Boolean(host.navigator?.mediaDevices?.getUserMedia);
}

function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  for (const candidate of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", "audio/ogg"]) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return undefined;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Could not read audio clip.")));
    reader.onerror = () => reject(new Error("Could not read audio clip."));
    reader.readAsDataURL(blob);
  });
}

const MAX_RECORDING_MS = 25_000;
const MAX_AUDIO_DATA_URL_BYTES = 2_000_000;

export function createAudioRecorderSession(
  callbacks: DictationCallbacks,
  options: { model?: string; onAutoStop?: () => void } = {},
): DictationSession {
  let active = true;
  let started = false;
  let stopping = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let autoStopTimer: ReturnType<typeof setTimeout> | null = null;
  let abortController: AbortController | null = null;
  const chunks: BlobPart[] = [];

  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;

  const stopMeter = () => {
    if (!context) return;
    source?.disconnect();
    source = undefined;
    void context.close().catch(() => {});
    context = undefined;
    callbacks.onMeter?.(null);
  };

  const stopTracks = () => {
    stopMeter();
    if (!stream) return;
    for (const track of stream.getTracks()) {
      try { track.stop(); } catch { /* Ignore cleanup failure. */ }
    }
    stream = null;
  };

  const clearTimer = () => {
    if (autoStopTimer) clearTimeout(autoStopTimer);
    autoStopTimer = null;
  };

  const finish = () => {
    clearTimer();
    stopTracks();
    if (!active) return;
    active = false;
    callbacks.onEnd();
  };

  const uploadAudio = async (blob: Blob) => {
    if (!active) return;
    if (blob.size === 0) {
      finish();
      return;
    }
    let dataUrl: string;
    try {
      dataUrl = await blobToDataUrl(blob);
    } catch {
      if (active) callbacks.onError("Could not read the recorded audio. Try again or type your message.");
      finish();
      return;
    }
    if (!active) return;
    if (dataUrl.length > MAX_AUDIO_DATA_URL_BYTES) {
      callbacks.onError("That recording was too long to transcribe. Keep it under 25 seconds or type instead.");
      finish();
      return;
    }

    abortController = new AbortController();
    try {
      const response = await demoFetch("/api/transcribe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ audio: dataUrl, model: options.model || undefined }),
        signal: abortController.signal,
        cache: "no-store",
      });
      const payload = (await response.json().catch(() => ({}))) as { transcript?: unknown; error?: unknown };
      if (!active) return;
      if (!response.ok) {
        const message = typeof payload.error === "string"
          ? payload.error
          : "Compass could not transcribe that audio clip. Type your question instead.";
        callbacks.onError(message);
        finish();
        return;
      }
      const transcript = typeof payload.transcript === "string" ? payload.transcript.trim() : "";
      if (transcript) callbacks.onFinal(transcript);
      finish();
    } catch (error) {
      if (!active || (error instanceof DOMException && error.name === "AbortError")) return;
      callbacks.onError("Could not reach the local transcription service. Try again or type your question.");
      finish();
    }
  };

  return {
    start() {
      if (started || !active) return;
      started = true;
      if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        callbacks.onError("Audio recording is unavailable in this browser. Type your question instead.");
        finish();
        return;
      }
      // Unlock playback during the gesture, but never route the mic to speakers.
      if (callbacks.onMeter && typeof AudioContext !== "undefined") {
        try {
          context = new AudioContext();
          void context.resume().catch(stopMeter);
        } catch { stopMeter(); }
      }
      navigator.mediaDevices.getUserMedia({ audio: true })
        .then((mediaStream) => {
          if (!active) {
            for (const track of mediaStream.getTracks()) track.stop();
            return;
          }
          if (stopping) {
            for (const track of mediaStream.getTracks()) track.stop();
            finish();
            return;
          }
          stream = mediaStream;
          const mimeType = pickAudioMimeType();
          const mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
          recorder = mediaRecorder;
          mediaRecorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
          };
          mediaRecorder.onerror = () => {
            if (active) callbacks.onError("Audio recording stopped unexpectedly. Try again or type your message.");
            finish();
          };
          mediaRecorder.onstop = () => {
            stopTracks();
            if (!active) return;
            const blob = new Blob(chunks, { type: mediaRecorder.mimeType || mimeType || "audio/webm" });
            void uploadAudio(blob);
          };
          mediaRecorder.start();
          if (context) {
            try {
              const analyser = context.createAnalyser();
              analyser.fftSize = 1024;
              source = context.createMediaStreamSource(mediaStream);
              source.connect(analyser);
              callbacks.onMeter?.(analyser);
            } catch { stopMeter(); } // Metering is optional. Keep recording.
          }
          callbacks.onStart();
          autoStopTimer = setTimeout(() => {
            if (!active || stopping) return;
            options.onAutoStop?.();
            this.stop();
          }, MAX_RECORDING_MS);
        })
        .catch((error) => {
          if (!active) return;
          const name = error instanceof DOMException ? error.name : "";
          const code = name === "NotAllowedError" || name === "PermissionDeniedError"
            ? "not-allowed"
            : name === "NotFoundError"
              ? "audio-capture"
              : "start-failed";
          const message = dictationErrorMessage(code) ?? "Could not access your microphone. Type your question instead.";
          callbacks.onError(message);
          finish();
        });
    },
    stop() {
      if (!active || !started || stopping) return;
      stopping = true;
      stopMeter();
      clearTimer();
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          finish();
        }
      } else {
        stopTracks();
        finish();
      }
    },
    cancel() {
      if (!active) return;
      active = false;
      clearTimer();
      abortController?.abort();
      if (recorder && recorder.state !== "inactive") {
        try { recorder.stop(); } catch { /* Ignore cleanup failure. */ }
      }
      stopTracks();
    },
  };
}
