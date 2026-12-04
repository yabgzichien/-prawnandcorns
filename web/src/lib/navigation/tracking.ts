import { routeCue } from "./camera-guidance.ts";
import { fixIssue, isOffWalkingRoute, routeWalk, type Fix, type WalkDestination, type WalkResult } from "./route.ts";

export type Tracking = { result: WalkResult | null; offPathAt: number | null; arrived: boolean };
export const initialTracking: Tracking = { result: null, offPathAt: null, arrived: false };

/** Same state transition for live navigation and deterministic journey replay. */
export function acceptWalkingFix(current: Tracking, next: Fix, now: number, destination: WalkDestination): Tracking {
  if (fixIssue(next, now)) return current;
  if (current.arrived) return current;
  const active = current.result?.ok ? current.result.route : null;
  // A road preview never supplies AR cues; switch to pedestrian routing as soon as possible.
  if (active?.roadPreview) {
    const pedestrian = routeWalk({ kind: "position", fix: next }, destination, now);
    if (pedestrian.ok) return { result: pedestrian, offPathAt: null, arrived: routeCue(pedestrian.route, next, now).kind === "arrived" };
    if (!isOffWalkingRoute(active, next)) return current;
    const preview = routeWalk({ kind: "position", fix: next }, destination, now, true);
    return { result: preview.ok ? preview : pedestrian, offPathAt: null, arrived: false };
  }
  const cue = routeCue(active, next, now);
  if (cue.kind === "arrived") return { ...current, arrived: true };
  if (active && !isOffWalkingRoute(active, next)) {
    return current.offPathAt === null ? current : { ...current, offPathAt: null };
  }
  if (active && current.offPathAt === null) return { ...current, offPathAt: next.at };
  if (active && current.offPathAt !== null && next.at - current.offPathAt < 1_000) return current;
  const pedestrian = routeWalk({ kind: "position", fix: next }, destination, now);
  const preview = !pedestrian.ok && !active ? routeWalk({ kind: "position", fix: next }, destination, now, true) : null;
  const result = preview?.ok ? preview : pedestrian;
  // Keep the last mapped route in view if there is no safe connection from here.
  if (active && !result.ok) return { ...current, offPathAt: next.at };
  return {
    result,
    offPathAt: null,
    arrived: result.ok && !result.route.roadPreview && routeCue(result.route, next, now).kind === "arrived",
  };
}
