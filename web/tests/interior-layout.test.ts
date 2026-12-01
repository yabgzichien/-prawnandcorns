import assert from "node:assert/strict";
import test from "node:test";
import { DOOR_W, furnish, perimeterColumns, roomWalls, stairSteps, WALL_H } from "../src/components/inside/layout.ts";
import { findSpace, INTERIOR_BY_PLACE, INTERIORS, edgeDistance, inside, polygonArea, type Space } from "../src/lib/data/interiors.ts";

const room = (code: string, place?: string): Space => findSpace(code, place)!.space;
const length = (w: { a: [number, number]; b: [number, number] }) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const perimeter = (s: Space) => s.shape.reduce((sum, p, i) => sum + Math.hypot(s.shape[(i + 1) % s.shape.length][0] - p[0], s.shape[(i + 1) % s.shape.length][1] - p[1]), 0);

test("a classroom's walls run round it with one door gap", () => {
  const g05 = room("A4-G05");
  const walls = roomWalls(g05);
  assert.equal(walls.length, g05.shape.length + 1, "the door edge is split in two");
  const built = walls.reduce((sum, w) => sum + length(w), 0);
  assert.ok(Math.abs(perimeter(g05) - built - DOOR_W) < 0.5, `about ${DOOR_W} m left open (built ${built.toFixed(1)} of ${perimeter(g05).toFixed(1)} m)`);
  assert.ok(walls.every((w) => w.h === WALL_H));
});

test("an open study room has no wall on its door side, and open areas have none at all", () => {
  const s221 = room("S221", "A3");
  assert.ok(s221.openFront);
  assert.equal(roomWalls(s221).length, s221.shape.length - 1);
  const courtyard = INTERIORS.find((i) => i.place === "A5")!.levels[1].spaces.find((s) => s.kind === "porch")!;
  assert.deepEqual(roomWalls(courtyard), []);
});

