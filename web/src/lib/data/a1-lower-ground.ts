import { rect, type Level } from "./interiors.ts";

/**
 * Block A1's lower ground floor, underground. It holds SIPP, the Simulation Integrated Process Plant, drawn as one
 * plain box: the team asked for no interior detail, and its size and position on the floor are not measured.
 */
export const a1LowerGround = (): Level => ({
  id: "LG",
  label: "Lower Ground",
  short: "LG",
  title: "Simulation Integrated Process Plant",
  holes: [],
  note: "Underground. SIPP is shown as a simple block: its exact size and position are not confirmed.",
  spaces: [
    {
      id: "SIPP",
      code: "SIPP",
      name: "Simulation Integrated Process Plant",
      kind: "lab",
      shape: rect(-12, -8, 12, 8),
      walled: true,
      door: [0, 8],
      furniture: "none",
    },
  ],
});
