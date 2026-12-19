import { cameraWalkingProgress, guidanceDirection, pointAlong, routeCue, smoothHeading, turnAngle, type Pose } from "./camera-guidance.ts";
import { bearing, mapLocationFix, remainingWalkingPath, resolveWalkStop, routeWalk, walkingProgress, type EN, type Fix } from "./route.ts";
import { acceptWalkingFix, initialTracking, type Tracking } from "./tracking.ts";

export const JOURNEY_MAX_MS = 300_000;
export const JOURNEY_MAX_EVENTS = 5000;
export const JOURNEY_MAX_VIDEO_BYTES = 80_000_000;
export type JourneyCapture = { startMs: number; endMs: number; bytes: number; mime: string; sha256: string };
export type JourneyEvent =
  | { t: number; type: "fix"; point: EN; accuracy: number; age: number; course?: number }
  | { t: number; type: "location-unavailable" }
  | { t: number; type: "pose"; pose: Pose | null };
export type Journey = { version: 1; source: "recorded" | "simulated"; destination: string; duration: number; events: JourneyEvent[]; capture?: JourneyCapture };

export const supportedCaptureMime = (mime: string) => /^video\/(mp4|webm)(?:;[^\r\n]{1,128})?$/i.test(mime);

const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validDegrees = (v: unknown): v is number => finite(v) && v >= 0 && v < 360;

/** Validate and reconstruct untrusted imports; never accept saved route results or executable data. */
export function parseJourney(raw: unknown): Journey {
  if (!object(raw) || raw.version !== 1 || (raw.source !== "recorded" && raw.source !== "simulated") ||
      typeof raw.destination !== "string" || !resolveWalkStop(raw.destination) ||
      !finite(raw.duration) || raw.duration < 0 || raw.duration > JOURNEY_MAX_MS ||
      !Array.isArray(raw.events) || !raw.events.length || raw.events.length > JOURNEY_MAX_EVENTS) throw new Error("Invalid journey header.");
  let previous = -1;
  const events: JourneyEvent[] = raw.events.map(e => {
    if (!object(e) || !finite(e.t) || e.t < 0 || e.t < previous || e.t > (raw.duration as number)) throw new Error("Invalid event time.");
    previous = e.t;
    if (e.type === "location-unavailable") return { t: e.t, type: e.type };
    if (e.type === "fix" && Array.isArray(e.point) && e.point.length === 2 && e.point.every(p => finite(p) && Math.abs(p) <= 100_000) &&
        finite(e.accuracy) && e.accuracy > 0 && e.accuracy <= 100_000 && finite(e.age) && e.age >= 0 && e.age <= 120_000 && (e.course === undefined || validDegrees(e.course))) {
      return { t: e.t, type: e.type, point: [e.point[0], e.point[1]], accuracy: e.accuracy, age: e.age, course: e.course };
    }
    if (e.type === "pose") {
      const p = e.pose;
      if (p === null) return { t: e.t, type: e.type, pose: null };
      if (object(p) && p.kind === "lowered") return { t: e.t, type: e.type, pose: { kind: "lowered" } };
      if (object(p) && p.kind === "heading" && validDegrees(p.degrees)) return { t: e.t, type: e.type, pose: { kind: "heading", degrees: p.degrees } };
    }
    throw new Error("Invalid sensor event.");
  });
  let capture: JourneyCapture | undefined;
  if (raw.capture !== undefined) {
    const c = raw.capture;
    if (raw.source !== "recorded" || !object(c) || !finite(c.startMs) || !finite(c.endMs) || c.startMs < 0 || c.endMs <= c.startMs || c.endMs > raw.duration ||
      !finite(c.bytes) || !Number.isInteger(c.bytes) || c.bytes <= 0 || c.bytes > JOURNEY_MAX_VIDEO_BYTES ||
      typeof c.mime !== "string" || !supportedCaptureMime(c.mime) || typeof c.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(c.sha256)) throw new Error("Invalid capture metadata.");
    capture = { startMs: c.startMs, endMs: c.endMs, bytes: c.bytes, mime: c.mime, sha256: c.sha256 };
  }
  return { version: 1, source: raw.source, destination: raw.destination, duration: raw.duration, events, ...(capture ? { capture } : {}) };
}

