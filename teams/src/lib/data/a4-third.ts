import { box, cell, COL, ROW, room } from "./a-block-upper.ts";
import type { Level, Pt, Space } from "./interiors.ts";

/**
 * Block A4's Floor 3, as the team marked it up on the shared floor plan (December 2026): labs and numbered rooms in
 * place of most offices, and no inner offices. Same grid as the other A-block floors, so it lines up with them.
 * The toilets, stairs and lifts are kept from the shared layout. Sizes are approximate.
 */

type Side = "top" | "right" | "bottom" | "left";

/**
 * The back row is split in two: rooms at the back wall, then a short hallway as wide as the one between 301 and 302,
 * then rooms facing back onto it. The hallway opens through the gap between 310 and 307.
 */
const BACK = [ROW.top[0], 540] as const;
const FRONT_OF_BACK = [571, 628] as const;
const SIDE = { upper: [637, 806], lower: [810, 981] } as const;
const INNER_BOTTOM = [872, 981] as const;
const across = (x0: number, x1: number, row: readonly [number, number]) => box(x0, row[0], x1, row[1]);

function numbered(n: number, name: string, shape: Pt[], side: Side, kind: Space["kind"] = "lab"): Space {
  const code = `A4-3${String(n).padStart(2, "0")}`;
  return room(code, name, kind, shape, side, { code, furniture: kind === "lab" ? "desks" : kind === "office" ? "desk" : "none" });
}

/** `base` is the shared Floor 3; its toilets, stairs and lifts stay. */
export function a4Third(base: Level): Level {
  const kept = base.spaces.filter((s) => /-(toilets|stairs|stairs-lifts|lifts)$/.test(s.id));
  return {
    ...base,
    title: "Engineering labs",
    note: "From the fire evacuation plan posted in the block, with the rooms the team marked up. Simplified, and sizes are approximate.",
    spaces: [
      ...kept,
      // back row, at the back wall
      numbered(12, "Heat & Mass Transfer Lab 2", across(896, 1000, BACK), "bottom"),
      numbered(10, "CONNECT Lab", across(1004, 1090, BACK), "bottom"),
      numbered(7, "Unit Operations Lab 2", across(1144, 1288, ROW.top), "bottom"),
      numbered(6, "Unit Operations Lab 1", across(1292, 1433, ROW.top), "bottom"),
      // back row, in front: doors face the hallway behind them
      numbered(11, "Heat & Mass Transfer Lab 1", across(896, 1000, FRONT_OF_BACK), "top"),
      numbered(9, "Office", across(1004, 1045, FRONT_OF_BACK), "top", "office"),
      numbered(8, "CONNECT Lab", across(1049, 1090, FRONT_OF_BACK), "top"),
      // sides
      numbered(13, "Engineering Drawing Lab", cell(COL.west, SIDE.upper), "right"),
      numbered(14, "Physics Laboratory", cell(COL.west, SIDE.lower), "right"),
      numbered(5, "Reaction Engineering Lab", cell(COL.east, SIDE.upper), "left"),
      numbered(4, "Thermodynamics Lab", cell(COL.east, SIDE.lower), "left"),
      // middle, where the meeting room was
      numbered(1, "Process Control Lab", box(COL.c3[0], INNER_BOTTOM[0], 1275, INNER_BOTTOM[1]), "bottom"),
      // front row
      numbered(15, "CONNECT Lab", across(COL.west[0], 892, ROW.bottom), "top"),
      numbered(16, "Chemical Storage Room", across(896, 1020, ROW.bottom), "top", "service"),
      room("A4-3-office-front", "Office, front", "office", across(1024, 1092, ROW.bottom), "top", { furniture: "desk", label: "Office" }),
      numbered(2, "Fluid Mechanics Lab", across(1096, 1288, ROW.bottom), "top"),
      numbered(3, "CONNECT Lab", across(1292, 1433, ROW.bottom), "top"),
    ],
  };
}
