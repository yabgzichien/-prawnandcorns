import assert from "node:assert/strict";
import test from "node:test";
import { journeyFrame, parseJourney, prepareJourney, simulatedBridgeJourney } from "../src/lib/navigation/journey.ts";
import { resolveWalkStop } from "../src/lib/navigation/route.ts";

test("simulated bridge replay uses the live routing and accuracy gates with deterministic seeks", () => {
  const prepared = prepareJourney(simulatedBridgeJourney());
  const start = journeyFrame(prepared, 0);
  assert.equal(prepared.journey.source, "simulated");
  assert.equal(start.route?.roadPreview, undefined);
  assert.equal(start.progress?.remaining, 55);
  assert.equal(start.instruction, "Walk straight");
  assert.equal(journeyFrame(prepared, 7000).instruction, "Turn left");
  assert.equal(journeyFrame(prepared, 20000).angle, null);
  assert.ok(journeyFrame(prepared, 20000).progress);
  assert.equal(journeyFrame(prepared, 25000).instruction, "Walk straight");
  assert.equal(journeyFrame(prepared, 50000).tracking.arrived, true);
  assert.deepEqual(journeyFrame(prepared, 0), start);
});

test("import validates boundaries and does not trust saved route results", () => {
  const input = simulatedBridgeJourney();
  const parsed = parseJourney({ ...input, result: "arrived" });
  assert.equal(Object.hasOwn(parsed, "result"), false);
  for (const raw of [{ ...input, duration: 300001 }, { ...input, source: "live" }, { ...input, destination: "not-a-place" }, { ...input, events: [{ t: 1, type: "location-unavailable" }, { t: 0, type: "location-unavailable" }] }, { ...input, events: [{ t: 0, type: "pose", pose: { kind: "heading", degrees: 999 } }] }]) assert.throws(() => parseJourney(raw));
});

test("recorded input expires with replay time and a road-only destination never produces an arrow", () => {
  const point = resolveWalkStop("bridge-north")!.stop.point;
  const base = { version: 1 as const, source: "recorded" as const, duration: 30000, events: [{ t: 0, type: "fix" as const, point, accuracy: 4, age: 0 }, { t: 0, type: "pose" as const, pose: { kind: "heading" as const, degrees: 225 } }] };
  const prepared = prepareJourney({ ...base, destination: "bridge-south" });
  assert.notEqual(journeyFrame(prepared, 0).angle, null);
  assert.equal(journeyFrame(prepared, 4000).angle, null);
  assert.equal(journeyFrame(prepared, 26000).fix, null);
  const road = journeyFrame(prepareJourney({ ...base, destination: "GATE" }), 0);
  assert.equal(road.route?.roadPreview, true);
  assert.equal(road.angle, null);
  assert.equal(road.progress, null);
});

test("capture metadata is backward compatible and validates a matching local video", async () => {
  const { describeCapture, matchesCapture } = await import("../src/lib/navigation/journey-media.ts");
  const clip = new Blob(["sample-video"], { type: "video/mp4" });
  const capture = await describeCapture(clip, 300, 4000);
  const base = { ...simulatedBridgeJourney(), source: "recorded" };
  assert.deepEqual(parseJourney({ ...base, capture }).capture, capture);
  assert.equal(parseJourney(base).capture, undefined);
  assert.equal(await matchesCapture(clip, capture), true);
  assert.equal(await matchesCapture(new Blob(["sample-other"], { type: "video/mp4" }), capture), false);
  assert.equal(await matchesCapture(new Blob(["short"]), capture), false);
  for (const invalid of [{ ...capture, startMs: -1 }, { ...capture, endMs: base.duration + 1 }, { ...capture, bytes: 80_000_001 }, { ...capture, sha256: "fake" }, { ...capture, mime: "text/html" }]) assert.throws(() => parseJourney({ ...base, capture: invalid }));
  assert.throws(() => parseJourney({ ...base, source: "simulated", capture }));
});
