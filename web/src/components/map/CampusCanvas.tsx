"use client";

import type { MapWalk } from "@/lib/navigation/route";
import { animate, useMotionValue, useMotionValueEvent, useReducedMotion, type MotionValue, type AnimationPlaybackControls } from "motion/react";
import { forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BOUNDS, CAMPUS_BOUNDARY, GEO, type EN } from "@/lib/data/campus-geo";
import { CONSTRUCTION_ZONES } from "@/lib/data/construction";
import { PLACE_BY_ID, PLACES, footprintOf, placeCenter, placeRadius, type Place, type PlaceKind } from "@/lib/data/campus";
import { LAKE_FOOTBRIDGE } from "@/lib/campus-trip";
import { SHADOW_PER_M, courtMarkings, courtyardRoof, heightOf, hipRoof, niceScale, pitchStripes, roofKindOf, scaleRing, shadowRings, tieredRoof, trackMarkings, type RoofKind } from "@/lib/campus-map-2d";
import { rubberband } from "@/lib/hooks";

/* World → SVG: x = east (m), y = −north (m). All geometry is in metres; the <g> carries a scale in px/m. */
// Progress is a fraction of the actual SVG path. Keep the marker fixed in screen pixels.
function WalkGuide({ line, links, progress, scale }: { line: string; links?: string; progress: MotionValue<number>; scale: MotionValue<number> }) {
  const trail = useRef<SVGPathElement>(null);
  const marker = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const path = trail.current!, dot = marker.current!;
    const length = path.getTotalLength();
    const paint = () => {
      const fraction = progress.get();
      const distance = length * Math.max(0, fraction);
      const point = path.getPointAtLength(distance);
      path.setAttribute("stroke-dasharray", distance + " " + (length + 1));
      path.setAttribute("stroke-width", String(5 / scale.get()));
      path.style.visibility = dot.style.visibility = fraction < 0 ? "hidden" : "visible";
      dot.setAttribute("transform", `translate(${point.x} ${point.y}) scale(${1 / scale.get()})`);
    };
    paint();
    const offProgress = progress.on("change", paint);
    const offScale = scale.on("change", paint);
    return () => { offProgress(); offScale(); };
  }, [line, progress, scale]);
  return <g pointerEvents="none" aria-hidden>
    <path ref={trail} d={line} fill="none" stroke="#00776e" strokeLinecap="round" strokeLinejoin="round" />
    {links && <path d={links} fill="none" stroke="white" strokeWidth={5} strokeDasharray="4 7" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
    <g ref={marker} data-walk-guide="">
      <circle r={16} fill="#00776e" fillOpacity={0.2} />
      <circle r={9} fill="#00776e" stroke="white" strokeWidth={3} />
      <circle r={3} fill="white" />
    </g>
  </g>;
}

const P = (ring: readonly EN[] | readonly (readonly number[])[]) => (ring as readonly (readonly number[])[]).map((p) => `${p[0]},${-p[1]}`).join(" ");
const D = (line: readonly (readonly number[])[]) => "M" + (line as readonly (readonly number[])[]).map((p) => `${p[0]} ${-p[1]}`).join("L");

const CORE = { minE: -575, maxE: 125, minN: -120, maxN: 485 }; // the part of campus students actually use
const MIN_PX = 0.35;
const MAX_PX = 10;

const KIND_COLOR: Record<PlaceKind, string> = {
  teaching: "var(--accent)",
  residence: "var(--purple)",
  sports: "var(--green)",
  food: "var(--orange)",
  landmark: "var(--teal)",
};

/** Several rings as one path, so a nonzero fill paints their union once (soft shadows never double up). */
const RINGS = (rings: readonly (readonly (readonly number[])[])[]) => rings.map((r) => D(r) + "Z").join("");

/** Tree crowns as circles, sizes varied a little by position so the canopy does not look stamped. */
const circlePath = (dx: number, dy: number, scale: number) =>
  GEO.trees.map((t, i) => {
    const r = (2.7 + ((i * 7919) % 13) / 10) * scale;
    const x = t[0] + dx, y = -t[1] + dy;
    return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }).join("");
// tree shade falls with the building shadows (south-west); the highlight sits on the side facing the sun
const treeShade = circlePath(SHADOW_PER_M[0] * 6, -SHADOW_PER_M[1] * 6, 1);
const treeCrowns = circlePath(0, 0, 1);
const treeLight = circlePath(-SHADOW_PER_M[0] * 2.2, SHADOW_PER_M[1] * 2.2, 0.48);

const ROADS = GEO.roads.map(D).join("");
const PATHS = GEO.paths.map(D).join("");
const TRACK = GEO.tracks[0] ? trackMarkings(GEO.tracks[0]) : null;
/** Strokes in metres (they grow with zoom, like real paint). */
const paint = { fill: "none", strokeLinejoin: "round", strokeLinecap: "round" } as const;
/** Hairlines that stay one pixel wide at any zoom. */
const hair = { ...paint, vectorEffect: "non-scaling-stroke" } as const;

