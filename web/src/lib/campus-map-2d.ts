// Geometry for the 2D campus map's realistic layer: building heights, sun shadows, roof styles and sports markings.
// Roof styles follow the 3D campus (components/map3d): the A-row's red tiled corners round a courtyard, A3's two-tier
// Chinese roof, the Lingyun towers' terracotta crowns, the D blocks' brick roofs. Heights and roofs are approximate.
// Coordinates are metres east / north of the Track & Field point, as in data/campus-geo.ts.

import type { EN } from "./data/campus-geo.ts";
import { PLACES } from "./data/campus.ts";

/** Metres per storey used for shadows. */
export const FLOOR_M = 3.3;

/**
 * Horizontal shadow offset per metre of height. The 3D day sun stands north-east and high (sunPos 40 north, 95 up,
 * 30 east), so shadows fall to the south-west. The true ratio is 0.53; 0.4 keeps tall towers from hiding their neighbours.
 */
const SUN = { east: 30, north: 40 };
const SHADOW_SCALE = 0.4;
const horizontal = Math.hypot(SUN.east, SUN.north);
export const SHADOW_PER_M: EN = [(-SUN.east / horizontal) * SHADOW_SCALE, (-SUN.north / horizontal) * SHADOW_SCALE];

export type RoofKind = "courtyard" | "tiered" | "crown" | "brick" | "hip" | "pavilion" | "hall" | "dome" | "plain";

const ROOF_BY_NAME: Record<string, RoofKind> = {
  A1: "courtyard", A2: "courtyard", A4: "courtyard", A5: "courtyard",
  A3: "tiered",
  B1: "hall",
  "Canteen D6": "pavilion",
  LY3: "hip",
  "Musical Island": "dome",
};

export function roofKindOf(name: string): RoofKind {
  if (ROOF_BY_NAME[name]) return ROOF_BY_NAME[name];
  if (/^LY\d$/.test(name)) return "crown";
  if (/^D\d$/.test(name)) return "brick";
  return "plain";
}

const FLOORS_BY_OSM: Record<string, number> = Object.fromEntries(PLACES.filter((p) => p.osm && p.floors).map((p) => [p.osm!, p.floors!]));

/** Approximate height in metres, from the place's storeys. Unlisted outbuildings count as two storeys, the guard house as one. */
export function heightOf(name: string): number {
  const floors = FLOORS_BY_OSM[name] ?? (name === "Guard House" ? 1 : 2);
  return floors * FLOOR_M;
}

export function centroid(ring: readonly (readonly number[])[]): EN {
  let e = 0, n = 0;
  for (const [pe, pn] of ring) { e += pe; n += pn; }
  return [e / ring.length, n / ring.length];
}

/** Ring scaled by k about a point, its centroid by default (k below 1 shrinks it). */
export function scaleRing(ring: readonly (readonly number[])[], k: number, about: EN = centroid(ring)): EN[] {
  return ring.map(([e, n]) => [about[0] + (e - about[0]) * k, about[1] + (n - about[1]) * k]);
}

const lerp = (a: readonly number[], b: readonly number[], t: number): EN => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function signedArea(ring: readonly (readonly number[])[]) {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** Same winding for every ring, so one nonzero-filled path paints their union once. */
const counterClockwise = (ring: EN[]) => (signedArea(ring) < 0 ? ring.reverse() : ring);

/**
 * The ground shadow of an extruded footprint: the footprint moved by the sun offset, plus one quad per edge joining
 * the two. All rings share a winding, so filled with fill-rule nonzero they draw as one even shadow.
 */
export function shadowRings(ring: readonly (readonly number[])[], height: number): EN[][] {
  const d: EN = [SHADOW_PER_M[0] * height, SHADOW_PER_M[1] * height];
  const moved = ring.map(([e, n]) => [e + d[0], n + d[1]] as EN);
  const out: EN[][] = [counterClockwise([...moved])];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    out.push(counterClockwise([[a[0], a[1]], [b[0], b[1]], [b[0] + d[0], b[1] + d[1]], [a[0] + d[0], a[1] + d[1]]]));
  }
  return out;
}

/**
 * The A-row roof seen from above (A1, A2, A4, A5): a red tiled roof round each corner with a white hip ridge, white
 * gables in the middle of each side and an open courtyard in the middle. Expects a four-corner footprint.
 */
export function courtyardRoof(ring: readonly (readonly number[])[]) {
  const c = centroid(ring);
  const f = 0.36;
  const corners = ring.map((p, i) => {
    const next = ring[(i + 1) % ring.length], prev = ring[(i + ring.length - 1) % ring.length];
    const a = lerp(p, next, f), b = lerp(p, prev, f);
    const inner: EN = [a[0] + b[0] - p[0], a[1] + b[1] - p[1]];
    return { tiles: [[p[0], p[1]], a, inner, b] as EN[], ridge: [[p[0], p[1]], inner] as EN[] };
  });
  return { corners, courtyard: scaleRing(ring, 0.27, c) };
}

