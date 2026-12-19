import type { EN } from "./campus-geo.ts";

export type ConstructionZone = {
  id: string;
  label: string;
  title: string;
  summary: string;
  detour: string;
  source: string;
  /** Real-metre [east, north] polygon matching campus-geo and the 3D map projection. */
  ring: readonly EN[];
  /** Label anchor in real metres [east, north]. */
  center: EN;
  /** Blocked road approach markers [east, north, headingRad]. */
  barricades: readonly [number, number, number][];
};

/**
 * Ongoing campus construction and road block zones shown on both the 2D and 3D maps.
 * Coordinates use the same real-metre (east, north) frame as campus-geo.ts and map3d/geo.ts.
 */
export const CONSTRUCTION_ZONES: readonly ConstructionZone[] = [
  {
    id: "ne-d2-d6-parking",
    label: "Construction: road blocked",
    title: "D2 and D6 northeast parking construction",
    summary: "Construction works and a temporary road block close the northeast parking lanes beside Canteen D6 and Block D2.",
    detour: "Use the Canteen west approach or the walkway south of Block D2.",
    source: "Operation & Maintenance Department (demo Outlook notice)",
    ring: [
      [-14, 513],
      [14, 515],
      [46, 514],
      [66, 504],
      [88, 480],
      [101, 448],
      [96, 424],
      [82, 413],
      [64, 412],
      [44, 426],
      [14, 448],
      [-8, 466],
      [-16, 490],
    ],
    center: [44, 468],
    barricades: [
      [8, 468, -0.75],
      [64, 413, 0.55],
      [-12, 504, 1.35],
    ],
  },
];
