"use client";

import { centroid, levelOutline, type Interior, type Pt, type WallStyle } from "@/lib/data/interiors";
import { FLOOR, SELECTED } from "./colors";
import { labelText } from "./labels";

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
      <path d={path(outline, lv.holes)} fill={dark ? "#26302a" : "#ddd6c8"} fillRule="evenodd" stroke={ink} strokeOpacity={0.35} strokeWidth={0.4} />
      {lv.spaces.map((s) => (
        <path
          key={s.id}
          d={path(s.shape, s.holes)}
          fillRule="evenodd"
          fill={s.id === selected ? SELECTED : FLOOR[s.kind]}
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
      {lv.spaces
        .filter((s) => !s.minor && s.kind !== "corridor" && (!crowded || !s.walled || s.id === selected))
        .map((s) => {
          const [x, z] = centroid(s.shape);
          const labelZ = s.id === "D6-G-restrooms" ? Math.max(...s.shape.map(([, localZ]) => localZ)) + 0.9 : z;
          const label = s.id === "D6-G-store" ? "3E" : labelText(s);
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