const Static = memo(function Static({ ids }: { ids: { lake: string; plantation: string } }) {
  return (
    <>
      {/* the oil-palm plantation round the campus, as in the 3D diorama */}
      <rect x={BOUNDS.minE - 2000} y={-BOUNDS.maxN - 2000} width={BOUNDS.maxE - BOUNDS.minE + 4000} height={BOUNDS.maxN - BOUNDS.minN + 4000} fill={`url(#${ids.plantation})`} />
      <polygon points={P(CAMPUS_BOUNDARY)} fill="var(--map-ground)" stroke="var(--map-tree)" strokeOpacity={0.7} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      {GEO.park.map((r, i) => <polygon key={"p" + i} points={P(r)} fill="var(--map-grass)" />)}
      {GEO.grass.map((r, i) => <polygon key={"g" + i} points={P(r)} fill="var(--map-grass)" />)}
      {/* a sandy shore, then water that deepens away from it */}
      {GEO.water.map((r, i) => <polygon key={"s" + i} points={P(r)} fill="var(--map-shore)" stroke="var(--map-shore)" strokeWidth={5} strokeLinejoin="round" />)}
      {GEO.water.map((r, i) => <polygon key={"w" + i} points={P(r)} fill={`url(#${ids.lake})`} stroke="var(--map-water-deep)" strokeOpacity={0.55} strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
      {GEO.parking.map((r, i) => <polygon key={"k" + i} points={P(r)} fill="var(--map-parking)" stroke="var(--map-road-edge)" strokeWidth={1} vectorEffect="non-scaling-stroke" />)}
      {/* roads: kerb, carriageway and a dashed centre line */}
      <path d={ROADS} stroke="var(--map-road-edge)" strokeWidth={8.4} {...paint} />
      <path d={ROADS} stroke="var(--map-road-fill)" strokeWidth={6.6} {...paint} />
      <path d={ROADS} stroke="var(--map-road-edge)" strokeWidth={0.35} strokeDasharray="3 4" {...paint} strokeLinecap="butt" />
      {/* walkways in the 3D map's terracotta paving */}
      <path d={PATHS} stroke="var(--map-walk-edge)" strokeWidth={3.4} {...paint} />
      <path d={PATHS} stroke="var(--map-walk)" strokeWidth={2.5} {...paint} />
      {/* the wooden footbridge across the lake, planks across it */}
      <path d={D(LAKE_FOOTBRIDGE)} stroke="var(--map-wood-edge)" strokeWidth={5} {...paint} strokeLinecap="butt" />
      <path data-lake-bridge="true" d={D(LAKE_FOOTBRIDGE)} stroke="var(--map-wood)" strokeWidth={3.8} {...paint} strokeLinecap="butt" />
      <path d={D(LAKE_FOOTBRIDGE)} stroke="var(--map-wood-edge)" strokeOpacity={0.5} strokeWidth={3.8} strokeDasharray="0.3 0.9" {...paint} strokeLinecap="butt" />
      {GEO.hedges.map((l, i) => <path key={"h" + i} d={D(l)} stroke="var(--map-tree)" strokeWidth={1.8} {...paint} />)}
      {/* the 400 m track: eight lanes round the football pitch */}
      {GEO.tracks.map((r, i) => <polygon key={"t" + i} points={P(r)} fill="var(--map-track)" />)}
      {TRACK && <>
        {TRACK.lines.map((l, i) => <polygon key={"lane" + i} points={P(l)} stroke="var(--map-line)" strokeOpacity={0.45} strokeWidth={0.6} {...hair} />)}
        <polygon points={P(TRACK.infield)} fill="var(--map-pitch)" stroke="var(--map-line)" strokeWidth={0.9} vectorEffect="non-scaling-stroke" />
      </>}
      {GEO.pitches.map((p, i) => {
        const grass = p.sport === "soccer" || p.sport === "";
        const m = courtMarkings(p.ring);
        return (
          <g key={"c" + i}>
            <polygon points={P(p.ring)} fill={grass ? "var(--map-pitch)" : "var(--map-court)"} />
            {grass && pitchStripes(p.ring).map((s, j) => <polygon key={j} points={P(s)} fill="var(--map-pitch-light)" />)}
            <polygon points={P(m.boundary)} stroke="var(--map-line)" strokeOpacity={0.85} strokeWidth={1} {...hair} />
            <path d={D(m.half)} stroke="var(--map-line)" strokeOpacity={0.85} strokeWidth={1} {...hair} />
            <circle cx={m.centre[0]} cy={-m.centre[1]} r={m.radius} stroke="var(--map-line)" strokeOpacity={0.85} strokeWidth={1} {...hair} />
          </g>
        );
      })}
      <path d={treeShade} fill="var(--map-tree-shade)" />
      <path d={treeCrowns} fill="var(--map-tree)" />
      <path d={treeLight} fill="var(--map-tree-light)" opacity={0.8} />
    </>
  );
});

/** Every footprint with its place (if it is one), roof style and sun shadow from its approximate height. */
const BUILDINGS = GEO.buildings.map((b, i) => {
  const ring = b.ring as unknown as EN[];
  const place = b.name ? PLACES.find((p) => p.osm === b.name) : undefined;
  return { key: `${b.name || "b"}-${i}`, ring, place, roof: roofKindOf(b.name), shadow: RINGS(shadowRings(ring, heightOf(b.name))) };
});

/** A roof seen from above, in the materials of the 3D campus. Purely visual: hit testing is the footprint above it. */
const Roof = memo(function Roof({ ring, roof }: { ring: EN[]; roof: RoofKind }) {
  const ridge = { stroke: "var(--map-ridge)", strokeWidth: 1.1, ...hair };
  switch (roof) {
    case "courtyard": {
      if (ring.length !== 4) break;
      const r = courtyardRoof(ring);
      return <>
        <polygon points={P(ring)} fill="var(--map-cream)" />
        {r.corners.map((c, i) => <polygon key={i} points={P(c.tiles)} fill="var(--map-tile)" />)}
        {r.corners.map((c, i) => <path key={"r" + i} d={D(c.ridge)} {...ridge} />)}
        <polygon points={P(r.courtyard)} fill="var(--map-paving)" stroke="var(--map-tile-dark)" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      </>;
    }
    case "tiered": {
      const r = tieredRoof(ring);
      return <>
        <polygon points={P(ring)} fill="var(--map-tile-dark)" />
        <polygon points={P(r.upper)} {...ridge} fill="var(--map-tile)" />
        {r.hips.map((h, i) => <path key={i} d={D(h)} {...ridge} />)}
        <polygon points={P(r.top)} fill="var(--map-tile-dark)" stroke="var(--map-ridge)" strokeWidth={1.1} vectorEffect="non-scaling-stroke" />
      </>;
    }
    case "hip": {
      const r = hipRoof(ring);
      return <>
        <polygon points={P(ring)} fill="var(--map-tile)" />
        {r.hips.map((h, i) => <path key={i} d={D(h)} stroke="var(--map-tile-dark)" strokeWidth={1.2} {...hair} />)}
        <polygon points={P(r.top)} fill="var(--map-tile-dark)" />
      </>;
    }
    case "crown": return <>
      <polygon points={P(ring)} fill="var(--map-cream)" />
      <polygon points={P(scaleRing(ring, 0.62))} fill="var(--map-tile)" />
      <polygon points={P(scaleRing(ring, 0.3))} fill="var(--map-tile-dark)" />
    </>;
    case "brick": return <>
      <polygon points={P(ring)} fill="var(--map-brick)" />
      <polygon points={P(scaleRing(ring, 0.84))} fill="var(--map-roof-dark)" />
    </>;
    case "pavilion": return <>
      <polygon points={P(ring)} fill="var(--map-ridge)" stroke="var(--map-tree)" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
      <polygon points={P(scaleRing(ring, 0.78))} fill="var(--map-roof-grey)" />
    </>;
    case "hall": return <>
      <polygon points={P(ring)} fill="var(--map-roof-grey)" />
      {ring.length === 4 && pitchStripes(ring, 24).map((s, i) => <polygon key={i} points={P(s)} fill="var(--map-roof-grey-2)" />)}
    </>;
    case "dome": return <>
      <polygon points={P(ring)} fill="var(--map-ridge)" />
      <polygon points={P(scaleRing(ring, 0.7))} fill="var(--map-roof-grey)" />
      <polygon points={P(scaleRing(ring, 0.32))} fill="var(--map-ridge)" />
    </>;
  }
  return <polygon points={P(ring)} fill="var(--map-roof-grey)" />;
});

export type CanvasHandle = {
  focus: (center: EN, radius: number, inset?: { right?: number; bottom?: number; top?: number }, routeBounds?: { width: number; height: number }) => void;
  zoomBy: (f: number) => void;
  reset: () => void;
};

type Pin = { id: string; place: string; at: EN; label: string; tone?: "accent" | "green" | "orange" };

type Props = {
  guide?: MotionValue<number>;
  walk?: MapWalk;
  follow?: boolean;
  courseUp?: boolean;
  onExplore?: () => void;
  selected: string | null;
  kinds: Set<PlaceKind>;
  pins: Pin[];
  /** screen space covered by floating UI, so fit/reset centre in the visible part */
  inset?: { right?: number; bottom?: number; top?: number };
  /** show the north arrow and scale bar (the full campus map; small embedded maps leave them out) */
  furniture?: boolean;
  onReady?: (ready: boolean) => void;
  onSelect: (placeId: string | null) => void;
  onSelectConstruction?: (zoneId: string) => void;
};

export const CampusCanvas = forwardRef<CanvasHandle, Props>(function CampusCanvas({ selected, kinds, pins, inset, guide, walk, follow, courseUp, furniture, onReady, onExplore, onSelect, onSelectConstruction }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const g = useRef<SVGGElement>(null);
  const size = useRef({ w: 0, h: 0 });
  const insetRef = useRef(inset);
  useEffect(() => { insetRef.current = inset; });
  const touched = useRef(false);
  // A route may arrive while the tool pane is still expanding beside the call.
  const refitRoute = useRef<(() => void) | null>(null);
  useEffect(() => { if (!walk?.route) refitRoute.current = null; }, [walk?.route]);
  const tx = useMotionValue(0);
  const ty = useMotionValue(0);
  const sc = useMotionValue(1);
  const course = follow && courseUp && walk?.fix?.course !== undefined ? walk.fix.course : 0;
  const pivot = walk?.fix?.point;
  const rotation = useRef({ course: 0, pivot: undefined as EN | undefined });
  const anims = useRef<AnimationPlaybackControls[]>([]);
  const reduceMotion = useReducedMotion();
  // several canvases can be on one page (map, room locator), so gradient and pattern ids are per instance
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = useMemo(() => ({ lake: `lake-${uid}`, plantation: `plantation-${uid}`, construction: `construction-${uid}` }), [uid]);
  const scaleBar = useRef<HTMLSpanElement>(null);
  const scaleText = useRef<HTMLSpanElement>(null);
  const [ready, setReady] = useState(false);
  const [bucket, setBucket] = useState(0);

  const stopAnims = () => { anims.current.forEach((a) => a.stop()); anims.current = []; };

  const worldEls = useRef<Array<{ el: SVGGElement; wx: number; wy: number }>>([]);
  const paintRaf = useRef<number | null>(null);
  const lastScaleText = useRef("");
  const lastScalePx = useRef(-1);

  // The scene transform and world-anchored labels/pins are written straight to the DOM : no React render per frame.
  const paint = useCallback(() => {
    paintRaf.current = null;
    const s = sc.get(), x = tx.get(), y = ty.get();
    const { course, pivot } = rotation.current;
    const radians = -course * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    const px = pivot?.[0] ?? 0, py = -(pivot?.[1] ?? 0);
    const ox = x + s * (px - cos * px + sin * py), oy = y + s * (py - sin * px - cos * py);
    g.current?.setAttribute("transform", `matrix(${s*cos} ${s*sin} ${-s*sin} ${s*cos} ${ox} ${oy})`);
    for (const { el, wx, wy } of worldEls.current) {
      el.setAttribute("transform", `translate(${s * (cos * wx - sin * wy) + ox} ${s * (sin * wx + cos * wy) + oy})`);
    }
    const bar = niceScale(s);
    if (scaleBar.current && lastScalePx.current !== bar.px) {
      lastScalePx.current = bar.px;
      scaleBar.current.style.width = `${bar.px}px`;
    }
    const nextText = bar.metres >= 1000 ? `${bar.metres / 1000} km` : `${bar.metres} m`;
    if (scaleText.current && lastScaleText.current !== nextText) {
      lastScaleText.current = nextText;
      scaleText.current.textContent = nextText;
    }
  }, [sc, tx, ty]);
  // Coalesce simultaneous tx/ty/sc updates (pinch-zoom, diagonal pan) into one DOM write per animation frame.
  const schedulePaint = useCallback(() => {
    if (paintRaf.current !== null) return;
    paintRaf.current = requestAnimationFrame(paint);
  }, [paint]);
  useEffect(() => () => { if (paintRaf.current !== null) cancelAnimationFrame(paintRaf.current); }, []);
  useLayoutEffect(() => { rotation.current = { course, pivot }; paint(); }, [course, pivot, paint]);
  useMotionValueEvent(tx, "change", schedulePaint);
  useMotionValueEvent(ty, "change", schedulePaint);
  useMotionValueEvent(sc, "change", (s) => {
    schedulePaint();
    const b = s < 0.8 ? 0 : s < 1.6 ? 1 : s < 3.2 ? 2 : 3;
    setBucket((o) => (o === b ? o : b));
  });
  useLayoutEffect(() => {
    const items: Array<{ el: SVGGElement; wx: number; wy: number }> = [];
    svg.current?.querySelectorAll<SVGGElement>("[data-world]").forEach((el) => {
      const [wx, wy] = el.dataset.world!.split(",").map(Number);
      items.push({ el, wx, wy });
    });
    worldEls.current = items;
    paint();
  }); // labels re-mount on state changes; refresh cached refs and re-apply transforms

  /** Pan limits at scale s: keep at least 30% of the viewport covered by campus. */
  const bounds = useCallback((s: number) => {
    const { w, h } = size.current;
    const mx = w * 0.3, my = h * 0.3;
    return {
      xMin: mx - BOUNDS.maxE * s, xMax: w - mx - BOUNDS.minE * s,
      yMin: my + BOUNDS.minN * s, yMax: h - my + BOUNDS.maxN * s,
    };
  }, []);

  const springTo = useCallback((x: number, y: number, s: number, duration = 0.7) => {
    stopAnims();
    if (reduceMotion) { tx.set(x); ty.set(y); sc.set(s); return; }
    const fromX=tx.get(), fromY=ty.get(), fromScale=sc.get(), startSize={...size.current};
    // A single progress animation preserves the center if a disclosure resizes the viewport mid-flight.
    anims.current = [animate(0, 1, {type:"spring",bounce:0,duration,onUpdate:k=>{
      tx.set(fromX+(x-fromX)*k+(size.current.w-startSize.w)/2);
      ty.set(fromY+(y-fromY)*k+(size.current.h-startSize.h)/2);
      sc.set(fromScale+(s-fromScale)*k);
    }})];
  }, [sc, tx, ty, reduceMotion]);

  const fitView = useCallback((animated: boolean) => {
    const { w, h } = size.current;
    const i = insetRef.current ?? {};
    const vw = Math.max(1,w - (i.right ?? 0)), vh = Math.max(1,h - (i.bottom ?? 0) - (i.top ?? 0));
    const fitW = vw / (CORE.maxE - CORE.minE), fitH = vh / (CORE.maxN - CORE.minN);
    // In a narrow map, use some horizontal panning rather than a tiny campus floating in empty space.
    const s = (w < 600 ? Math.min(fitW * 1.35, Math.max(fitW, fitH)) : Math.min(fitW, fitH)) * 0.94;
    const cx = (CORE.minE + CORE.maxE) / 2, cy = -(CORE.minN + CORE.maxN) / 2;
    const x = vw / 2 - cx * s, y = (i.top ?? 0) + vh / 2 - cy * s;
    if (animated) springTo(x, y, s, 0.8);
    else { tx.set(x); ty.set(y); sc.set(s); }
  }, [sc, springTo, tx, ty]);

  const zoomAt = useCallback((px: number, py: number, factor: number, animated = false) => {
    refitRoute.current = null;
    const s0 = sc.get();
    const s1 = Math.min(MAX_PX, Math.max(MIN_PX, s0 * factor));
    const k = s1 / s0;
    const x = px - (px - tx.get()) * k, y = py - (py - ty.get()) * k;
    if (animated) springTo(x, y, s1, 0.45);
    else { stopAnims(); sc.set(s1); tx.set(x); ty.set(y); }
  }, [sc, springTo, tx, ty]);

  useImperativeHandle(ref, () => ({
    focus(center, radius, inset = {}, routeBounds) {
      touched.current = true;
      const fit = () => {
        const { w, h } = size.current;
        const vw = Math.max(1, w - (inset.right ?? 0)), vh = Math.max(1, h - (inset.bottom ?? 0) - (inset.top ?? 0));
        // Fit the path to the unobstructed map, leaving room above it for the destination pin.
        const fitScale = routeBounds
          ? Math.min(vw * 0.59 / Math.max(44, routeBounds.width), vh * (vh > 440 ? 0.66 : 0.49) / Math.max(44, routeBounds.height))
          : Math.min(vw, vh) / (radius * 3.4);
        const s = Math.min(MAX_PX * 0.8, Math.max(MIN_PX, fitScale));
        springTo(vw / 2 - center[0] * s, (inset.top ?? 0) + vh * (routeBounds ? 0.55 : 0.5) + center[1] * s, s, 0.75);
      };
      refitRoute.current = routeBounds ? fit : null;
      fit();
    },
    zoomBy(f) {
      touched.current = true;
      const { w, h } = size.current;
      const { right = 0, top = 0, bottom = 0 } = insetRef.current ?? {};
      zoomAt((w - right) / 2, (h + top - bottom) / 2, f, true);
    },
    reset() { refitRoute.current = null; fitView(true); },
  }));

  useEffect(() => {
    if (!guide || reduceMotion || !walk?.route || walk.fix) return;
    const path = svg.current?.querySelector<SVGPathElement>('[data-walk-route="2d"]');
    if (!path) return;
    const length = path.getTotalLength();
    let arrival: number | undefined;
    const track = (fraction: number) => {
      window.clearTimeout(arrival);
      // Pan, pinch and zoom all release the current route fit.
      if (fraction < 0 || !refitRoute.current) return;
      const { right = 0, top = 0, bottom = 0 } = insetRef.current ?? {};
      const width = size.current.w - right, height = size.current.h - top - bottom;
      if (width <= 0 || height <= 0) return;
      const scale = Math.min(MAX_PX * 0.8, Math.max(MIN_PX, Math.min(width, height) / 148));
      // Look a little ahead and soften corners without moving the dot off the path.
      const d = fraction * length;
      const span = Math.min(12, d, (length - d) / 2);
      const behind = path.getPointAtLength(d - span);
      const ahead = path.getPointAtLength(d + 2 * span);
      const point = path.getPointAtLength(d);
      const x = width / 2 - scale * (behind.x + 2 * point.x + ahead.x) / 4;
      const y = top + height * 0.54 - scale * (behind.y + 2 * point.y + ahead.y) / 4;
      if (fraction === 0) springTo(x, y, scale, 0.8);
      else {
        stopAnims();
        tx.set(x); ty.set(y); sc.set(scale);
        if (fraction === 1) arrival = window.setTimeout(() => refitRoute.current?.(), 950);
      }
    };
    const unsubscribe = guide.on("change", track);
    if (guide.get() === 0) track(0);
    return () => { unsubscribe(); window.clearTimeout(arrival); };
  }, [guide, reduceMotion, walk?.route, walk?.fix, springTo, sc, tx, ty]);

  // until the user moves the map, keep it fitted to whatever space the floating UI leaves free
  const insetKey = `${inset?.right ?? 0}/${inset?.bottom ?? 0}/${inset?.top ?? 0}`;
  const lastFollow = useRef<EN | null>(null);
  const followFix = walk?.fix;
  useEffect(() => {
    if (!follow || !followFix) { lastFollow.current = null; return; }
    const [east, north] = followFix.point;
    const last = lastFollow.current;
    if (last && Math.hypot(east - last[0], north - last[1]) < 2) return;
    const { w, h } = size.current;
    if (!w || !h) return;
    const i = insetRef.current ?? {};
    const vw = Math.max(1, w - (i.right ?? 0)), vh = Math.max(1, h - (i.top ?? 0) - (i.bottom ?? 0));
    const radius = Math.max(35, followFix.accuracy * 1.5);
    const s = Math.min(MAX_PX * 0.8, Math.max(MIN_PX, Math.min(vw, vh) / (radius * 3.4)));
    touched.current = true;
    refitRoute.current = null;
    lastFollow.current = followFix.point;
    springTo(vw / 2 - east * s, (i.top ?? 0) + vh / 2 + north * s, s, 0.45);
  }, [follow, followFix, springTo, insetKey]);
  useEffect(() => {
    if (!touched.current && size.current.w > 0) fitView(false);
  }, [insetKey, fitView]);

  // size + first fit
  useEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(([e]) => {
      const previous = size.current;
      const next = { w: e.contentRect.width, h: e.contentRect.height };
      if (next.w <= 0 || next.h <= 0) return;
      size.current = next;
      if (!touched.current || previous.w === 0) { fitView(false); setReady(true); onReady?.(true); }
      else if (refitRoute.current) refitRoute.current();
      else { tx.set(tx.get() + (next.w-previous.w)/2); ty.set(ty.get() + (next.h-previous.h)/2); }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fitView, tx, ty, onReady]);

  // wheel / trackpad pinch
  useEffect(() => {
    const el = box.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      onExplore?.();
      touched.current = true;
      const r = el.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016));
      zoomAt(e.clientX - r.left, e.clientY - r.top, f);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, onExplore]);

  /* ── pointer gestures: 1 finger pans (1:1, rubber-banded at the edge, inertia on release); 2 fingers pinch ── */
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; moved: boolean; t0: number; target: string | null; hist: { t: number; x: number; y: number }[]; rawX: number; rawY: number; pinch?: { d: number; s: number } } | null>(null);

  const soft = (v: number, lo: number, hi: number, dim: number) => (v < lo ? lo + rubberband(v - lo, dim) : v > hi ? hi + rubberband(v - hi, dim) : v);

  const [dragging, setDragging] = useState(false);

  const onDown = (e: React.PointerEvent) => {
    touched.current = true;
    refitRoute.current = null;
    stopAnims(); // grab a moving map and it stops under your finger
    const r = box.current!.getBoundingClientRect();
    ptrs.current.set(e.pointerId, { x: e.clientX - r.left, y: e.clientY - r.top });
    box.current!.setPointerCapture(e.pointerId);
    const hit = (e.target as Element).closest("[data-place]") as HTMLElement | null;
    const hitConstruction = (e.target as Element).closest("[data-construction]") as HTMLElement | null;
    if (ptrs.current.size === 1) {
      gesture.current = { startX: e.clientX, startY: e.clientY, moved: false, t0: performance.now(), target: hit?.dataset.place ?? (hitConstruction ? `construction:${hitConstruction.dataset.construction}` : null), hist: [], rawX: tx.get(), rawY: ty.get() };
    } else if (gesture.current) {
      onExplore?.();
      const [a, b] = [...ptrs.current.values()];
      gesture.current.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: sc.get() };
      gesture.current.moved = true;
      setDragging(true);
    }
  };

  const onMove = (e: React.PointerEvent) => {
    const gs = gesture.current;
    const prev = ptrs.current.get(e.pointerId);
    if (!gs || !prev) return;
    const r = box.current!.getBoundingClientRect();
    const cur = { x: e.clientX - r.left, y: e.clientY - r.top };
    ptrs.current.set(e.pointerId, cur);
    if (ptrs.current.size >= 2 && gs.pinch) {
      const [a, b] = [...ptrs.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const target = Math.min(MAX_PX, Math.max(MIN_PX, gs.pinch.s * (d / gs.pinch.d)));
      zoomAt(mid.x, mid.y, target / sc.get());
      return;
    }
    const dragThreshold = e.pointerType === "touch" ? 12 : 9;
    if (!gs.moved && Math.hypot(e.clientX - gs.startX, e.clientY - gs.startY) < dragThreshold) return; // hysteresis before committing to a drag
    if (!gs.moved) { onExplore?.(); setDragging(true); }
    gs.moved = true;
    gs.rawX += cur.x - prev.x;
    gs.rawY += cur.y - prev.y;
    const b = bounds(sc.get());
    const { w, h } = size.current;
    tx.set(soft(gs.rawX, b.xMin, b.xMax, w));
    ty.set(soft(gs.rawY, b.yMin, b.yMax, h));
    const now = performance.now();
    gs.hist.push({ t: now, x: cur.x, y: cur.y });
    while (gs.hist.length > 2 && now - gs.hist[0].t > 90) gs.hist.shift();
  };

  const onUp = (e: React.PointerEvent) => {
    const gs = gesture.current;
    ptrs.current.delete(e.pointerId);
    if (!gs) return;
    if (ptrs.current.size > 0) return;
    gesture.current = null;
    setDragging(false);
    if (e.type !== "pointercancel" && !gs.moved && performance.now() - gs.t0 < 500) {
      if (gs.target?.startsWith("construction:")) {
        onSelectConstruction?.(gs.target.slice("construction:".length));
      } else {
        onSelect(gs.target);
      }
      return;
    }
    // momentum: carry the finger's release velocity into the motion, clamped with an elastic edge
    const first = gs.hist[0], last = gs.hist[gs.hist.length - 1];
    const dt = first && last && last.t > first.t ? (last.t - first.t) / 1000 : 0;
    const vx = dt ? (last.x - first.x) / dt : 0, vy = dt ? (last.y - first.y) / dt : 0;
    const b = bounds(sc.get());
    const inert = (mv: typeof tx, v: number, min: number, max: number) =>
      animate(mv, mv.get(), { type: "inertia", velocity: v, power: 0.9, timeConstant: 260, min, max, bounceStiffness: 260, bounceDamping: 36 });
    // if released outside bounds, spring home from there; otherwise coast
    const outside = tx.get() < b.xMin || tx.get() > b.xMax || ty.get() < b.yMin || ty.get() > b.yMax;
    if (reduceMotion) { tx.set(Math.min(b.xMax, Math.max(b.xMin, tx.get()))); ty.set(Math.min(b.yMax, Math.max(b.yMin, ty.get()))); return; }
    if (outside) {
      const cfg = { type: "spring", bounce: 0, duration: 0.45, velocity: 0 } as const;
      anims.current = [animate(tx, Math.min(b.xMax, Math.max(b.xMin, tx.get())), cfg), animate(ty, Math.min(b.yMax, Math.max(b.yMin, ty.get())), cfg)];
    } else if (Math.hypot(vx, vy) > 60) {
      anims.current = [inert(tx, vx, b.xMin, b.xMax), inert(ty, vy, b.yMin, b.yMax)];
    }
  };

  const onDouble = (e: React.MouseEvent) => {
    onExplore?.();
    const r = box.current!.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, 2.2, true);
  };

  /* ── scene ── */
  const places = useMemo(() => PLACES.map((p) => ({ p, fp: footprintOf(p), c: placeCenter(p), r: placeRadius(p) })), []);
  const preview = walk?.route?.preview;
  const line = D(preview?.points ?? walk?.route?.points ?? []);
  const origin = preview?.origin ? PLACE_BY_ID[preview.origin] : null;
  const links = preview && D(preview.points.slice(0, 2)) + D(preview.points.slice(-2));
  const dim = (k: PlaceKind) => (kinds.has(k) ? 1 : 0.22);
  // a hidden kind keeps a faint roof so the campus still reads, the rest stay full strength
  const dimRoof = (k: PlaceKind) => (kinds.has(k) ? 1 : 0.35);
  const showLabel = (p: Place) => (p.kind === "teaching" || p.id === "B1" ? true : bucket >= 1 && (p.kind !== "residence" || bucket >= 2));

  return (
    <div ref={box} className="absolute inset-0 touch-none select-none overflow-hidden motion-safe:transition-opacity motion-safe:duration-[180ms]" style={{ background: "var(--map-outside)", cursor: dragging ? "grabbing" : "grab", opacity: ready ? 1 : 0 }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={onDouble} role="application" aria-label="Interactive campus map. Use the list beside the map to browse places with a keyboard.">
      <svg ref={svg} width="100%" height="100%" className="block" aria-hidden>
        <defs>
          <radialGradient id={ids.lake} cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="var(--map-water-deep)" />
            <stop offset="100%" stopColor="var(--map-water)" />
          </radialGradient>
          {/* palm rows, 9 m apart, offset every other row (world metres: the pattern zooms with the map) */}
          <pattern id={ids.plantation} patternUnits="userSpaceOnUse" width={9} height={15.6}>
            <rect width={9} height={15.6} fill="var(--map-outside)" />
            <circle cx={2.25} cy={3.9} r={2.6} fill="var(--map-outside-dot)" />
            <circle cx={6.75} cy={11.7} r={2.6} fill="var(--map-outside-dot)" />
          </pattern>
          <pattern id={ids.construction} patternUnits="userSpaceOnUse" width={10} height={10} patternTransform="rotate(45)">
            <rect width={10} height={10} fill="rgb(220 38 38 / 0.16)" />
            <line x1={0} y1={0} x2={0} y2={10} stroke="rgb(217 72 15 / 0.5)" strokeWidth={4} />
          </pattern>
        </defs>
        <g ref={g}>
          <Static ids={ids} />
          {/* Ongoing campus construction / road block zones */}
          {CONSTRUCTION_ZONES.map((zone) => (
            <polygon
              key={zone.id}
              data-construction={zone.id}
              points={P(zone.ring)}
              fill={`url(#${ids.construction})`}
              stroke="#dc2626"
              strokeWidth={2.4}
              strokeDasharray="7 4"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              style={{ cursor: "pointer" }}
            />
          ))}
          {/* the walking route sits on the paths, under the buildings, with a light casing so it reads on any ground */}
          {walk?.route && walk.route.points.length > 1 && <path d={D(walk.route.points)} fill="none" stroke="#ffffff" strokeOpacity={0.9} strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          {walk?.route && walk.route.points.length > 1 && (
            <path data-walk-route="2d" d={line} fill="none" stroke={walk.route.roadPreview ? "#d97706" : walk.remainingPath ? "#94a3b8" : "#146ada"} strokeDasharray={walk.route.roadPreview || walk.route.approximateStart ? "7 5" : undefined} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          )}
          {walk?.remainingPath && walk.remainingPath.length > 1 && <path data-walk-remaining="2d" d={D(walk.remainingPath)} fill="none" stroke="#146ada" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          {/* sun shadows: length from each building's approximate height, direction from the 3D map's day sun */}
          {BUILDINGS.map((b) => <path key={"s" + b.key} d={b.shadow} fill="var(--map-shadow)" opacity={b.place ? dim(b.place.kind) : 1} pointerEvents="none" />)}
          {BUILDINGS.map((b) => (
            <g key={"r" + b.key} opacity={b.place ? dimRoof(b.place.kind) : 0.9} style={{ transition: "opacity .25s" }} pointerEvents="none">
              <Roof ring={b.ring} roof={b.roof} />
            </g>
          ))}
          {/* the tappable footprint over each roof: a hairline edge, and the selection */}
          {places.filter((x) => x.fp).map(({ p, fp }) => {
            const sel = selected === p.id;
            return (
              <polygon key={p.id} data-place={p.id} points={P(fp!)} fill={sel ? "color-mix(in srgb, var(--accent) 22%, transparent)" : "transparent"} stroke={sel ? "var(--accent)" : "var(--map-bldg-stroke)"} strokeOpacity={sel ? 1 : 0.75} strokeWidth={sel ? 3 : 0.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ cursor: "pointer", transition: "stroke .15s, fill .15s" }} />
            );
          })}
          {places.filter((x) => !x.fp).map(({ p, c }) => {
            const sel = selected === p.id;
            // the track and the courts are drawn on the ground already, so their target is invisible until selected
            const area = p.id === "TRACK" ? 48 : p.id === "COURTS" ? 34 : 9;
            return (
              <g key={p.id} opacity={dim(p.kind)}>
                {p.id === "STATUE" && <>
                  <circle cx={c[0]} cy={-c[1]} r={6} fill="var(--map-paving)" stroke="var(--map-ridge)" strokeWidth={1.2} vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  <circle cx={c[0]} cy={-c[1]} r={2.4} fill="var(--map-bronze)" pointerEvents="none" />
                </>}
                <circle data-place={p.id} cx={c[0]} cy={-c[1]} r={area} fill={sel ? "color-mix(in srgb, var(--accent) 18%, transparent)" : "transparent"} stroke={sel ? "var(--accent)" : "none"} strokeWidth={3} vectorEffect="non-scaling-stroke" style={{ cursor: "pointer", transition: "fill .15s" }} />
              </g>
            );
          })}
          {links && <g fill="none" pointerEvents="none">
            <path d={links} stroke="white" strokeWidth={7} vectorEffect="non-scaling-stroke" />
            <path d={links} stroke="var(--accent)" strokeWidth={4} vectorEffect="non-scaling-stroke" />
          </g>}
          {guide && walk?.route && !walk.fix && !walk.route.roadPreview &&
            <WalkGuide line={line} links={links} progress={guide} scale={sc} />}
          {walk?.fix && <circle pointerEvents="none" cx={walk.fix.point[0]} cy={-walk.fix.point[1]} r={walk.fix.accuracy} fill="#449cff" fillOpacity={0.19} stroke="#146ada" strokeOpacity={0.6} vectorEffect="non-scaling-stroke" strokeDasharray={walk.fix.accuracy > 35 ? "4 4" : undefined} />}
        </g>

        {/* labels: constant on-screen size, positioned in world space */}
        <g aria-hidden>
          {places.filter((x) => x.p.id !== preview?.origin && showLabel(x.p) && kinds.has(x.p.kind) && !pins.some((q) => q.place === x.p.id)).map(({ p, c }) => (
            <g key={"l" + p.id} data-world={`${c[0]},${-c[1]}`} style={{ pointerEvents: "none" }}>
              <PlaceLabel text={labelOf(p)} kind={p.kind} large={p.kind === "teaching"} selected={selected === p.id} />
            </g>
          ))}
          {CONSTRUCTION_ZONES.map((zone) => (
            <g key={`cz-${zone.id}`} data-construction={zone.id} data-world={`${zone.center[0]},${-zone.center[1]}`} style={{ cursor: "pointer" }}>
              <ConstructionLabel text={zone.label} />
            </g>
          ))}
          {preview && origin && <g data-walk-origin={origin.id} data-world={`${preview.points[0][0]},${-preview.points[0][1]}`} pointerEvents="none">
            <circle r={6} stroke="white" strokeWidth={3} fill="var(--accent)" />
            <g transform="translate(0 23)"><PlaceLabel text={labelOf(origin)} kind={origin.kind} large selected /></g>
          </g>}
          {pins.map((pin, i) => (
            <g key={pin.id} data-map-pin={pin.place} data-world={`${pin.at[0]},${-pin.at[1]}`} style={{ pointerEvents: "none" }}>
              <Marker label={pin.label} tone={pin.tone ?? "accent"} delay={i * 0.06} />
            </g>
          ))}
          {walk?.fix && <g pointerEvents="none" data-position={walk.fix.kind} data-world={`${walk.fix.point[0]},${-walk.fix.point[1]}`}>
            <circle r={7} fill="#146ada" fillOpacity={walk.fix.accuracy > 35 ? 0.55 : 1} stroke="#ffffff" strokeWidth={2} />
          </g>}
        </g>
      </svg>
      {furniture && (
        // top right, below the travel-direction toggle when walking shows it
        <div aria-hidden data-map-furniture="true" className="pointer-events-none absolute z-[1] flex flex-col items-end gap-1.5" style={{ top: (walk?.fix ? 56 : 0) + 12, right: (inset?.right ?? 0) + 12 }}>
          <span data-map-scale="true" className="glass flex items-end gap-1.5 rounded-lg px-2 py-1 text-[0.65rem] font-semibold text-label-2">
            <span ref={scaleBar} className="mb-[3px] block h-[5px] border-x-2 border-b-2 border-current" style={{ width: 40 }} />
            <span ref={scaleText}>50 m</span>
          </span>
        </div>
      )}
    </div>
  );
});

