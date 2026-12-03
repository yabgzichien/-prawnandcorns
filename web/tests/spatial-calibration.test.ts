import assert from "node:assert/strict";
import test from "node:test";
import { calibrateSpatialLine, isHorizontalSurface, spatialMarkers } from "../src/lib/navigation/spatial-calibration.ts";

test("two observed level points define a local direction and marker positions within the observed baseline", () => {
  const calibration = calibrateSpatialLine({ x: 2, y: -1, z: 3 }, { x: 5, y: -1, z: 3 });
  assert.ok(calibration);
  assert.equal(calibration.length, 3);
  assert.deepEqual(calibration.direction, { x: 1, y: 0, z: 0 });
  const markers = spatialMarkers(calibration);
  assert.equal(markers.length, 5);
  assert.ok(markers.every(p => p.x > 2 && p.x < 5 && p.z === 3 && p.y === -0.975));
});

test("calibration rejects close, distant, sloped and invalid measurements", () => {
  const start = { x: 0, y: 0, z: 0 };
  for (const end of [{ x: 0.5, y: 0, z: 0 }, { x: 6, y: 0, z: 0 }, { x: 2, y: 0.3, z: 0 }, { x: NaN, y: 0, z: 2 }]) {
    assert.equal(calibrateSpatialLine(start, end), null);
  }
  assert.ok(calibrateSpatialLine(start, { x: 0, y: 0, z: -2 }));
  assert.equal(isHorizontalSurface([0,0,0,0,0,1]), true);
  assert.equal(isHorizontalSurface([0,0,0,0,0,0]), false);
  assert.equal(isHorizontalSurface([0,0,0,0,0,-1]), false);
});
