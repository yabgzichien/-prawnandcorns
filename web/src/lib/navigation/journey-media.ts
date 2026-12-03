import { JOURNEY_MAX_VIDEO_BYTES, supportedCaptureMime, type JourneyCapture } from "./journey.ts";

export async function footageDigest(blob: Blob): Promise<string> {
  if (!blob.size || blob.size > JOURNEY_MAX_VIDEO_BYTES) throw new Error("Capture size out of bounds");
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export async function describeCapture(blob: Blob, startMs: number, endMs: number): Promise<JourneyCapture> {
  if (!supportedCaptureMime(blob.type) || startMs < 0 || endMs <= startMs) throw new Error("Invalid media timing or format");
  return { startMs, endMs, bytes: blob.size, mime: blob.type, sha256: await footageDigest(blob) };
}

export async function matchesCapture(blob: Blob, capture: JourneyCapture): Promise<boolean> {
  if (blob.size !== capture.bytes) return false;
  try { return (await footageDigest(blob)) === capture.sha256; } catch { return false; }
}

export function captureExtension(mime: string) { return mime.toLowerCase().startsWith("video/mp4") ? "mp4" : "webm"; }
