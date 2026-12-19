import assert from "node:assert/strict";
import test from "node:test";
import { cameraPose, cameraWalkingProgress, continuousArrowAngle, guidanceDirection, pointAlong, routeCue, smoothHeading, turnAngle } from "../src/lib/navigation/camera-guidance.ts";
import { approximateRouteWalk, isOffWalkingRoute, remainingWalkingPath, resolveSpokenStop, resolveWalkStop, routeWalk, walkingCourse, walkingProgress, walkingSteps, type EN, type Fix, type WalkRoute } from "../src/lib/navigation/route.ts";
import { PLACE_BY_ID, placeCenter } from "../src/lib/data/campus.ts";

test("rear camera heading uses an absolute pose and handles north wrap, a lowered phone and WebKit accuracy", () => {
  const pose = cameraPose({ alpha: 130, beta: 85, gamma: 0, absolute: true });
  assert.ok(pose?.kind === "heading");
  assert.ok(Math.abs(pose.degrees - 230) < 0.01);
  assert.equal(turnAngle(5, 355), 10);
  assert.equal(turnAngle(355, 5), -10);
  assert.deepEqual(cameraPose({ alpha: 130, beta: 0, gamma: 0, absolute: true }), { kind: "lowered" });
  assert.equal(cameraPose({ alpha: 130, beta: 85, gamma: 0, absolute: false }), null);
  assert.equal(cameraPose({ alpha: null, beta: 85, gamma: 0, absolute: false, webkitCompassHeading: 226, webkitCompassAccuracy: 40 }), null);
  assert.deepEqual(cameraPose({ alpha: null, beta: 85, gamma: 0, absolute: false, webkitCompassHeading: 226, webkitCompassAccuracy: 15 }), { kind: "heading", degrees: 226 });
});

test("camera cue follows the mapped segment and suppresses directions for stale, uncertain or off-route GPS", () => {
  const start = resolveWalkStop("bridge-north");
  const end = resolveWalkStop("bridge-south");
  assert.ok(start && end);
  const result = routeWalk({ kind: "waypoint", stop: start.stop }, end);
  assert.ok(result.ok);
  const { route } = result;
  const now = 30_000;
  const fix = { kind: "device", point: start.stop.point, accuracy: 5, at: now } satisfies Fix;
  const first = routeCue(route, fix, now);
  assert.ok(first.kind === "direction");
  assert.ok(first.degrees > 220 && first.degrees < 230);
  assert.equal(first.remaining, 55);

  const advanced = routeCue(route, { ...fix, point: pointAlong(route, 10) }, now);
  assert.ok(advanced.kind === "direction");
  assert.equal(advanced.remaining, 45);
  assert.deepEqual(routeCue(route, { ...fix, accuracy: 21 }, now), { kind: "location" });
  assert.deepEqual(routeCue(route, fix, now + 25_001), { kind: "location" });
  assert.deepEqual(routeCue(route, { ...fix, point: [fix.point[0], fix.point[1] + 30] }, now), { kind: "off-path" });
  assert.deepEqual(routeCue(route, { ...fix, point: end.stop.point }, now), { kind: "arrived" });
});

test("circular smoothing takes the short path across north and reacts to a deliberate turn", () => {
  assert.ok(Math.abs(smoothHeading(359, 1, 80) - 359.4) < 0.001);
  assert.ok(Math.abs(smoothHeading(1, 359, 80) - 0.6) < 0.001);
  assert.equal(smoothHeading(359, 179, 350), 179);
  assert.equal(cameraPose({ alpha: null, beta: 85, gamma: 0, absolute: false, webkitCompassHeading: 90 }), null);
});

test("AR arrow rotation takes the short arc and turn labels use hysteresis", () => {
  assert.equal(continuousArrowAngle(179, -179), 181);
  assert.equal(continuousArrowAngle(-179, 179), -181);
  assert.equal(guidanceDirection(20), "Walk straight");
  assert.equal(guidanceDirection(25), "Turn right");
  assert.equal(guidanceDirection(15, "Turn right"), "Turn right");
  assert.equal(guidanceDirection(10, "Turn right"), "Walk straight");
  assert.equal(guidanceDirection(-160), "Turn around");
  assert.equal(guidanceDirection(145, "Turn around"), "Turn around");
  assert.equal(guidanceDirection(-135, "Turn around"), "Turn left");
});

test("AR maneuver distance uses walking progress and withholds it for poor GPS or road previews", () => {
  const now = 30_000;
  const route: WalkRoute = { points: [[-479, 98], [-469, 98], [-469, 108]], metres: 20, usesBridge: false };
  const fix: Fix = { kind: "device", point: [-473, 98], accuracy: 4, at: now };
  assert.deepEqual(cameraWalkingProgress(route, fix, now), walkingProgress(route, fix, now));
  assert.equal(cameraWalkingProgress(route, fix, now)?.nextDistance, 4);
  assert.equal(cameraWalkingProgress(route, fix, now)?.remaining, 14);
  assert.equal(cameraWalkingProgress(route, { ...fix, accuracy: 30 }, now), null);
  assert.equal(cameraWalkingProgress({ ...route, roadPreview: true }, fix, now), null);
  assert.equal(cameraWalkingProgress(route, fix, now + 26_000), null);
});

