import assert from "node:assert/strict";
import test from "node:test";
import { GEO, type EN } from "../src/lib/data/campus-geo.ts";
import { FLOOR_M, LANE_M, SHADOW_PER_M, centroid, courtMarkings, courtyardRoof, heightOf, niceScale, pitchStripes, roofKindOf, shadowRings, signedArea, trackMarkings } from "../src/lib/campus-map-2d.ts";

const square: EN[] = [[0, 0], [10, 0], [10, 10], [0, 10]];

test("roof styles follow the 3D campus", () => {
  for (const a of ["A1", "A2", "A4", "A5"]) assert.equal(roofKindOf(a), "courtyard");
  assert.equal(roofKindOf("A3"), "tiered");
  assert.equal(roofKindOf("LY7"), "crown");
  assert.equal(roofKindOf("LY3"), "hip");
  assert.equal(roofKindOf("D4"), "brick");
  assert.equal(roofKindOf("B1"), "hall");
  assert.equal(roofKindOf(""), "plain");
});

test("heights come from the place's storeys", () => {
  assert.equal(heightOf("LY1"), 21 * FLOOR_M);
  assert.equal(heightOf("A3"), 7 * FLOOR_M);
  assert.equal(heightOf("Guard House"), FLOOR_M);
  assert.equal(heightOf(""), 2 * FLOOR_M);
});

test("shadows fall south-west, away from the 3D day sun, and grow with height", () => {
  assert.ok(SHADOW_PER_M[0] < 0 && SHADOW_PER_M[1] < 0);
  const low = shadowRings(square, 3), high = shadowRings(square, 30);
  assert.equal(low.length, 1 + square.length);
  // every ring shares one winding, so a nonzero fill paints the union once
  for (const r of high) assert.ok(signedArea(r) >= 0);
  const reach = (rings: EN[][]) => Math.min(...rings.flat().map((p) => p[1]));
  assert.ok(reach(high) < reach(low));
  assert.ok(Math.abs(reach(high) - SHADOW_PER_M[1] * 30) < 1e-9);
});

test("the A-row roof has four tiled corners round a courtyard inside the footprint", () => {
  const r = courtyardRoof(square);
  assert.equal(r.corners.length, 4);
  for (const p of [...r.courtyard, ...r.corners.flatMap((c) => c.tiles)]) {
    assert.ok(p[0] >= -1e-9 && p[0] <= 10 + 1e-9 && p[1] >= -1e-9 && p[1] <= 10 + 1e-9);
  }
  assert.deepEqual(centroid(r.courtyard), [5, 5]);
});

test("track lanes step inward by one lane each, from the real OSM track", () => {
  const ring = GEO.tracks[0];
  const m = trackMarkings(ring);
  assert.equal(m.lines.length, 7);
  const width = (r: readonly (readonly number[])[]) => Math.max(...r.map((p) => p[1])) - Math.min(...r.map((p) => p[1]));
  // narrower each lane, the infield narrower still
  const widths = [width(ring), ...m.lines.map(width), width(m.infield)];
  for (let i = 1; i < widths.length; i++) assert.ok(widths[i] < widths[i - 1]);
  assert.ok(widths[0] - widths.at(-1)! < 2 * 8 * LANE_M * 1.6);
});

test("court markings and stripes stay on the court", () => {
  const court: EN[] = [[0, 0], [30, 0], [30, 15], [0, 15]];
  const m = courtMarkings(court);
  // the half-way line crosses the long sides, so it runs across the short axis
  assert.ok(Math.abs(m.half[0][0] - 15) < 1e-9 && Math.abs(m.half[1][0] - 15) < 1e-9);
  assert.equal(pitchStripes(court, 10).length, 5);
});

test("the scale bar picks a round distance that fits", () => {
  assert.deepEqual(niceScale(1, 84), { metres: 50, px: 50 });
  assert.equal(niceScale(4, 84).metres, 20);
  assert.ok(niceScale(0.5, 84).px <= 84);
});