type Snapshot = { t: number; tracking: Tracking; fix: Fix | null; pose: { t: number; value: Pose } | null };
export function prepareJourney(input: Journey) {
  const journey = parseJourney(input);
  const destination = resolveWalkStop(journey.destination)!;
  const initial: Snapshot = { t: 0, tracking: initialTracking, fix: null, pose: null };
  let current = initial;
  const timeline = journey.events.map(event => {
    let { tracking, fix, pose } = current;
    if (event.type === "fix") {
      // Replay both provenances with live GPS accuracy gates; provenance belongs to the journey, not the sensor engine.
      fix = { kind: "device", point: event.point, accuracy: event.accuracy, at: event.t - event.age, course: event.course };
      tracking = acceptWalkingFix(tracking, fix, event.t, destination);
    } else if (event.type === "location-unavailable") fix = null;
    else {
      let value = event.pose;
      if (value?.kind === "heading" && pose?.value.kind === "heading" && event.t - pose.t <= 3500) {
        value = { kind: "heading", degrees: smoothHeading(pose.value.degrees, value.degrees, event.t - pose.t) };
      }
      pose = value ? { t: event.t, value } : null;
    }
    current = { t: event.t, tracking, fix, pose };
    return current;
  });
  return { journey, destination, initial, timeline };
}

/** Seek by replay time, not wall time. Binary search preserves deterministic forward and backward seeks. */
export function journeyFrame(prepared: ReturnType<typeof prepareJourney>, time: number) {
  const now = Math.max(0, Math.min(prepared.journey.duration, Number.isFinite(time) ? time : 0));
  const frames = prepared.timeline;
  let lo = 0, hi = frames.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (frames[mid].t <= now) lo = mid + 1; else hi = mid; }
  const { tracking, fix, pose } = lo ? frames[lo - 1] : prepared.initial;
  const route = tracking.result?.ok ? tracking.result.route : null;
  const cue = tracking.arrived ? { kind: "arrived" } as const : routeCue(route, fix, now);
  const heading = pose && now - pose.t <= 3500 && pose.value.kind === "heading" ? pose.value.degrees : null;
  const angle = cue.kind === "direction" && heading !== null ? turnAngle(cue.degrees, heading) : null;
  return { now, tracking, route, fix: fix ? mapLocationFix(fix, now) : null, remainingPath: tracking.arrived ? undefined : remainingWalkingPath(route, fix, now),
    progress: tracking.arrived ? null : walkingProgress(route, fix, now), cameraProgress: tracking.arrived ? null : cameraWalkingProgress(route, fix, now), cue, angle,
    instruction: angle === null ? null : guidanceDirection(angle), heading };
}

/** Deterministic fictional readings on an existing graph segment. Never recorded footage. */
export function simulatedBridgeJourney(): Journey {
  const start = resolveWalkStop("bridge-north")!, destination = resolveWalkStop("bridge-south")!;
  const result = routeWalk({ kind: "waypoint", stop: start.stop }, destination, 0);
  if (!result.ok || result.route.roadPreview) throw new Error("Missing demo route");
  const route = result.route;
  const heading = bearing(route.points[0], route.points[1]);
  const duration = 50_000;
  const events: JourneyEvent[] = [];
  for (let t = 0; t <= duration; t += 1000) {
    events.push({ t, type: "fix", point: pointAlong(route, route.metres * t / duration), accuracy: t >= 20_000 && t < 25_000 ? 30 : 4, age: 0 });
    events.push({ t, type: "pose", pose: { kind: "heading", degrees: t >= 7_000 && t < 11_000 ? (heading + 90) % 360 : heading } });
  }
  return { version: 1, source: "simulated", destination: destination.code, duration, events };
}