const LABEL_NAMES: Record<string, string> = { CANTEEN: "Canteen", CAFE: "Café", TRACK: "Track & Field", COURTS: "Courts", STATUE: "Statue", GATE: "East Gate" };
const labelOf = (p: Place) => LABEL_NAMES[p.id] ?? p.id;

/** A place name on a small pill with its kind's colour, readable over red tiles, grass or water. */
function PlaceLabel({ text, kind, large, selected }: { text: string; kind: PlaceKind; large: boolean; selected: boolean }) {
  const size = large ? 12.5 : 11;
  // the font is not measured: an estimate of its advance keeps the pill snug enough
  const w = Math.ceil(text.length * size * 0.6) + 22, h = size + 9;
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill="var(--surface)" fillOpacity={0.92} stroke={selected ? "var(--accent)" : "var(--sep)"} strokeWidth={selected ? 1.5 : 1} style={{ filter: "drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.18))" }} />
      <circle cx={-w / 2 + 9} cy={0} r={3.4} fill={KIND_COLOR[kind]} />
      <text x={6} textAnchor="middle" dy="0.35em" fontSize={size} fontWeight={700} fill="var(--label)" style={{ fontFamily: "var(--font-sans)", letterSpacing: "-0.01em" }}>{text}</text>
    </g>
  );
}