/** A3's two-tier roof: the eaves skirt, the set-back upper roof and its flat top, with hip ridges to the top's corners. */
export function tieredRoof(ring: readonly (readonly number[])[]) {
  const c = centroid(ring);
  const upper = scaleRing(ring, 0.8, c), top = scaleRing(ring, 0.46, c);
  return { upper, top, hips: ring.map((p, i) => [[p[0], p[1]], top[i]] as EN[]) };
}

/** A hip roof: ridges from each corner to a smaller copy of the outline in the middle. */
export function hipRoof(ring: readonly (readonly number[])[], top = 0.28) {
  const inner = scaleRing(ring, top);
  return { top: inner, hips: ring.map((p, i) => [[p[0], p[1]], inner[i]] as EN[]) };
}

/** Principal axis of a ring and its half length and half width along it. */
export function principalAxes(ring: readonly (readonly number[])[]) {
  const c = centroid(ring);
  let sxx = 0, sxy = 0, syy = 0;
  for (const [e, n] of ring) { const x = e - c[0], y = n - c[1]; sxx += x * x; sxy += x * y; syy += y * y; }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const u: EN = [Math.cos(angle), Math.sin(angle)], v: EN = [-u[1], u[0]];
  let half = 0, halfWidth = 0;
  for (const [e, n] of ring) {
    const x = e - c[0], y = n - c[1];
    half = Math.max(half, Math.abs(x * u[0] + y * u[1]));
    halfWidth = Math.max(halfWidth, Math.abs(x * v[0] + y * v[1]));
  }
  return { c, u, v, half, halfWidth };
}

/** Moves every point towards the centre by about `inset` metres along both principal axes. */
export function insetAlongAxes(ring: readonly (readonly number[])[], inset: number): EN[] {
  const { c, u, v, half, halfWidth } = principalAxes(ring);
  const ku = Math.max(0, 1 - inset / half), kv = Math.max(0, 1 - inset / halfWidth);
  return ring.map(([e, n]) => {
    const x = e - c[0], y = n - c[1];
    const a = (x * u[0] + y * u[1]) * ku, b = (x * v[0] + y * v[1]) * kv;
    return [c[0] + a * u[0] + b * v[0], c[1] + a * u[1] + b * v[1]];
  });
}

/** Standard 400 m track: 8 lanes of 1.22 m, as TRACK_M in the 3D campus. */
export const TRACK_LANES = 8;
export const LANE_M = 1.22;

/** The track's lane lines and its infield, from the outer edge of the OpenStreetMap track ring. */
export function trackMarkings(ring: readonly (readonly number[])[]) {
  const lines = Array.from({ length: TRACK_LANES - 1 }, (_, i) => insetAlongAxes(ring, LANE_M * (i + 1)));
  return { lines, infield: insetAlongAxes(ring, LANE_M * TRACK_LANES) };
}

/** Lines for a four-corner pitch or court: a boundary just inside its edge, the half-way line and a centre circle. */
export function courtMarkings(ring: readonly (readonly number[])[]) {
  const c = centroid(ring);
  const boundary = scaleRing(ring, 0.9, c);
  const edge = (i: number) => Math.hypot(boundary[(i + 1) % 4][0] - boundary[i][0], boundary[(i + 1) % 4][1] - boundary[i][1]);
  // the half-way line joins the middles of the two long sides
  const long = edge(0) >= edge(1) ? 0 : 1;
  const half: EN[] = [lerp(boundary[long], boundary[long + 1], 0.5), lerp(boundary[long + 2], boundary[(long + 3) % 4], 0.5)];
  return { boundary, half, centre: c, radius: Math.min(edge(0), edge(1)) * 0.14 };
}

/** Mowing stripes on a four-corner pitch: `count` bands across its long axis, every other one returned. */
export function pitchStripes(ring: readonly (readonly number[])[], count = 10): EN[][] {
  const len = (i: number) => Math.hypot(ring[(i + 1) % 4][0] - ring[i][0], ring[(i + 1) % 4][1] - ring[i][1]);
  const k = len(0) >= len(1) ? 0 : 1;
  const a0 = ring[k], a1 = ring[k + 1], b0 = ring[(k + 3) % 4], b1 = ring[k + 2];
  const out: EN[][] = [];
  for (let i = 0; i < count; i += 2) {
    const t0 = i / count, t1 = (i + 1) / count;
    out.push([lerp(a0, a1, t0), lerp(a0, a1, t1), lerp(b0, b1, t1), lerp(b0, b1, t0)]);
  }
  return out;
}

/** A round distance for a scale bar no wider than `maxPx` pixels at `pxPerM`. */
export function niceScale(pxPerM: number, maxPx = 84): { metres: number; px: number } {
  const steps = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
  const limit = maxPx / pxPerM;
  const metres = [...steps].reverse().find((m) => m <= limit) ?? steps[0];
  return { metres, px: metres * pxPerM };
}

