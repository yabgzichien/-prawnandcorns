import { centroid, edgeDistance, inside, type Pt, type Space } from "../../lib/data/interiors.ts";

/**
 * What the interior viewer draws in each space, worked out without three.js so it can be tested: wall runs with
 * their door gaps, and simple furniture (boxes and cylinders). Metres, in the building's frame.
 */

/** Wall height inside (cut away below the ceiling so you can see in), the outside walls' height, and thickness. */
export const WALL_H = 2.6;
export const OUTER_H = 1.1;
export const WALL_T = 0.12;
export const DOOR_W = 1.3;

export type Wall = { a: Pt; b: Pt; h: number; t: number; y?: number };

/** The inward unit normal of edge a->b of a convex outline (toward `c`, its middle). */
function inward(a: Pt, b: Pt, c: Pt): Pt {
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dz) || 1;
  let [nx, nz] = [-dz / len, dx / len];
  if ((c[0] - a[0]) * nx + (c[1] - a[1]) * nz < 0) [nx, nz] = [-nx, -nz];
  return [nx, nz];
}

/**
 * Each walled space's walls, set just inside its outline so two rooms side by side get one wall each (no flicker
 * where they meet). The door leaves a gap; an open-fronted room has no wall on its door side.
 */
export function roomWalls(space: Space): Wall[] {
  if (!space.walled) return [];
  const c = centroid(space.shape);
  const out: Wall[] = [];
  const n = space.shape.length;
  for (let i = 0; i < n; i++) {
    const a = space.shape[i];
    const b = space.shape[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    const [nx, nz] = inward(a, b, c);
    const off = WALL_T / 2;
    const A: Pt = [a[0] + nx * off, a[1] + nz * off];
    const B: Pt = [b[0] + nx * off, b[1] + nz * off];
    const doorHere = space.door && edgeDistance([a, b], space.door) < 0.05;
    if (doorHere && space.openFront) continue;
    if (doorHere && space.door) {
      const t = ((space.door[0] - a[0]) * (b[0] - a[0]) + (space.door[1] - a[1]) * (b[1] - a[1])) / (len * len);
      const g = Math.min(DOOR_W / 2 / len, 0.45);
      const at = (k: number): Pt => [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k];
      if (t - g > 0.02) out.push({ a: A, b: at(t - g), h: WALL_H, t: WALL_T });
      if (t + g < 0.98) out.push({ a: at(t + g), b: B, h: WALL_H, t: WALL_T });
      continue;
    }
    out.push({ a: A, b: B, h: WALL_H, t: WALL_T });
  }
  return out;
}

/** The building's outside walls, low enough to look over. */
export function outerWalls(footprint: Pt[]): Wall[] {
  const c = centroid(footprint);
  return footprint.map((a, i) => {
    const b = footprint[(i + 1) % footprint.length];
    const [nx, nz] = inward(a, b, c);
    return { a: [a[0] + nx * 0.15, a[1] + nz * 0.15] as Pt, b: [b[0] + nx * 0.15, b[1] + nz * 0.15] as Pt, h: OUTER_H, t: 0.3 };
  });
}

export type Part = "atmBody" | "atmScreen" | "desk" | "chair" | "woodChair" | "darkWoodChair" | "woodTable" | "tableBase" | "cassette" | "downlight" | "linearLight" | "steelFrame" | "counterBase" | "countertop" | "darkChair" | "bench" | "column" | "sink" | "fridge" | "shelf" | "counter" | "table" | "lightTable" | "round" | "pillar" | "seat" | "step";

/** A box (or, for "round", a cylinder `w` across) standing on the floor, `y` above it. */
export type Piece = { part: Part; x: number; z: number; w: number; d: number; h: number; y?: number; rot?: number };

/** Whether a w x d box at (x, z) sits inside the outline, at least `margin` from every edge and clear of holes. */
function fits(space: Space, x: number, z: number, w: number, d: number, margin: number): boolean {
  const corners: Pt[] = [
    [x - w / 2, z - d / 2],
    [x + w / 2, z - d / 2],
    [x + w / 2, z + d / 2],
    [x - w / 2, z + d / 2],
  ];
  for (const p of corners) {
    if (!inside(space.shape, p) || edgeDistance(space.shape, p) < margin) return false;
    for (const h of space.holes ?? []) if (inside(h, p, margin)) return false;
  }
  return true;
}

function bounds(p: Pt[]) {
  const xs = p.map((q) => q[0]);
  const zs = p.map((q) => q[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}

/** A grid of `cell` sized steps over the space, centred, keeping what fits. */
function grid(space: Space, sx: number, sz: number, w: number, d: number, margin: number, each: (x: number, z: number) => Piece[], max = 400): Piece[] {
  const b = bounds(space.shape);
  const nx = Math.max(1, Math.floor((b.x1 - b.x0) / sx));
  const nz = Math.max(1, Math.floor((b.z1 - b.z0) / sz));
  const ox = (b.x0 + b.x1) / 2 - ((nx - 1) * sx) / 2;
  const oz = (b.z0 + b.z1) / 2 - ((nz - 1) * sz) / 2;
  const out: Piece[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const [x, z] = [ox + i * sx, oz + j * sz];
      if (fits(space, x, z, w, d, margin)) out.push(...each(x, z));
      if (out.length > max) return out;
    }
  }
  return out;
}

/** The edge the door is on, as a direction along it and the inward normal. */
function doorEdge(space: Space): { along: Pt; inn: Pt; len: number } | null {
  if (!space.door) return null;
  const c = centroid(space.shape);
  for (let i = 0; i < space.shape.length; i++) {
    const a = space.shape[i];
    const b = space.shape[(i + 1) % space.shape.length];
    if (edgeDistance([a, b], space.door) < 0.05) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return { along: [(b[0] - a[0]) / len, (b[1] - a[1]) / len], inn: inward(a, b, c), len };
    }
  }
  return null;
}

/** Pale slats on a metal frame. The back faces away from the joined table. */
function diningChair(x: number, z: number, side: number): Piece[] {
  const back = z + side * 0.19;
  const pieces: Piece[] = [
    { part: "woodChair", x, z, w: 0.45, d: 0.43, h: 0.055, y: 0.42 },
  ];
  for (const y of [0.58, 0.68, 0.78]) {
    pieces.push({ part: "woodChair", x, z: back, w: 0.43, d: 0.04, h: 0.07, y });
  }
  for (const legX of [x - 0.18, x + 0.18]) {
    pieces.push(
      { part: "steelFrame", x: legX, z: back, w: 0.035, d: 0.035, h: 0.85 },
      { part: "steelFrame", x: legX, z: z - side * 0.18, w: 0.035, d: 0.035, h: 0.42 },
    );
  }
  return pieces;
}

// The coved ceilings on GF and 1F sit at WALL_H + 0.5.
function diningCeilingFixtures(space: Space): Piece[] {
  const ceiling = WALL_H + 0.5;
  return grid(space, 7.2, 6.6, 2.9, 1.1, 0.4, (x, z) => [
    { part: "cassette", x, z, w: 0.9, d: 0.9, h: 0.08, y: ceiling - 0.08 },
    ...[-1.35, 1.35].map((offset): Piece => ({
      part: "downlight", x: x + offset, z, w: 0.13, d: 0.13, h: 0.03, y: ceiling - 0.03,
    })),
  ]);
}

/** Furniture for one space. */
export function furnish(space: Space): Piece[] {
  const [cx, cz] = centroid(space.shape);
  switch (space.furniture) {
    case "desks":
      return grid(space, 1.9, 1.5, 1.3, 1.1, 0.8, (x, z) => [
        { part: "desk", x, z: z - 0.2, w: 1.2, d: 0.5, h: 0.75 },
        { part: "chair", x, z: z + 0.35, w: 0.45, d: 0.45, h: 0.45 },
      ]);
    case "desk":
      return [
        { part: "desk", x: cx, z: cz - 0.2, w: 1.2, d: 0.6, h: 0.75 },
        { part: "chair", x: cx - 0.3, z: cz + 0.4, w: 0.45, d: 0.45, h: 0.45 },
        { part: "chair", x: cx + 0.3, z: cz + 0.4, w: 0.45, d: 0.45, h: 0.45 },
      ];
    case "round":
      return [
        { part: "round", x: cx, z: cz, w: 1.3, d: 1.3, h: 0.75 },
        ...[0, 1, 2, 3].map((k): Piece => ({ part: "chair", x: cx + Math.cos((k * Math.PI) / 2) * 1.05, z: cz + Math.sin((k * Math.PI) / 2) * 1.05, w: 0.45, d: 0.45, h: 0.45 })),
      ];
    case "tables":
      return grid(space, 3.6, 3.2, 2.2, 2.2, 0.9, (x, z) => [
        { part: "table", x, z, w: 1.8, d: 0.9, h: 0.75 },
        { part: "chair", x: x - 0.45, z: z - 0.75, w: 0.45, d: 0.45, h: 0.45 },
        { part: "chair", x: x + 0.45, z: z - 0.75, w: 0.45, d: 0.45, h: 0.45 },
        { part: "chair", x: x - 0.45, z: z + 0.75, w: 0.45, d: 0.45, h: 0.45 },
        { part: "chair", x: x + 0.45, z: z + 0.75, w: 0.45, d: 0.45, h: 0.45 },
      ], 300);
    case "dining":
      return grid(space, 3.4, 2.9, 2.2, 2.0, 0.8, (x, z) => [
        { part: "table", x, z, w: 2.0, d: 0.85, h: 0.75 },
        { part: "chair", x: x - 0.5, z: z - 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "chair", x: x + 0.5, z: z - 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "chair", x: x - 0.5, z: z + 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "chair", x: x + 0.5, z: z + 0.7, w: 0.42, d: 0.42, h: 0.45 },
      ], 500);
    case "dining-wood":
      return grid(space, 3.4, 2.9, 2.2, 2.0, 0.8, (x, z) => [
        { part: "table", x, z, w: 2.0, d: 0.85, h: 0.75 },
        { part: "woodChair", x: x - 0.5, z: z - 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "woodChair", x: x + 0.5, z: z - 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "woodChair", x: x - 0.5, z: z + 0.7, w: 0.42, d: 0.42, h: 0.45 },
        { part: "woodChair", x: x + 0.5, z: z + 0.7, w: 0.42, d: 0.42, h: 0.45 },
      ], 500);
    case "dining-loose": {
      const columns: Pt[] = [[-12, -7], [0, -7], [12, -7], [-12, 8], [0, 8], [12, 8]];
      const furniture = grid(space, 3.9, 3.35, 2.8, 2.55, 0.7, (x, z) => {
        if (Math.abs(x) < 1.8 || columns.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.75)) return [];
        return [
          { part: "woodTable", x, z, w: 2.15, d: 0.95, h: 0.08, y: 0.72 },
          { part: "tableBase", x, z, w: 0.16, d: 0.16, h: 0.66, y: 0.06 },
          { part: "tableBase", x, z, w: 0.72, d: 0.58, h: 0.045, y: 0.02 },
          ...[-0.58, 0.58].flatMap((seatX) => [-0.82, 0.82].flatMap((side) => {
            const sx = x + seatX;
            const sz = z + side;
            const backZ = sz + Math.sign(side) * 0.2;
            return [
              { part: "darkWoodChair" as const, x: sx, z: sz, w: 0.43, d: 0.43, h: 0.055, y: 0.43 },
              { part: "darkWoodChair" as const, x: sx, z: backZ, w: 0.43, d: 0.045, h: 0.40, y: 0.485 },
              { part: "steelFrame" as const, x: sx - 0.16, z: sz, w: 0.035, d: 0.035, h: 0.44 },
              { part: "steelFrame" as const, x: sx + 0.16, z: sz, w: 0.035, d: 0.035, h: 0.44 },
            ];
          })),
        ];
      }, Infinity);
      for (const [x, z] of columns) {
        if (inside(space.shape, [x, z])) furniture.push({ part: "column", x, z, w: 0.72, d: 0.72, h: WALL_H + 0.8 });
      }
      const bounds2 = bounds(space.shape);
      const fixtureGrid = (sx: number, sz: number, w: number, d: number, h: number, part: Part, y: number) => {
        const nx = Math.max(1, Math.floor((bounds2.x1 - bounds2.x0) / sx));
        const nz = Math.max(1, Math.floor((bounds2.z1 - bounds2.z0) / sz));
        const ox = (bounds2.x0 + bounds2.x1) / 2 - ((nx - 1) * sx) / 2;
        const oz = (bounds2.z0 + bounds2.z1) / 2 - ((nz - 1) * sz) / 2;
        const pieces: Piece[] = [];
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const x = ox + i * sx, z = oz + j * sz;
          if (inside(space.shape, [x, z])) pieces.push({ part, x, z, w, d, h, y });
        }
        return pieces;
      };
      furniture.push(
        ...fixtureGrid(9, 8, 0.9, 0.9, 0.12, "cassette", 3.24),
        ...fixtureGrid(3.3, 3.0, 0.22, 0.22, 0.04, "downlight", 3.34),
        ...fixtureGrid(12, 10, 8, 0.12, 0.06, "linearLight", 3.3),
      );
      return furniture;
    }
    case "dining-benches": {
      const b = bounds(space.shape);
      const sz = 3.0;
      const nz = Math.max(1, Math.floor((b.z1 - b.z0) / sz));
      const oz = (b.z0 + b.z1) / 2 - ((nz - 1) * sz) / 2;
      const cols = [-11.4, -7.6, -3.8, 3.8, 7.6, 11.4];
      const out: Piece[] = [];
      for (const x of cols) {
        for (let j = 0; j < nz; j++) {
          const z = oz + j * sz;
          if (!fits(space, x, z, 2.2, 2.0, 0.8)) continue;
          out.push({ part: "lightTable", x, z, w: 2.15, d: 0.82, h: 0.06, y: 0.70 });
          for (const side of [-1, 1]) {
            const seatZ = z + side * 0.68;
            out.push(
              { part: "bench", x, z: seatZ, w: 2.05, d: 0.36, h: 0.055, y: 0.42 },
              { part: "bench", x, z: seatZ + side * 0.17, w: 2.05, d: 0.055, h: 0.30, y: 0.49 },
            );
            for (const legX of [x - 0.75, x + 0.75]) {
              out.push(
                { part: "steelFrame", x: legX, z: seatZ, w: 0.085, d: 0.12, h: 0.42 },
                { part: "steelFrame", x: legX, z: z + side * 0.25, w: 0.085, d: 0.085, h: 0.70 },
              );
            }
          }
        }
      }
      const colX = [-9.5, -5.7, 5.7, 9.5];
      const colZ = [oz + 0.5 * sz, oz + 2.5 * sz, oz + 4.5 * sz, oz + 6.5 * sz];
      for (const x of colX) {
        for (const z of colZ) {
          if (fits(space, x, z, 0.8, 0.8, 1.2)) {
            out.push({ part: "column", x, z, w: 0.65, d: 0.65, h: WALL_H + 0.6 });
          }
        }
      }
      return out.concat(diningCeilingFixtures(space));
    }
    case "dining-rows": {
      const out: Piece[] = [];
      for (const [fx, fz] of [[-16.6, -13.2], [-15.6, -13.2], [-14.6, -13.2], [-13.6, -13.2]] as const) {
        if (fits(space, fx, fz, 0.85, 0.75, 0.15)) out.push({ part: "fridge", x: fx, z: fz, w: 0.85, d: 0.75, h: 2.0 });
      }
      const rows = [-6.2, -3.0, 0.2, 3.4, 6.6, 9.8, 13.0, 16.2, 19.4, 22.6];
      const cols = [-14.2, -11.8, -9.4, -7.0, -4.6, 1.2, 3.6, 6.0, 8.4, 10.8];
      for (const z of rows) {
        for (const x of cols) {
          if (!fits(space, x, z, 2.4, 1.9, 0.65)) continue;
          out.push(
            { part: "lightTable", x, z, w: 2.395, d: 0.85, h: 0.065, y: 0.70 },
            { part: "steelFrame", x, z, w: 0.34, d: 0.34, h: 0.70 },
            { part: "steelFrame", x, z, w: 0.72, d: 0.58, h: 0.045 },
            ...diningChair(x - 0.6, z - 0.68, -1),
            ...diningChair(x + 0.6, z - 0.68, -1),
            ...diningChair(x - 0.6, z + 0.68, 1),
            ...diningChair(x + 0.6, z + 0.68, 1),
          );
        }
      }
      const interiorCols: Pt[] = [
        [-7.4, -13.2], [-0.9, -13.2], [5.6, -13.2],
        [-1.7, -1.4], [-1.7, 8.2], [-1.7, 17.8], [-9.4, 11.4], [6.0, 11.4],
        [-13.4, 20.5], [-4.8, 25.3], [4.2, 23.0], [10.8, 16.8],
      ];
      for (const [x, z] of interiorCols) {
        if (inside(space.shape, [x, z])) out.push({ part: "column", x, z, w: 0.68, d: 0.68, h: WALL_H + 0.5 });
      }
      return out.concat(diningCeilingFixtures(space));
    }
    case "cafe-outdoor":
      return grid(space, 3.2, 2.0, 1.85, 1.85, 0.2, (x, z) => [
        { part: "table", x, z, w: 0.95, d: 0.95, h: 0.75 },
        { part: "darkChair", x: x - 0.72, z, w: 0.4, d: 0.4, h: 0.45 },
        { part: "darkChair", x: x + 0.72, z, w: 0.4, d: 0.4, h: 0.45 },
        { part: "darkChair", x, z: z - 0.72, w: 0.4, d: 0.4, h: 0.45 },
        { part: "darkChair", x, z: z + 0.72, w: 0.4, d: 0.4, h: 0.45 },
      ], 30);
    case "sink": {
      const b = bounds(space.shape);
      const run = b.z1 - b.z0;
      const out: Piece[] = [{ part: "sink", x: cx, z: cz, w: 0.75, d: Math.max(1.2, run - 1.2), h: 0.85 }];
      const tapX = cx < 0 ? cx + 0.25 : cx - 0.25;
      for (let z = b.z0 + 1.0; z <= b.z1 - 1.0; z += 1.1) {
        if (inside(space.shape, [tapX, z])) out.push({ part: "sink", x: tapX, z, w: 0.16, d: 0.16, h: 0.3, y: 0.85 });
      }
      return out;
    }
    case "guard-desk":
      return [
        { part: "lightTable", x: cx, z: cz + 0.35, w: 1.55, d: 0.68, h: 0.07, y: 0.72 },
        { part: "steelFrame", x: cx - 0.61, z: cz + 0.35, w: 0.09, d: 0.55, h: 0.72 },
        { part: "steelFrame", x: cx + 0.61, z: cz + 0.35, w: 0.09, d: 0.55, h: 0.72 },
        { part: "darkChair", x: cx, z: cz - 0.35, w: 0.46, d: 0.45, h: 0.45 },
        { part: "darkChair", x: cx, z: cz - 0.54, w: 0.46, d: 0.09, h: 0.51, y: 0.45 },
      ];
    case "atm":
      return [
        { part: "atmBody", x: cx, z: cz, w: 0.82, d: 0.62, h: 1.55 },
        { part: "countertop", x: cx, z: cz - 0.27, w: 0.72, d: 0.2, h: 0.07, y: 0.99 },
        { part: "atmScreen", x: cx, z: cz - 0.319, w: 0.49, d: 0.03, h: 0.28, y: 1.11 },
        { part: "countertop", x: cx, z: cz - 0.322, w: 0.35, d: 0.034, h: 0.055, y: 0.83 },
      ];
    case "dish-return":
      return [-5, -3, -1, 1, 3, 5]
        .filter(offset => fits(space, cx + offset, cz + 1.55, 1.8, 0.78, 0.05))
        .flatMap((offset): Piece[] => [
        { part: "steelFrame", x: cx + offset, z: cz + 1.55, w: 1.8, d: 0.72, h: 0.12, y: 0.12 },
        { part: "steelFrame", x: cx + offset, z: cz + 1.55, w: 1.8, d: 0.72, h: 0.12, y: 0.48 },
        { part: "countertop", x: cx + offset, z: cz + 1.55, w: 1.8, d: 0.78, h: 0.08, y: 0.92 },
        { part: "steelFrame", x: cx + offset - 0.86, z: cz + 1.55, w: 0.08, d: 0.72, h: 0.92 },
        { part: "steelFrame", x: cx + offset + 0.86, z: cz + 1.55, w: 0.08, d: 0.72, h: 0.92 },
      ]);
    case "shelves":
      return grid(space, 4.6, 2.2, 4.2, 0.5, 0.7, (x, z) => [{ part: "shelf", x, z, w: 4.0, d: 0.45, h: 2.0 }], 200);
    case "seats":
      return grid(space, 0.62, 1.0, 0.5, 0.5, 1.2, (x, z) => [{ part: "seat", x, z, w: 0.5, d: 0.5, h: 0.85 }], 300);
    case "pillars":
      return grid(space, 7.5, 7.5, 0.7, 0.7, 1.5, (x, z) => [{ part: "pillar", x, z, w: 0.7, d: 0.7, h: WALL_H + 0.8 }]);
    case "serving-counter":
    case "counter": {
      const e = doorEdge(space);
      if (!e || !space.door) return [{ part: "counter", x: cx, z: cz, w: 2.4, d: 0.6, h: 1.05 }];
      const len = Math.min(e.len * 0.75, 6);
      const rot = -Math.atan2(e.along[1], e.along[0]);
      const at = (k: number): [number, number] => [space.door![0] + e.inn[0] * k, space.door![1] + e.inn[1] * k];
      // the counter just inside the open front, a shelf along the back wall (twice the door-to-middle depth in)
      const depth = 2 * ((cx - space.door[0]) * e.inn[0] + (cz - space.door[1]) * e.inn[1]);
      const [fx, fz] = at(0.9);
      const [bx, bz] = at(Math.max(1.8, depth - 0.6));
      if (space.furniture === "serving-counter") {
        const width = e.len - 0.35;
        return [
          { part: "counterBase", x: fx, z: fz, w: width, d: 0.84, h: 0.94, rot },
          { part: "countertop", x: fx, z: fz, w: width + 0.08, d: 0.96, h: 0.08, y: 0.94, rot },
          { part: "steelFrame", x: bx, z: bz, w: width - 0.6, d: 0.64, h: 0.88, rot },
        ];
      }
      return [
        { part: "counter", x: fx, z: fz, w: len, d: 0.6, h: 1.05, rot },
        { part: "shelf", x: bx, z: bz, w: len * 0.9, d: 0.45, h: 1.8, rot },
      ];
    }
    default:
      return [];
  }
}