function ConstructionLabel({ text }: { text: string }) {
  const size = 10.5;
  const w = Math.ceil(text.length * size * 0.58) + 26, h = 22;
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill="#991b1b" fillOpacity={0.95} stroke="#fef2f2" strokeWidth={1.4} style={{ filter: "drop-shadow(0 2px 4px rgb(0 0 0 / 0.28))" }} />
      <path d={`M${-w / 2 + 11} -4.5 L${-w / 2 + 15.5} 3.8 L${-w / 2 + 6.5} 3.8 Z`} fill="#fbbf24" />
      <text x={6} textAnchor="middle" dy="0.35em" fontSize={size} fontWeight={700} fill="#ffffff" style={{ fontFamily: "var(--font-sans)", letterSpacing: "-0.01em" }}>{text}</text>
    </g>
  );
}

function Marker({ label, tone, delay }: { label: string; tone: "accent" | "green" | "orange"; delay: number }) {
  const color = tone === "accent" ? "var(--accent)" : tone === "green" ? "var(--green)" : "var(--orange)";
  const isNum = /^\d+$/.test(label);
  return (
    <g style={{ animation: `pin-drop .5s cubic-bezier(.2,1.2,.4,1) ${delay}s both` }}>
      <circle r={20} cy={-26} fill={color} opacity={0.35} style={{ transformBox: "fill-box", transformOrigin: "center", animation: "pulse-ring 1.8s ease-out infinite" }} />
      <path d="M-7 -14 L0 0 L7 -14 Z" fill={color} stroke="#fff" strokeWidth={2} strokeLinejoin="round" />
      <circle r={14} cy={-26} fill={color} stroke="#fff" strokeWidth={2.5} />
      <text y={-26} dy="0.36em" textAnchor="middle" fontSize={isNum ? 14 : 11} fontWeight={800} fill="#fff" style={{ fontFamily: "var(--font-sans)" }}>{label}</text>
    </g>
  );
}
