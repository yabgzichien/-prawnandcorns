import { bearing, distance, fixIssue, isOutdoorPosition, matchRoute, walkingProgress, type EN, type Fix, type WalkRoute } from "./route.ts";

const norm = (angle: number) => ((angle % 360) + 360) % 360;
const radians = (angle: number) => angle * Math.PI / 180;
export const turnAngle = (bearing: number, heading: number) => norm(bearing - heading + 180) - 180;

export function smoothHeading(previous: number, next: number, elapsed: number) {
  const change = turnAngle(next, previous);
  const gain = Math.max(0.2, Math.min(1, elapsed / 300, Math.abs(change) / 15));
  return norm(previous + change * gain);
}

export type GuidanceDirection = "Walk straight" | "Turn left" | "Turn right" | "Turn around";

/** Hysteresis prevents labels flickering near a turn threshold. */
export function guidanceDirection(angle: number, previous?: GuidanceDirection): GuidanceDirection {
  const magnitude = Math.abs(angle);
  if (magnitude >= 155 || (previous === "Turn around" && magnitude >= 140)) return "Turn around";
  const side = angle < 0 ? "Turn left" : "Turn right";
  if (magnitude >= 24 || (previous === side && magnitude >= 12)) return side;
  return "Walk straight";
}

/** Animate the shortest rotation, including crossing the +/-180 degree boundary. */
export function continuousArrowAngle(previous: number, next: number): number {
  return previous + turnAngle(next, previous);
}

export const GUIDANCE_LOSS_TIMEOUT = 12_000;

export type Pose = { kind: "lowered" } | { kind: "heading"; degrees: number };
type Orientation = {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute: boolean;
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

function number(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** A rear-facing camera looks along negative device Z. Use its horizontal projection. */
export function cameraPose(event: Orientation): Pose | null {
  if (!number(event.beta) || !number(event.gamma)) return null;
  const beta = radians(event.beta);
  const gamma = radians(event.gamma);
  const forward = -Math.sin(gamma);
  const side = Math.sin(beta) * Math.cos(gamma);
  if (Math.hypot(forward, side) < 0.55 || event.beta < -150 || event.beta > 150) return { kind: "lowered" };

  if (number(event.webkitCompassHeading) && event.webkitCompassHeading >= 0) {
    const accuracy = event.webkitCompassAccuracy;
    if (!number(accuracy) || accuracy < 0 || accuracy > 25 || event.webkitCompassHeading > 360) return null;
    // WebKit exposes a compass rather than an absolute rotation matrix. Use it upright.
    if (event.beta < 30 || Math.abs(event.gamma) > 35) return { kind: "lowered" };
    return { kind: "heading", degrees: norm(event.webkitCompassHeading) };
  }
  if (!event.absolute || !number(event.alpha)) return null;
  const alpha = radians(event.alpha);
  const east = Math.cos(alpha) * forward - Math.sin(alpha) * side;
  const north = Math.sin(alpha) * forward + Math.cos(alpha) * side;
  return { kind: "heading", degrees: norm(Math.atan2(east, north) * 180 / Math.PI) };
}

export type RouteCue =
  | { kind: "route" | "location" | "off-path" | "arrived" }
  | { kind: "direction"; degrees: number; remaining: number };

export function routeCue(route: WalkRoute | null, fix: Fix | null, now: number): RouteCue {
  if (!route || route.roadPreview || route.approximateStart || !route.points.length) return { kind: "route" };
  if (!fix || fixIssue(fix, now) || (fix.kind === "device" && (fix.accuracy > 20))) {
    return { kind: "location" };
  }
  if (!isOutdoorPosition(fix.point)) return { kind: "off-path" };
  const end = route.points.at(-1)!;
  if (fix.accuracy <= 12 && distance(fix.point, end) <= 7) return { kind: "arrived" };
  if (route.points.length === 1) return { kind: "location" };

  const nearest = matchRoute(route, fix.point);
  if (!nearest || nearest.gap > Math.max(7, Math.min(15, fix.accuracy))) return { kind: "off-path" };
  let { index, toEnd } = nearest;
  if (toEnd < 2.5 && index < route.points.length - 2) {
    index++;
    toEnd = distance(route.points[index], route.points[index + 1]);
  }
  const [a, b] = [route.points[index], route.points[index + 1]];
  if (distance(a, b) < 0.05) return { kind: "off-path" };
  if (index === route.points.length - 2 && toEnd <= 2.5) return { kind: "location" };
  return { kind: "direction", degrees: bearing(a, b), remaining: Math.max(1, Math.round(toEnd)) };
}

export function cameraWalkingProgress(route: WalkRoute | null, fix: Fix | null, now: number) {
  if (routeCue(route, fix, now).kind !== "direction") return null;
  return walkingProgress(route, fix, now);
}

/** Interpolate along real route segments for the opt-in simulation. */
export function pointAlong(route: WalkRoute, metres: number): EN {
  let left = Math.max(0, metres);
  for (let i = 1; i < route.points.length; i++) {
    const [a, b] = [route.points[i - 1], route.points[i]];
    const length = distance(a, b);
    if (length > 0 && left <= length) {
      const f = left / length;
      return [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])];
    }
    left -= length;
  }
  return route.points.at(-1) ?? [0, 0];
}
