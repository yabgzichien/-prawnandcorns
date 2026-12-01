"use client";

import { centroid, levelOutline, type Interior, type Pt, type Space, type WallStyle } from "@/lib/data/interiors";
import { FLOOR, SELECTED } from "./colors";
import { labelText } from "./labels";
import { furnish } from "./layout";

function planLabel(space: Space) {
  if (space.id === "D6-G-store") return "3E";
  if (space.id === "D6-2-passage") return "Passage";
  if (space.id === "D6-2-stall-7") return "Restaurant";
  if (space.id.startsWith("D6-2-stall-")) return space.name.replace("Stall ", "");
  return labelText(space);
}

const RUN_COLOR: Record<WallStyle, string> = {
  wall: "#525c55",
  brick: "#a85a40",
  noticeboard: "#31543b",
  "building-sign": "#26364c",
  "lift-metal": "#8999a2",
  "lift-trim": "#4d565c",
  "men-sign": "#26364c",
  "women-sign": "#26364c",
  glass: "#4c96ad",
  redFascia: "#c8372d",
  signboard: "#d9a226",
  planter: "#4f8a42",
};

/**
 * A flat plan of one floor: the fallback where WebGL is missing, and the "Plan" view. The room list beside it is the
 * keyboard and screen reader route; this drawing is a picture with tap targets.
 */
export function FloorPlan2D({ interior, level, selected, onSelect, dark }: { interior: Interior; level: number; selected: string | null; onSelect: (id: string) => void; dark: boolean }) {
  const lv = interior.levels[level];
  const outline = levelOutline(interior, level);
  const xs = outline.map((p) => p[0]);
  const zs = outline.map((p) => p[1]);
  const pad = 4;
  const [x0, x1, z0, z1] = [Math.min(...xs) - pad, Math.max(...xs) + pad, Math.min(...zs) - pad, Math.max(...zs) + pad + 3];
  const path = (pts: Pt[], holes: Pt[][] = []) =>
    [pts, ...holes].map((ring) => `M${ring.map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`).join("L")}Z`).join(" ");
  const ink = dark ? "#e8efe6" : "#1d2a22";
  // a traced floor gives its rooms short labels that fit, so they can all be shown
  const crowded = !lv.footprint && !lv.spaces.some((s) => s.label) && lv.spaces.filter((s) => s.walled).length > 16;
  return (
    <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} className="h-full w-full" role="img" aria-label={`Floor plan of ${interior.name}, ${lv.label}`}>
      <path d={path(outline, lv.holes)} fill={lv.floorStyle === "striped" ? "url(#d6-gray-tiles)" : dark ? "#26302a" : "#ddd6c8"} fillRule="evenodd" stroke={ink} strokeOpacity={0.35} strokeWidth={0.4} />
      {lv.floorStyle === "striped" && (
        <defs>
          <pattern id="d6-gray-tiles" width="5.2" height="5.2" patternUnits="userSpaceOnUse" patternTransform="rotate(0)">
            <rect width="5.2" height="5.2" fill={dark ? "#353b3e" : "#d9dcdf"} />
            <rect width="1.7" height="5.2" fill={dark ? "#292e32" : "#aeb4b9"} />
            <path d="M0 0H5.2M0 5.2H5.2" stroke={dark ? "#454b4e" : "#c5c9cc"} strokeWidth="0.08" />
          </pattern>
        </defs>
      )}
      {lv.spaces.map((s) => (
        <path
          key={s.id}
          d={path(s.shape, s.holes)}
          fillRule="evenodd"
          fill={s.id === selected ? SELECTED : (s.furniture === "dining-loose" || s.furniture === "dining-benches") && lv.floorStyle === "striped" ? "url(#d6-gray-tiles)" : FLOOR[s.kind]}
          fillOpacity={dark && s.id !== selected ? 0.55 : 1}
          stroke={ink}
          strokeOpacity={s.walled ? 0.7 : 0.15}
          strokeWidth={s.walled ? 0.22 : 0.1}
          onClick={() => onSelect(s.id)}
          style={{ cursor: "pointer" }}
        />
      ))}
      {(lv.wallRuns ?? []).filter(r => !r.y).map((r, i) => (
        <line
          key={`wr-${i}`}
          x1={r.a[0]}
          y1={r.a[1]}
          x2={r.b[0]}
          y2={r.b[1]}
          stroke={RUN_COLOR[r.style]}
          strokeWidth={r.style === "planter" ? 0.85 : r.style === "glass" ? 0.28 : 0.4}
          strokeLinecap="round"
          strokeOpacity={r.style === "glass" ? 0.85 : 0.92}
        />
      ))}
      {[...(lv.perimeterColumns ?? []), ...(lv.facadeColumns ?? [])].map(([x, z]) => (
        <circle key={`${x},${z}`} cx={x} cy={z} r={0.48} fill={ink} opacity={0.65} pointerEvents="none" />
      ))}
      {lv.spaces.filter((s) => s.furniture === "dining-loose" || s.furniture === "dining-benches").flatMap((space) =>
        furnish(space).filter((piece) => (["woodTable", "lightTable", "column"].includes(piece.part) || (piece.part === "bench" && piece.y === 0.42) || (piece.part === "darkWoodChair" && piece.y === 0.43))).map((piece, i) => {
          const isColumn = piece.part === "column";
          const fill = isColumn ? "#f7f7f4" : piece.part === "lightTable" ? "#e6dcc5" : piece.part === "bench" ? "#cf573c" : piece.part === "woodTable" ? "#806347" : "#493a31";
          if (isColumn) return <circle key={`${space.id}-column-${i}`} cx={piece.x} cy={piece.z} r={piece.w / 2} fill={fill} stroke={ink} strokeWidth="0.08" pointerEvents="none" />;
          return <rect key={`${space.id}-${piece.part}-${i}`} x={piece.x - piece.w / 2} y={piece.z - piece.d / 2} width={piece.w} height={piece.d} rx={piece.part === "woodTable" ? 0.12 : 0.04} fill={fill} opacity={piece.part === "woodTable" ? 0.96 : 0.9} pointerEvents="none" />;
        }),
      )}
      {lv.spaces
        .filter((s) =>
          !s.minor &&
          s.kind !== "corridor" &&
          (!crowded || !s.walled || s.id === selected),
        )
        .map((s) => {
          const [x, z] = centroid(s.shape);
          const labelZ = s.id === "D6-2-passage" ? -23.9 : s.id === "D6-G-restrooms" ? Math.max(...s.shape.map(([, localZ]) => localZ)) + 0.9 : z;
          const label = planLabel(s);
          return (
            <text key={s.id} x={x} y={labelZ} textAnchor="middle" dominantBaseline="middle" fontSize={s.id === "D6-G-men" || s.id === "D6-G-women" ? 0.66 : lv.spaces.some((s) => s.label) ? 1.3 : s.walled ? 1.5 : 1.3} fontWeight={s.walled ? 700 : 500} fill={ink} style={{ pointerEvents: "none" }}>
              {label}
            </text>
          );
        })}
      <text x={0} y={Math.max(...zs) + 3.2} textAnchor="middle" fontSize={1.4} fontWeight={700} fill={ink} opacity={0.7}>
        FRONT
      </text>
    </svg>
  );
}