test("a GPS fix advances to the next mapped segment without pointing through the corner", () => {
  const now = 30_000;
  const route: WalkRoute = { points: [[-479, 98], [-469, 98], [-469, 108]], metres: 20, usesBridge: false };
  const fix: Fix = { kind: "device", point: [-473, 98], accuracy: 4, at: now };
  assert.deepEqual(routeCue(route, fix, now), { kind: "direction", degrees: 90, remaining: 4 });
  assert.deepEqual(routeCue(route, { ...fix, point: [-469, 99] }, now), { kind: "direction", degrees: 0, remaining: 9 });
  assert.deepEqual(routeCue(route, { ...fix, point: [-469, 108], accuracy: 15 }, now), { kind: "location" });
});

test("a GPS start in the middle of the bridge keeps the partial crossing and avoids disconnected shortcuts", () => {
  const north = resolveWalkStop("bridge-north");
  const south = resolveWalkStop("bridge-south");
  const a1 = resolveWalkStop("A1");
  const d6 = resolveWalkStop("D6");
  assert.ok(north && south && a1 && d6);
  const now = 30_000;
  const point: EN = [(north.stop.point[0] + south.stop.point[0]) / 2, (north.stop.point[1] + south.stop.point[1]) / 2];
  const result = routeWalk({ kind: "position", fix: { kind: "device", point, accuracy: 4, at: now } }, south, now);
  assert.ok(result.ok);
  assert.equal(result.route.usesBridge, true);
  assert.ok(Math.abs(result.route.metres - 27.5) < 1);
  assert.deepEqual(routeWalk({ kind: "waypoint", stop: a1.stop }, d6), { ok: false, reason: "disconnected" });
});


test("walking steps count only the actual lake crossing as the bridge", () => {
  const from = resolveWalkStop("bridge-north");
  const to = resolveWalkStop("A1");
  assert.ok(from && to);
  const route = routeWalk({ kind: "waypoint", stop: from.stop }, to);
  assert.ok(route.ok);
  const steps = walkingSteps(route.route);
  assert.equal(steps[0], "Cross the lake footbridge for 55 m.");
  assert.match(steps[1], /^Continue for /);
});

test("the outdoor Guard House approach can preview existing roads without claiming pedestrian access", () => {
  const destination = resolveWalkStop("bridge-south")!;
  const now = 30_000;
  const fix: Fix = { kind: "device", point: [86, 272], accuracy: 8, at: now };
  assert.deepEqual(routeWalk({ kind: "position", fix }, destination, now), { ok: false, reason: "off_path" });
  const preview = routeWalk({ kind: "position", fix }, destination, now, true);
  assert.ok(preview.ok);
  assert.equal(preview.route.roadPreview, true);
  assert.ok(preview.route.metres > 400 && preview.route.metres < 420);
  const d6 = routeWalk({ kind: "position", fix }, resolveWalkStop("D6")!, now, true);
  assert.ok(d6.ok && d6.route.roadPreview && d6.route.metres < 220);
  assert.deepEqual(routeWalk({ kind: "position", fix: { ...fix, point: [93.3, 271.9] } }, destination, now, true), { ok: false, reason: "off_path" });
});

test("walking progress updates along the route with GPS accuracy too coarse for AR", () => {
  const now = 30_000;
  const route: WalkRoute = { points: [[-479, 98], [-469, 98], [-469, 108]], metres: 20, usesBridge: false };
  const fix: Fix = { kind: "device", point: [-473, 98], accuracy: 30, at: now };
  assert.deepEqual(walkingProgress(route, fix, now), { remaining: 14, nextDistance: 4, instruction: "Turn left", maneuverIndex: 1 });
  assert.deepEqual(walkingProgress(route, { ...fix, point: [-469, 103] }, now), { remaining: 5, nextDistance: 5, instruction: "Continue to the outdoor stop", maneuverIndex: 2 });
  assert.deepEqual(routeCue(route, fix, now), { kind: "location" });
  assert.equal(isOffWalkingRoute(route, { ...fix, point: [-469, 133] }), true);
  assert.equal(walkingProgress({ ...route, roadPreview: true }, fix, now), null);
  assert.equal(walkingProgress(route, fix, now + 26_000), null);
  assert.deepEqual(remainingWalkingPath(route, fix, now), [[-473, 98], [-469, 98], [-469, 108]]);
  assert.equal(remainingWalkingPath(route, fix, now + 26_000), undefined);
  assert.equal(remainingWalkingPath({ ...route, roadPreview: true }, fix, now), undefined);
});

test("walking course rejects stationary, inaccurate and noisy fixes", () => {
  const previous: Fix = { point: [0, 0], accuracy: 4, at: 1000, kind: "device" };
  const next: Fix = { ...previous, point: [10, 0], at: 9000 };
  assert.equal(walkingCourse(next, previous, null, null), 90);
  assert.equal(walkingCourse(next, previous, 180, 1.2), 180);
  assert.equal(walkingCourse(next, previous, 180, 0), undefined);
  assert.equal(walkingCourse({ ...next, accuracy: 30 }, previous, 180, 1.2), undefined);
  assert.equal(walkingCourse({ ...next, point: [1, 0] }, previous, null, null), undefined);
  assert.equal(walkingCourse({ ...next, at: 40_000 }, previous, null, null), undefined);
});