/** Steps up a stairway, along its longer side, as solid blocks. */
export function stairSteps(space: Space): Piece[] {
  const b = bounds(space.shape);
  const [w, d] = [b.x1 - b.x0, b.z1 - b.z0];
  const alongX = w > d;
  const run = alongX ? w : d;
  const n = Math.max(4, Math.floor(run / 0.32));
  const step = run / n;
  const rise = WALL_H / n;
  return Array.from({ length: n }, (_, k): Piece => {
    const h = rise * (space.reverseStairs ? n - k : k + 1);
    return alongX
      ? { part: "step", x: b.x0 + step * (k + 0.5), z: (b.z0 + b.z1) / 2, w: step, d: d - 0.2, h }
      : { part: "step", x: (b.x0 + b.x1) / 2, z: b.z0 + step * (k + 0.5), w: w - 0.2, d: step, h };
  });
}

/** Posts round an opening in the floor (a courtyard, an atrium), as a railing. */
export function railing(hole: Pt[]): Wall[] {
  return hole.map((a, i) => ({ a, b: hole[(i + 1) % hole.length], h: 1.05, t: 0.06 }));
}

/** Tall white round columns around an open-colonnade floor perimeter. */
export function perimeterColumns(footprint: Pt[]): Piece[] {
  const [cx, cz] = centroid(footprint);
  const inset = (p: Pt): Pt => {
    const dx = p[0] - cx;
    const dz = p[1] - cz;
    const len = Math.hypot(dx, dz) || 1;
    const k = Math.max(0.5, (len - 1.4) / len);
    return [cx + dx * k, cz + dz * k];
  };
  const ring = footprint.map(inset);
  const out: Piece[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    out.push({ part: "column", x: a[0], z: a[1], w: 0.72, d: 0.72, h: WALL_H + 0.8 });
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 14) {
      out.push({ part: "column", x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: 0.72, d: 0.72, h: WALL_H + 0.8 });
    }
  }
  return out;
}