test("furniture stays inside its room, and every classroom gets desks", () => {
  for (const interior of INTERIORS) {
    for (const level of interior.levels) {
      for (const space of level.spaces) {
        const pieces = furnish(space);
        if (space.kind === "classroom") assert.ok(pieces.some((p) => p.part === "desk"), `${space.id} has desks`);
        for (const p of pieces) assert.ok(inside(space.shape, [p.x, p.z], 0.05), `${interior.place} ${space.id}: ${p.part} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      }
    }
  }
});

test("stairs climb to the next floor", () => {
  const stairs = INTERIORS.flatMap((i) => i.levels.flatMap((l) => l.spaces)).find((s) => s.kind === "stairs")!;
  const steps = stairSteps(stairs);
  assert.ok(steps.length >= 4);
  assert.ok(Math.abs(steps.at(-1)!.h - WALL_H) < 1e-9);
  assert.ok(steps.every((s, i) => i === 0 || s.h > steps[i - 1].h));
});

test("D6 floor furnishings match GF joined rows, 1F orange benches, and 2F loose dining furniture", () => {
  const d6 = INTERIOR_BY_PLACE.CANTEEN;
  const gfLevel = d6.levels[0];
  const dining = gfLevel.spaces.find((s) => s.id === "D6-G-dining")!;
  const gf = furnish(dining);
  const dishReturn = gfLevel.spaces.find((s) => s.id === "D6-G-dish-return")!;
  const diningFront = Math.max(...dining.shape.map(([, z]) => z));
  assert.equal(diningFront, Math.min(...dishReturn.shape.map(([, z]) => z)));
  assert.ok(inside(dishReturn.shape, [-8, 20.5]) && inside(dishReturn.shape, [8, 20.5]));
  const atm = gfLevel.spaces.find((s) => s.id === "D6-G-atm")!;
  assert.ok(atm.shape.every((point) => inside(dining.shape, point)));
  assert.ok(furnish(atm).some((p) => p.part === "atmScreen" && p.x > 13 && p.z > 13));
  assert.ok(furnish(dishReturn).some((p) => p.part === "countertop"));
  assert.ok(gf.filter((p) => p.part === "lightTable" || p.part === "woodChair").every((p) => !inside(dishReturn.shape, [p.x, p.z])));
  const facade = gfLevel.facadeColumns!;
  assert.equal(facade.length, 6);
  const [west, east] = [facade.slice(0, 3), facade.slice(3)];
  assert.deepEqual(east, west.map(([x, z]) => [-x, z]));
  const frontHedges = gfLevel.wallRuns!.filter(r => r.style === "planter" && Math.max(r.a[1], r.b[1]) >= -1);
  assert.equal(frontHedges.length, 4, "two paired side hedges per side, no extra front hedges");
  for (const hedge of frontHedges) {
    assert.ok(Math.max(hedge.a[1], hedge.b[1]) <= 17.1);
    assert.ok(frontHedges.some(other => other.a[0] === -hedge.a[0] && other.a[1] === hedge.a[1] &&
      other.b[0] === -hedge.b[0] && other.b[1] === hedge.b[1]));
    assert.ok([hedge.a, hedge.b].every(p => inside(d6.footprint,p) && edgeDistance(d6.footprint,p) > 0.56));
  }
  const columns = [...facade, ...gfLevel.perimeterColumns!];
  for (const column of columns) {
    assert.ok(inside(d6.footprint, column) && edgeDistance(d6.footprint, column) >= 0.48);
    for (const hedge of gfLevel.wallRuns!.filter(r => r.style === "planter")) {
      assert.ok(edgeDistance([hedge.a, hedge.b], column) >= 1.39);
    }
  }
  const runs = gfLevel.wallRuns!;
  const corridor = gfLevel.spaces.find(s => s.id === "D6-G-restrooms")!;
  const men = gfLevel.spaces.find(s => s.id === "D6-G-men")!;
  const women = gfLevel.spaces.find(s => s.id === "D6-G-women")!;
  assert.equal(men.shape.length, 4);
  assert.equal(women.shape.length, 4);
  assert.ok(Math.abs(polygonArea(men.shape) - polygonArea(women.shape)) < 1e-9);
  assert.ok(runs.some(r => r.style === "brick" && r.a[0] === -17.5 && r.b[0] === -17.5 &&
    r.a[1] === -11.6 && r.b[1] === -16.5));
  for (let z = -11.5; z >= -15.85; z -= 0.25) {
    const point: [number, number] = [-18.35, z];
    assert.ok(columns.every(([x, cz]) => Math.hypot(x - point[0], cz - point[1]) > 0.9));
    assert.ok(runs.filter(r => !r.y).every(r => edgeDistance([r.a, r.b], point) > 0.6));
  }
  assert.deepEqual(furnish(corridor), []);
  for (const side of ["men-sign", "women-sign"]) {
    const sign = runs.find(r => r.style === side)!;
    assert.ok(sign.a[0] < -19 && length(sign) >= 1.24);
    const doorway: [number, number] = [sign.a[0], (sign.a[1] + sign.b[1]) / 2];
    assert.ok(runs.filter(r => !r.y).every(r => edgeDistance([r.a, r.b], doorway) > 0.59));
  }
  const liftDoors = runs.filter(r => r.style === "lift-metal" && !r.y);
  assert.equal(liftDoors.length, 2);
  assert.ok(liftDoors.every(r => r.a[1] === -15.5 && r.b[1] === -15.5));
  const stairs = gfLevel.spaces.filter((s) => s.kind === "stairs");
  assert.equal(stairs.length, 2);
  for (const stair of stairs) {
    const steps = stairSteps(stair);
    assert.ok(Math.abs(steps[0].h - WALL_H) < 1e-9);
    assert.ok(steps.at(-1)!.z > steps[0].z && steps.at(-1)!.h < steps[0].h);
  }
  const stalls = gfLevel.spaces.filter((s) => s.furniture === "serving-counter");
  const passages = gfLevel.spaces.filter((s) => s.kind === "corridor");
  assert.equal(passages.length, 2);
  assert.equal(stalls[1].shape[1][0], stalls[2].shape[0][0], "middle GF stalls share an edge");
  const firstFloorStalls = d6.levels[1].spaces.filter(s => s.furniture === "serving-counter");
  assert.equal(firstFloorStalls.length, 4);
  const kitchenPassages = d6.levels[1].spaces.filter(s => s.kind === "corridor");
  assert.equal(kitchenPassages.length, 2);
  for (const [i, passage] of kitchenPassages.entries()) {
    const left = firstFloorStalls[i * 2], right = firstFloorStalls[i * 2 + 1];
    assert.deepEqual(passage.shape[3], left.shape[2]);
    assert.deepEqual(passage.shape[2], right.shape[3]);
    assert.ok(passage.shape[1][0] > passage.shape[0][0]);
  }
  assert.deepEqual(firstFloorStalls[1].shape[2], firstFloorStalls[2].shape[3]);
  for (const [index, passage] of passages.entries()) {
    const i = index * 2;
    assert.equal(passage.shape[0][0], stalls[i].shape[1][0]);
    assert.equal(passage.shape[1][0], stalls[i + 1].shape[0][0]);
    assert.ok(passage.shape[1][0] - passage.shape[0][0] > 1);
  }
  const frontDoors = gfLevel.wallRuns!.filter((run) => run.style === "glass" && run.h === 2.3 && run.a[1] > 10);
  assert.equal(frontDoors.length, 2);
  assert.ok(frontDoors.every((run) => run.a[0] === run.b[0] && run.a[1] === 15.5));
  const frontGlass = gfLevel.wallRuns!.filter((run) => run.style === "glass" && run.a[1] === 21);
  assert.equal(frontGlass.length, 3);
  assert.equal(frontGlass.filter((run) => run.a[1] === run.b[1]).length, 1);
  assert.ok(gfLevel.wallRuns!.some((run) => run.style === "brick" && run.a[1] > 21));
  const guardDesk = gfLevel.spaces.find((s) => s.furniture === "guard-desk")!;
  assert.ok(furnish(guardDesk).some((p) => p.part === "darkChair"));
  assert.ok(frontDoors[0].a[0] * frontDoors[1].a[0] < 0);
  const gfOutdoor = furnish(gfLevel.spaces.find((s) => s.id === "D6-G-outdoor-seating")!);
  const gfSinkW = furnish(gfLevel.spaces.find((s) => s.id === "D6-G-sink-w")!);
  const gfSinkE = furnish(gfLevel.spaces.find((s) => s.id === "D6-G-sink-e")!);
  const f1 = furnish(d6.levels[1].spaces.find((s) => s.id === "D6-1-dining")!);
  const level2 = d6.levels[2];
  const dining2 = level2.spaces.find((s) => s.id === "D6-2-dining")!;
  const f2 = furnish(dining2);

  assert.ok(gf.some((p) => p.part === "woodChair") && gf.some((p) => p.part === "lightTable") && !gf.some((p) => p.part === "bench"));
  assert.ok(gf.some((p) => p.part === "woodChair" && (p.y ?? 0) > 0.7), "GF chairs have raised slatted backs");
  assert.ok(gf.some((p) => p.part === "steelFrame"), "GF seating includes metal frames");
  assert.ok(gf.some((p) => p.part === "fridge") && gf.some((p) => p.part === "column"));
  assert.ok(gf.filter((p) => p.part === "lightTable").every((p) => p.z >= -7.0), "GF keeps a clear north counter walkway");
  assert.ok(gfOutdoor.some((p) => p.part === "table") && gfOutdoor.some((p) => p.part === "darkChair"));
  assert.ok(gfSinkW.some((p) => p.part === "sink") && gfSinkE.some((p) => p.part === "sink"));
  assert.ok(perimeterColumns(d6.footprint).some((p) => p.part === "column"));
  const runStyles = new Set((gfLevel.wallRuns ?? []).map((r) => r.style));
  for (const style of ["brick", "glass", "redFascia", "signboard", "planter"] as const) {
    assert.ok(runStyles.has(style), `GF wallRuns includes ${style}`);
  }

  assert.ok(f1.some((p) => p.part === "bench") && !f1.some((p) => p.part === "chair" || p.part === "woodChair"));
  assert.ok(f1.some((p) => p.part === "column"), "D6 1F includes white round columns among tables");
  for (const p of f1.filter((x) => x.part === "lightTable" || x.part === "bench")) {
    assert.ok(Math.abs(p.x) >= 2.0, `1F table/bench at x=${p.x} keeps central aisle clear`);
  }

  const tableXs = f2.filter((p) => p.part === "woodTable").map((p) => p.x);
  assert.ok(Math.min(...tableXs) < -8 && Math.max(...tableXs) > 8, "2F seats reach both sides of the aisle");
  assert.ok(f1.some((p) => p.part === "bench" && (p.y ?? 0) > 0.45), "1F benches have raised backs");
  assert.ok(f2.some((p) => p.part === "woodTable"), "2F tables have dark wood-tone tops");
  assert.ok(f2.some((p) => p.part === "tableBase"), "2F tables have dark bases");
  assert.ok(f2.some((p) => p.part === "darkWoodChair"), "2F uses individual dark wood chairs");
  assert.ok(f2.some((p) => p.part === "column"), "2F has white round columns");
  const columns2 = f2.filter((p) => p.part === "column");
  const seatsAndTables2 = f2.filter((p) => ["woodTable", "darkWoodChair", "tableBase"].includes(p.part));
  for (const column of columns2) for (const seat of seatsAndTables2) {
    assert.ok(Math.hypot(column.x - seat.x, column.z - seat.z) > 0.55, "2F furniture clears the round columns");
  }
  assert.ok(f2.some((p) => p.part === "cassette"));
  assert.ok(f2.some((p) => p.part === "downlight"));
  assert.ok(f2.some((p) => p.part === "linearLight"));
  assert.equal(level2.floorStyle, "striped");
  assert.equal(level2.ceilingStyle, "flat-services");
  assert.equal(level2.wallRuns?.filter((r) => r.style === "signboard").length, 6, "one menu board over every adjacent stall");
  assert.ok((level2.wallRuns?.filter((r) => r.style === "glass").length ?? 0) >= 4, "2F has broad glazed perimeter walls");
  assert.ok(!f2.some((p) => p.part === "bench"), "2F does not reuse Level 1 orange benches");
});