test("additional campus approaches connect through existing mapped paths without treating roads as walkable", () => {
  const a3 = resolveWalkStop("A3")!;
  const source = { kind: "waypoint", stop: a3.stop } as const;
  for (const id of ["B1", "D3", "D4", "LY1", "LY2", "LY4", "LY5"]) {
    const dest = resolveWalkStop(id);
    assert.ok(dest, id);
    const result = routeWalk(source, dest, 0);
    assert.ok(result.ok && !result.route.roadPreview, id);
    assert.deepEqual(result.route.points.at(-1), dest.stop.point, id);
  }
  for (const id of ["D1", "D2", "D5", "D6", "LY6", "LY7", "LY8", "LY9", "STATUE", "GATE"]) {
    const dest = resolveWalkStop(id);
    assert.ok(dest, id);
    assert.equal(routeWalk(source, dest, 0).ok, false, id);
    const preview = routeWalk(source, dest, 0, true);
    assert.ok(preview.ok && preview.route.roadPreview, id);
    const fix: Fix = { kind: "device", point: dest.stop.point, accuracy: 4, at: 0 };
    assert.equal(walkingProgress(preview.route, fix, 0), null, id);
    assert.deepEqual(routeCue(preview.route, fix, 0), { kind: "route" }, id);
  }
  assert.equal(resolveWalkStop("TRACK"), null);
  assert.equal(resolveWalkStop("COURTS"), null);
  assert.equal(resolveWalkStop("East Gate & Guard House")?.stop.roadOnly, true);
});

test("indoor campus positions and coarse campus GPS produce approximate routes without enabling AR or off-campus routing", () => {
  const now = 30_000;
  const a5 = resolveWalkStop("A5")!;
  for (const dorm of ["D2", "D3", "D4", "LY1"]) {
    const fix: Fix = { kind: "device", point: placeCenter(PLACE_BY_ID[dorm]), accuracy: 12, at: now };
    const approx = approximateRouteWalk(fix, a5, now);
    assert.ok(approx.ok, dorm);
    assert.ok(approx.route.points.length > 1, dorm);
    assert.ok(approx.route.approximateStart, dorm);
    assert.deepEqual(routeCue(approx.route, fix, now), { kind: "route" }, dorm);
    assert.equal(walkingProgress(approx.route, fix, now), null, dorm);
  }
  const coarseBridge = approximateRouteWalk(
    { kind: "device", point: resolveWalkStop("bridge-north")!.stop.point, accuracy: 65, at: now },
    resolveWalkStop("bridge-south")!,
    now,
  );
  assert.ok(coarseBridge.ok);
  assert.deepEqual(approximateRouteWalk({ kind: "device", point: [1000, 1000], accuracy: 10, at: now }, a5, now), { ok: false, reason: "fix" });
  assert.equal(resolveWalkStop("A block")?.stop.building, "A1");
  assert.equal(resolveWalkStop("Canteen")?.stop.building, "CANTEEN");
  assert.equal(resolveWalkStop("B1")?.stop.building, "B1");
});

test("spoken route stops resolve directory codes without guessing ambiguous or missing places", () => {
  for (const [value, building] of [["Block A3", "A3"], ["L Y 3", "LY3"], ["LY3 Cafeteria", "LY3"], ["library", "A3"], ["D6", "CANTEEN"], ["A3-601", "A3"]]) {
    assert.equal(resolveSpokenStop(value)?.stop.building, building, value);
  }
  for (const value of [null, {}, "", "LY", "cafeteria", "Unknown Square", "A3-99999"]) {
    assert.equal(resolveSpokenStop(value), null);
  }
});

test("Live accepts a single spoken building code and rejects uncertain endpoints", () => {
  for (const [building, names] of Object.entries({
    LY3: ["LY tree", "L Y tree cafeteria", "el why tree", "LY 3", "L Y three", "el why three", "L why 3", "LY三", "L.Y. 3", "L Y three cafeteria"],
    CANTEEN: ["V6", "V six", "vee six canteen", "D six", "dee six", "D六", "D-6", "D six canteen"],
    A3: ["A three", "block A 三", "ay three"],
    B1: ["V1", "V one", "vee one", "B one", "bee one", "B一"],
    LY9: ["L Y nine"],
    D4: ["D four"],
  })) {
    for (const name of names) assert.equal(resolveSpokenStop(name)?.stop.building, building, name);
  }
  for (const name of ["D1", "D one"] as const) assert.equal(resolveSpokenStop(name)?.stop.building, "D1", name);
  for (const name of ["tree", "V3", "V10", "V1 cafeteria", "V6 or V1", "why three", "LY ten", "A six", "B two", "D seven", "LY three D six", "A three 601", "D six cafeteria LY3", "be one", "A three cafeteria"]) {
    assert.equal(resolveSpokenStop(name), null, name);
  }
});
