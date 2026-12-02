"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { centroid, levelOutline, type Interior, type Pt, type Space, type SpaceKind, type WallStyle } from "@/lib/data/interiors";
import { FLOOR, SELECTED } from "./colors";
import { labelText } from "./labels";
import { furnish, outerWalls, perimeterColumns, railing, roomWalls, stairSteps, WALL_H, WALL_T, type Part, type Piece, type Wall } from "./layout";

// The inside of one building, one floor at a time, at true metre scale. Loaded only when "View inside" is opened.

/** Draw order on the floor, so overlapping tints never flicker: walkways lowest, rooms on top. */
const LAYER: Record<SpaceKind, number> = {
  courtyard: 0, corridor: 1, hall: 1, entrance: 2, atrium: 2, library: 3, food: 3, feature: 4, stairs: 4, service: 3, porch: 2,
  classroom: 5, study: 5, office: 5, lab: 5, shop: 5,
};
const PART: Record<Part, string> = {
  atmBody: "#737a82",
  atmScreen: "#7ca6bb",
  desk: "#c08a52",
  chair: "#2f7f86",
  counterBase: "#a8a593",
  countertop: "#383d38",
  steelFrame: "#939993",
  woodChair: "#ece6d8",
  darkWoodChair: "#493a31",
  woodTable: "#806347",
  tableBase: "#171a1b",
  cassette: "#e4e5e2",
  downlight: "#fff5c8",
  linearLight: "#fff7d9",
  darkChair: "#2c3138",
  bench: "#cf573c",
  column: "#f4f1ea",
  sink: "#c7ced4",
  fridge: "#bcd4de",
  shelf: "#a87a4c",
  counter: "#b6452e",
  table: "#c9995f",
  lightTable: "#e6dcc5",
  round: "#d2a25f",
  pillar: "#f4f1ea",
  seat: "#7b2b2b",
  step: "#e9e7e1",
};

type Palette = {
  bg: string;
  slab: string;
  wall: string;
  outer: string;
  rail: string;
  brick: string;
  planter: string;
  fascia: string;
  glass: string;
  floor: (k: SpaceKind) => string;
  part: (p: Part) => string;
};

function palette(dark: boolean): Palette {
  const night = new THREE.Color("#16211b");
  const mix = (hex: string, k: number) => `#${new THREE.Color(hex).lerp(night, k).getHexString()}`;
  return dark
    ? {
        bg: "#0b130f",
        slab: "#2c3630",
        wall: "#cfd3cc",
        outer: "#8d978f",
        rail: "#9fb3a6",
        brick: "#7d4431",
        planter: "#355d30",
        fascia: "#c8372d",
        glass: "#4c7a89",
        floor: (k) => mix(FLOOR[k], 0.5),
        part: (p) => mix(PART[p], 0.25),
      }
    : {
        bg: "#eef4ea",
        slab: "#ddd6c8",
        wall: "#fbfaf6",
        outer: "#e9e2d2",
        rail: "#7d8a84",
        brick: "#a85a40",
        planter: "#4f8a42",
        fascia: "#c8372d",
        glass: "#8ec0cf",
        floor: (k) => FLOOR[k],
        part: (p) => PART[p],
      };
}

/** An outline in the building's frame as a THREE.Shape lying in x and -z (it is turned flat later). */
function toShape(points: Pt[], holes: Pt[][] = []): THREE.Shape {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
  return shape;
}

const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);

function planarUV(g: THREE.BufferGeometry, scale = 4.8) {
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / scale, pos.getZ(i) / scale);
  uv.needsUpdate = true;
  return g;
}

function makeCanvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }
  return t;
}

function stripedFloorTexture(dark: boolean) {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = dark ? "#30363b" : "#e9e8e4";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = dark ? "#24292d" : "#a6aaaf";
    ctx.fillRect(64, 0, 64, 256);
    ctx.fillRect(192, 0, 64, 256);
    ctx.strokeStyle = dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
    ctx.lineWidth = 1;
    for (let k = 0; k < 256; k += 32) {
      ctx.beginPath();
      ctx.moveTo(k, 0);
      ctx.lineTo(k, 256);
      ctx.moveTo(0, k);
      ctx.lineTo(256, k);
      ctx.stroke();
    }
  }, true);
}

function brickWallTexture(dark: boolean) {
  return makeCanvasTexture(256, 256, (ctx) => {
    ctx.fillStyle = dark ? "#52463d" : "#e8e0d4";
    ctx.fillRect(0, 0, 256, 256);
    const shades = dark ? ["#6d3b29", "#78422f", "#643525"] : ["#b26447", "#a4583d", "#bc6e50"];
    const rows = 8;
    const cols = 4;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = shades[(r * 3 + c + 4) % shades.length];
        ctx.fillRect(c * cw + shift + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  }, true);
}

function stallSignboardTexture() {
  return makeCanvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = "#faf6ea";
    ctx.fillRect(0, 0, 512, 128);
    const panels = ["#1b2540", "#f4c947", "#d95d39", "#f2b830"];
    const pw = 512 / panels.length;
    panels.forEach((bg, i) => {
      const x = i * pw;
      ctx.fillStyle = bg;
      ctx.fillRect(x + 4, 8, pw - 8, 112);
      ctx.fillStyle = i === 0 ? "#f5d76e" : "#ffffff";
      ctx.fillRect(x + 14, 18, pw - 28, 22);
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let k = 0; k < 4; k++) {
        ctx.fillRect(x + 14 + k * 24, 52, 18, 24);
        ctx.fillRect(x + 14 + k * 24, 84, 18, 20);
      }
    });
  });
}

function fascia3ETexture() {
  return makeCanvasTexture(256, 64, (ctx) => {
    ctx.fillStyle = "#c8372d";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 34px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("3E", 128, 33);
  });
}

function facadeSignTexture(style: "noticeboard" | "building-sign" | "men-sign" | "women-sign") {
  return makeCanvasTexture(256, 128, (ctx) => {
    ctx.fillStyle = style === "noticeboard" ? "#d1c7b1" : "#26364c";
    ctx.fillRect(0, 0, 256, 128);
    if (style !== "noticeboard") {
      ctx.fillStyle = "#fff";
      ctx.font = style === "building-sign" ? "bold 92px sans-serif" : "bold 52px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(style === "building-sign" ? "D6" : style === "men-sign" ? "MEN" : "WOMEN", 128, 66);
      return;
    }
    ctx.fillStyle = "#31543b";
    ctx.fillRect(4, 4, 248, 120);
    ["#deb88e", "#f2eadd", "#c8d7da", "#ead5a8", "#d0d9bc"].forEach((color, i) => {
      const x = 12 + i * 42;
      ctx.fillStyle = color;
      ctx.fillRect(x, 12, 32, 51);
      ctx.fillRect(x, 70, 32, 39);
      ctx.fillStyle = "#62706a";
      for (const y of [27, 33, 39, 84, 90, 96]) ctx.fillRect(x + 5, y, 22, 2);
    });
  });
}

function wallGeometry(walls: Wall[], y: number, tileW?: number, tileH?: number): THREE.BufferGeometry | null {
  const parts = walls
    .filter((w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 0.02)
    .map((w) => {
      const [dx, dz] = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
      const len = Math.hypot(dx, dz) + w.t;
      const g = new THREE.BoxGeometry(len, w.h, w.t);
      if (tileW) {
        const uv = g.getAttribute("uv");
        const th = tileH ?? w.h;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (len / tileW), uv.getY(i) * (w.h / th));
      }
      g.rotateY(-Math.atan2(dz, dx));
      g.translate((w.a[0] + w.b[0]) / 2, y + (w.y ?? 0) + w.h / 2, (w.a[1] + w.b[1]) / 2);
      return g;
    });
  return parts.length ? mergeGeometries(parts) : null;
}

const noRaycast = () => {};

/** One kind of furniture on the floor, drawn as one instanced mesh. */
function Pieces({ pieces, color, y, round }: { pieces: Piece[]; color: string; y: number; round?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    pieces.forEach((p, i) => {
      q.setFromEuler(e.set(0, p.rot ?? 0, 0));
      m.compose(new THREE.Vector3(p.x, y + (p.y ?? 0) + p.h / 2, p.z), q, new THREE.Vector3(p.w, p.h, p.d));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [pieces, y]);
  if (!pieces.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pieces.length]} raycast={noRaycast}>
      {round ? <cylinderGeometry args={[0.5, 0.5, 1, 20]} /> : <boxGeometry />}
      <meshStandardMaterial color={color} roughness={0.75} />
    </instancedMesh>
  );
}

function SpaceFloor({ space, y, color, opacity = 1, onSelect, onHover }: { space: Space; y: number; color: string; opacity?: number; onSelect: (id: string) => void; onHover: (id: string | null) => void }) {
  const geo = useMemo(() => flat(new THREE.ShapeGeometry(toShape(space.shape, space.holes))), [space]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh
      geometry={geo}
      position-y={y + 0.02 + LAYER[space.kind] * 0.006}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return; // a drag that ended here, not a tap
        e.stopPropagation();
        onSelect(space.id);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(space.id);
      }}
      onPointerOut={() => onHover(null)}
      receiveShadow
    >
      <meshStandardMaterial color={color} roughness={0.85} transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  );
}


/** A label over the floor: where it floats, its text, and whether it belongs to a room (or an area). */
export type LabelItem = { id: string; text: string; at: THREE.Vector3; room: boolean; front?: boolean };

/** The current floor's labels: areas and rooms worth naming, plus FRONT on the ground before the building. */
function labelItems(interior: Interior, level: number): LabelItem[] {
  const y = level * interior.storey;
  const items: LabelItem[] = interior.levels[level].spaces
    .filter((s) => !s.minor && s.kind !== "corridor")
    .map((s) => {
      const [x, z] = centroid(s.shape);
      return { id: s.id, text: labelText(s), at: new THREE.Vector3(x, y + (s.walled ? WALL_H + 0.4 : 1.2), z), room: !!s.walled };
    });
  const front = Math.max(...levelOutline(interior, level).map((p) => p[1])) + 3;
  items.push({ id: "front", text: "Front", at: new THREE.Vector3(0, y + 0.2, front), room: false, front: true });
  return items;
}

/**
 * Moves the label layer's elements (plain HTML over the canvas, one layer for all of them) to their places on screen
 * after every frame, and shows rooms' labels when the floor has few rooms, when you come close, or when selected.
 */
function Projector({ items, els, selected, showRooms, avoidOverlap }: { items: LabelItem[]; els: { current: (HTMLDivElement | null)[] }; selected: string | null; showRooms: boolean; avoidOverlap: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [items, selected, showRooms, invalidate]);
  const v = useMemo(() => new THREE.Vector3(), []);
  const crowded = items.filter((i) => i.room).length > 16;
  const order = useMemo(() => items.map((_, index) => index).sort((a, b) => {
    const priority = (item: LabelItem) => item.id === selected ? 2 : item.front ? 1 : 0;
    return priority(items[b]) - priority(items[a]);
  }), [items, selected]);
  useFrame(({ camera, size }) => {
    const occupied: { x: number; y: number; w: number; h: number }[] = [];
    order.forEach(k => {
      const it = items[k];
      const el = els.current[k];
      if (!el) return;
      v.copy(it.at).project(camera);
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      const near = camera.position.distanceTo(it.at) < 46;
      let show = v.z <= 1 && (it.front || it.id === selected || (showRooms && (!it.room || !crowded || near)));
      if (show && avoidOverlap) {
        const w = el.offsetWidth + 4, h = el.offsetHeight + 3;
        show = !occupied.some(box => Math.abs(box.x - x) < (box.w + w) / 2 && Math.abs(box.y - y) < (box.h + h) / 2);
        if (show) occupied.push({ x, y, w, h });
      }
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      const o = show ? "1" : "0";
      if (el.style.opacity !== o) el.style.opacity = o;
    });
  });
  return null;
}

type FloorProps = {
  interior: Interior;
  level: number;
  selected: string | null;
  hovered: string | null;
  colors: Palette;
  dark: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
};

/** Only the underside is drawn, so the same hall works at eye level and as an open plan. */
function DiningCeiling({ hall, y }: { hall: Space; y: number }) {
  const surfaces = useMemo(() => {
    const [cx, cz] = centroid(hall.shape);
    const outline = (scale: number) => hall.shape.map(([x, z]) => new THREE.Vector2(cx + (x - cx) * scale, cz + (z - cz) * scale));
    const ceiling = new THREE.Shape(outline(1));
    const cove = new THREE.Shape(outline(0.9));
    cove.holes.push(new THREE.Path(outline(0.88)));
    return [ceiling, cove].map(shape => new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2));
  }, [hall]);
  useEffect(() => () => surfaces.forEach(g => g.dispose()), [surfaces]);
  return (
    <group position-y={y + WALL_H + 0.5}>
      <mesh geometry={surfaces[0]} raycast={noRaycast}>
        <meshStandardMaterial color="#f1ecdd" emissive="#756f5c" emissiveIntensity={0.5} />
      </mesh>
      <mesh geometry={surfaces[1]} position-y={-0.025} raycast={noRaycast}>
        <meshBasicMaterial color="#fff4bf" />
      </mesh>
    </group>
  );
}

/** Flat, plain ceiling on Level 2; the model keeps its underside visible from inside the room. */
function ServiceCeiling({ hall, y }: { hall: Space; y: number }) {
  const geometry = useMemo(() => {
    const shape = new THREE.Shape(hall.shape.map(([x, z]) => new THREE.Vector2(x, z)));
    return new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  }, [hall]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position-y={y + WALL_H + 0.82} raycast={noRaycast}>
      <meshBasicMaterial color="#f3f4f2" />
    </mesh>
  );
}

const Floor = memo(function Floor({ interior, level, selected, hovered, colors, dark, onSelect, onHover }: FloorProps) {
  const lv = interior.levels[level];
  function selectLift(event: ThreeEvent<MouseEvent>) {
    if (event.delta > 6) return;
    event.stopPropagation();
    onSelect("D6-G-lift");
  }
  const y = level * interior.storey;
  const coveHall = lv.spaces.find(s => s.furniture === "dining-rows" || s.furniture === "dining-benches");
  const looseDiningHall = lv.spaces.find(s => s.furniture === "dining-loose");
  const dishReturn = lv.spaces.find(s => s.furniture === "dish-return");
  const striped = lv.floorStyle === "striped";
  const textures = useMemo(() => {
    const hasRuns = (lv.wallRuns?.length ?? 0) > 0;
    return {
      floor: striped ? stripedFloorTexture(dark) : null,
      brick: hasRuns ? brickWallTexture(dark) : null,
      signboard: hasRuns ? stallSignboardTexture() : null,
      fascia: hasRuns ? fascia3ETexture() : null,
      noticeboard: lv.facadeColumns ? facadeSignTexture("noticeboard") : null,
      buildingSign: lv.facadeColumns ? facadeSignTexture("building-sign") : null,
      men: lv.facadeColumns ? facadeSignTexture("men-sign") : null,
      women: lv.facadeColumns ? facadeSignTexture("women-sign") : null,
    };
  }, [striped, dark, lv.wallRuns, lv.facadeColumns]);
  useEffect(
    () => () => {
      textures.floor?.dispose();
      textures.brick?.dispose();
      textures.signboard?.dispose();
      textures.fascia?.dispose();
      textures.noticeboard?.dispose();
      textures.buildingSign?.dispose();
      textures.men?.dispose();
      textures.women?.dispose();
    },
    [textures],
  );
  const geo = useMemo(() => {
    const slabBase = flat(new THREE.ExtrudeGeometry(toShape(levelOutline(interior, level), lv.holes), { depth: 0.3, bevelEnabled: false })).translate(0, y - 0.3, 0);
    const slab = striped ? planarUV(slabBase, 4.8) : slabBase;
    const byStyle = new Map<WallStyle, Wall[]>();
    for (const r of lv.wallRuns ?? []) {
      const list = byStyle.get(r.style) ?? [];
      list.push({ a: r.a, b: r.b, h: r.h ?? WALL_H, t: r.t ?? WALL_T, y: r.y });
      byStyle.set(r.style, list);
    }
    const walls = wallGeometry([...lv.spaces.flatMap(roomWalls), ...(byStyle.get("wall") ?? [])], y);
    const outer = lv.openPerimeter ? null : wallGeometry(outerWalls(levelOutline(interior, level)), y);
    const rails = wallGeometry(lv.holes.flatMap(railing), y);
    const noticeboardGeo = wallGeometry(byStyle.get("noticeboard") ?? [], y);
    const buildingSignGeo = wallGeometry(byStyle.get("building-sign") ?? [], y);
    const menGeo = wallGeometry(byStyle.get("men-sign") ?? [], y);
    const womenGeo = wallGeometry(byStyle.get("women-sign") ?? [], y);
    const liftMetalGeo = wallGeometry(byStyle.get("lift-metal") ?? [], y);
    const liftTrimGeo = wallGeometry(byStyle.get("lift-trim") ?? [], y);
    const brickGeo = wallGeometry(byStyle.get("brick") ?? [], y, 2.4, 1.6);
    const glassGeo = wallGeometry(byStyle.get("glass") ?? [], y);
    // Subdivide each glazed run in its own direction so frames follow the curved hall.
    const glazingFrames: Wall[] = [];
    for (const pane of byStyle.get("glass") ?? []) {
      const dx = pane.b[0] - pane.a[0];
      const dz = pane.b[1] - pane.a[1];
      const bays = Math.max(1, Math.round(Math.hypot(dx, dz) / 1.65));
      glazingFrames.push({ ...pane, y: pane.h - 0.065, h: 0.065, t: pane.t + 0.025 });
      for (let i = 0; i <= bays; i++) {
        const x = pane.a[0] + dx * i / bays;
        const z = pane.a[1] + dz * i / bays;
        glazingFrames.push({ a: [x - 0.018, z], b: [x + 0.018, z], h: pane.h, t: 0.095 });
      }
    }
    const glazingFrameGeo = wallGeometry(glazingFrames, y);
    const fasciaGeo = wallGeometry(byStyle.get("redFascia") ?? [], y);
    const signboardGeo = wallGeometry(byStyle.get("signboard") ?? [], y);
    const planters = byStyle.get("planter") ?? [];
    const planterCurbGeo = wallGeometry(
      planters.map((p) => ({ ...p, y: 0, h: 0.38, t: p.t + 0.16 })),
      y,
    );
    const planterGeo = wallGeometry(
      planters.map((p) => ({ ...p, y: 0.36, h: Math.max(0.4, p.h - 0.36) })),
      y,
    );
    const furniture = new Map<Part, Piece[]>();
    for (const s of lv.spaces) {
      const pieces = s.kind === "stairs" ? stairSteps(s) : furnish(s);
      for (const p of pieces) {
        const batch = furniture.get(p.part);
        if (batch) batch.push(p);
        else furniture.set(p.part, [p]);
      }
    }
    if (lv.openPerimeter) {
      const columns = lv.perimeterColumns
        ? [...lv.perimeterColumns, ...(lv.facadeColumns ?? [])].map(([x, z]): Piece => ({
          part: "column", x, z, w: 0.96, d: 0.96, h: interior.storey,
        }))
        : perimeterColumns(interior.footprint);
      furniture.set("column", [...(furniture.get("column") ?? []), ...columns]);
    }
    return { slab, walls, outer, rails, brickGeo, noticeboardGeo, buildingSignGeo, menGeo, womenGeo, liftMetalGeo, liftTrimGeo, glassGeo, glazingFrameGeo, fasciaGeo, signboardGeo, planterCurbGeo, planterGeo, furniture };
  }, [interior, level, lv, y, striped]);
  useEffect(
    () => () => {
      for (const g of [geo.slab, geo.walls, geo.outer, geo.rails, geo.brickGeo, geo.noticeboardGeo, geo.buildingSignGeo, geo.menGeo, geo.womenGeo, geo.liftMetalGeo, geo.liftTrimGeo, geo.glassGeo, geo.glazingFrameGeo, geo.fasciaGeo, geo.signboardGeo, geo.planterCurbGeo, geo.planterGeo]) g?.dispose();
    },
    [geo],
  );
  const tint = (s: Space) => {
    const base = new THREE.Color(colors.floor(s.kind));
    if (s.id === selected) return SELECTED;
    if (s.id === hovered) return `#${base.lerp(new THREE.Color("#ffffff"), 0.35).getHexString()}`;
    return colors.floor(s.kind);
  };
  const floorOpacity = (s: Space) => {
    if (!striped || s.walled) return 1;
    if (s.id === selected) return 0.65;
    if (s.id === hovered) return 0.35;
    return 0;
  };
  return (
    <group>
      <mesh geometry={geo.slab} raycast={noRaycast} receiveShadow>
        <meshStandardMaterial color={striped && textures.floor ? "#ffffff" : colors.slab} map={textures.floor ?? undefined} roughness={0.85} />
      </mesh>
      {coveHall && <DiningCeiling hall={coveHall} y={y} />}
      {dishReturn && <DiningCeiling hall={dishReturn} y={y} />}
      {lv.ceilingStyle === "flat-services" && looseDiningHall && <ServiceCeiling hall={looseDiningHall} y={y} />}
      {lv.spaces.map((s) => (
        <SpaceFloor key={s.id} space={s} y={y} color={tint(s)} opacity={floorOpacity(s)} onSelect={onSelect} onHover={onHover} />
      ))}
      {geo.walls && (
        <mesh geometry={geo.walls} raycast={noRaycast} castShadow>
          <meshStandardMaterial color={colors.wall} roughness={0.7} />
        </mesh>
      )}
      {geo.outer && (
        <mesh geometry={geo.outer} raycast={noRaycast}>
          <meshStandardMaterial color={colors.outer} roughness={0.8} />
        </mesh>
      )}
      {geo.rails && (
        <mesh geometry={geo.rails} raycast={noRaycast}>
          <meshStandardMaterial color={colors.rail} roughness={0.4} metalness={0.3} transparent opacity={0.75} />
        </mesh>
      )}
      {geo.noticeboardGeo && (
        <mesh name="D6 noticeboard" geometry={geo.noticeboardGeo} raycast={noRaycast}>
          <meshStandardMaterial map={textures.noticeboard ?? undefined} roughness={0.85} />
        </mesh>
      )}
      {geo.buildingSignGeo && (
        <mesh name="D6 plaque" geometry={geo.buildingSignGeo} raycast={noRaycast}>
          <meshStandardMaterial map={textures.buildingSign ?? undefined} roughness={0.65} />
        </mesh>
      )}
      {geo.menGeo && <mesh geometry={geo.menGeo} raycast={noRaycast}>
        <meshStandardMaterial map={textures.men ?? undefined} roughness={0.8} />
      </mesh>}
      {geo.womenGeo && <mesh geometry={geo.womenGeo} raycast={noRaycast}>
        <meshStandardMaterial map={textures.women ?? undefined} roughness={0.8} />
      </mesh>}
      {geo.liftMetalGeo && <mesh name="Lift doors" geometry={geo.liftMetalGeo} onClick={selectLift}>
        <meshStandardMaterial color="#c1c9cd" metalness={0.68} roughness={0.34} />
      </mesh>}
      {geo.liftTrimGeo && <mesh name="Lift frame and call panel" geometry={geo.liftTrimGeo} onClick={selectLift}>
        <meshStandardMaterial color="#4d565c" metalness={0.45} roughness={0.43} />
      </mesh>}
      {geo.brickGeo && (
        <mesh geometry={geo.brickGeo} raycast={noRaycast} castShadow>
          <meshStandardMaterial color={textures.brick ? "#ffffff" : colors.brick} map={textures.brick ?? undefined} roughness={0.85} />
        </mesh>
      )}
      {geo.planterCurbGeo && (
        <mesh geometry={geo.planterCurbGeo} raycast={noRaycast} receiveShadow>
          <meshStandardMaterial color={dark ? "#5b625d" : "#ebe8e0"} roughness={0.85} />
        </mesh>
      )}
      {geo.planterGeo && (
        <mesh geometry={geo.planterGeo} raycast={noRaycast} castShadow>
          <meshStandardMaterial color={colors.planter} roughness={0.9} />
        </mesh>
      )}
      {geo.signboardGeo && (
        <mesh geometry={geo.signboardGeo} raycast={noRaycast}>
          <meshStandardMaterial
            color="#ffffff"
            map={textures.signboard ?? undefined}
            emissive="#fff6dd"
            emissiveMap={textures.signboard ?? undefined}
            emissiveIntensity={0.45}
            roughness={0.4}
          />
        </mesh>
      )}
      {geo.fasciaGeo && (
        <mesh geometry={geo.fasciaGeo} raycast={noRaycast}>
          <meshStandardMaterial color={textures.fascia ? "#ffffff" : colors.fascia} map={textures.fascia ?? undefined} roughness={0.5} />
        </mesh>
      )}
      {geo.glazingFrameGeo && (
        <mesh geometry={geo.glazingFrameGeo} raycast={noRaycast}>
          <meshStandardMaterial color={colors.rail} roughness={0.4} metalness={0.35} />
        </mesh>
      )}
      {geo.glassGeo && (
        <mesh geometry={geo.glassGeo} raycast={noRaycast}>
          <meshStandardMaterial color={colors.glass} roughness={0.2} metalness={0.1} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      )}
      {[...geo.furniture].map(([part, pieces]) => (
        <Pieces key={`${part}-${pieces.length}`} pieces={pieces} color={colors.part(part)} y={y} round={part === "round" || part === "column" || part === "downlight"} />
      ))}
    </group>
  );
});

/** The floors below the one on screen, as faint plates, so the building reads as a stack. */
function Ghosts({ interior, level, color }: { interior: Interior; level: number; color: string }) {
  const geos = useMemo(
    () =>
      interior.levels.slice(0, level).map((lv, i) =>
        flat(new THREE.ExtrudeGeometry(toShape(levelOutline(interior, i), lv.holes), { depth: 0.2, bevelEnabled: false })).translate(0, i * interior.storey - 0.2, 0),
      ),
    [interior, level],
  );
  useEffect(() => () => geos.forEach((g) => g.dispose()), [geos]);
  return (
    <>
      {geos.map((g, i) => (
        <mesh key={i} geometry={g} raycast={noRaycast}>
          <meshStandardMaterial color={color} transparent opacity={0.22} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

/** Where the camera looks next. `keep` holds on to where the view has been panned and only changes the height (a floor change). */
export type Focus = { x: number; y: number; z: number; dist?: number; keep?: boolean; overview?: boolean; key: string };

/** Glides the camera to a new floor or room, keeping the angle you were looking from. Grabbing the view stops it. */
function Rig({ focus, reduced, interior, level, inset, startKey }: { focus: Focus; reduced: boolean; interior: Interior; level: number; inset: { left: number; top: number }; startKey?: string }) {
  const { camera, invalidate, size } = useThree();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const anim = useRef<{ t: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromC: THREE.Vector3; toC: THREE.Vector3 } | null>(null);
  useEffect(() => {
    if (!controls || focus.key === startKey) return;
    const toT = focus.keep ? new THREE.Vector3(controls.target.x, focus.y, controls.target.z) : new THREE.Vector3(focus.x, focus.y, focus.z);
    const offset = camera.position.clone().sub(controls.target);
    if (focus.overview) {
      const freeW = Math.max(1, size.width - inset.left), freeH = Math.max(1, size.height - inset.top);
      const d = startDistance(interior, freeW / freeH, level) * size.height / freeH;
      offset.copy(START_DIR).multiplyScalar(d);
    } else if (focus.dist) offset.setLength(focus.dist);
    anim.current = { t: reduced ? 1 : 0, fromT: controls.target.clone(), toT, fromC: camera.position.clone(), toC: toT.clone().add(offset) };
    const stop = () => (anim.current = null);
    controls.addEventListener("start", stop);
    invalidate();
    return () => controls.removeEventListener("start", stop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus.key, controls]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a || !controls) return;
    a.t = Math.min(1, a.t + dt / 0.75);
    const k = 1 - Math.pow(1 - a.t, 3);
    controls.target.lerpVectors(a.fromT, a.toT, k);
    camera.position.lerpVectors(a.fromC, a.toC, k);
    controls.update();
    invalidate();
    if (a.t >= 1) anim.current = null;
  });
  return null;
}

/** The direction the start view looks from: front left and above. */
const START_DIR = new THREE.Vector3(0.55, 1.05, 1.1).normalize();

/**
 * Sets the start view once, far enough back for the whole floor to fit the part of the canvas the controls leave free (a
 * narrow canvas needs more room). A `target` prop on the controls would snap back on every re-render instead.
 */
function StartView({ interior, level, inset, entry, onFirstFrame }: {
  interior: Interior;
  level: number;
  inset: { left: number; top: number };
  entry?: { direction: [number, number, number]; focus: Focus };
  onFirstFrame?: () => void;
}) {
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const { camera, size, invalidate } = useThree();
  const done = useRef(false);
  const reportedFrame = useRef(false);
  useEffect(() => {
    if (!controls || done.current) return;
    done.current = true;
    const free = { w: Math.max(1, size.width - inset.left), h: Math.max(1, size.height - inset.top) };
    const d = entry?.focus.dist ?? startDistance(interior, free.w / free.h, level) * (size.height / free.h);
    const y = level * interior.storey;
    const [cx, cz] = viewMiddle(interior, level);
    const room = entry && !entry.focus.keep ? entry.focus : null;
    const direction = entry ? new THREE.Vector3(...entry.direction) : START_DIR;
    controls.target.set(room?.x ?? cx, room?.y ?? y, room?.z ?? cz);
    camera.position.copy(controls.target).addScaledVector(direction, d);
    controls.update();
    invalidate();
    // the start view is set once per building (the canvas remounts for another one)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controls]);
  useFrame(() => {
    if (!done.current || reportedFrame.current || !onFirstFrame) return;
    reportedFrame.current = true;
    onFirstFrame();
  });
  return null;
}

/**
 * Moves the middle of the picture to the middle of the free part of the canvas, so whatever the camera looks at (the
 * building, a chosen room) and turns round is not under the controls laid over the top and left. Clicks and labels
 * follow, as both go through the same projection.
 */
function ViewCentre({ inset }: { inset: { left: number; top: number } }) {
  const { camera, size, invalidate } = useThree();
  useLayoutEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.setViewOffset(size.width, size.height, -inset.left / 2, -inset.top / 2, size.width, size.height);
    invalidate();
    return () => cam.clearViewOffset();
  }, [camera, size.width, size.height, inset.left, inset.top, invalidate]);
  return null;
}

export type InteriorSceneProps = {
  interior: Interior;
  level: number;
  selected: string | null;
  focus: Focus;
  dark: boolean;
  labels: boolean;
  navigation: "rotate" | "pan";
  entryDirection?: [number, number, number];
  onFirstFrame?: () => void;
  onSelect: (id: string) => void;
  onFail?: (e: Error) => void;
  /** Pixels at the top of the view covered by other controls, where labels are hidden. */
  clipTop?: number;
  /** Pixels on the left and top covered by controls: the start view centres the building in the rest. */
  inset?: { left: number; top: number };
};

const NO_INSET = { left: 0, top: 0 };

/** What the camera looks at: the building's middle, or the middle of a floor that has its own outline. */
export function viewMiddle(interior: Interior, level: number): [number, number] {
  const own = interior.levels[level]?.footprint;
  if (!own) return [0, 0];
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return [mid(own.map((p) => p[0])), mid(own.map((p) => p[1]))];
}

/** How far the camera starts from the building: enough to see the whole floor in a canvas of this width to height. */
export function startDistance(interior: Interior, aspect = 1.6, level = 0): number {
  const [cx, cz] = viewMiddle(interior, level);
  const ext = Math.max(...levelOutline(interior, level).map(([x, z]) => Math.max(Math.abs(x - cx), Math.abs(z - cz))));
  return ext * Math.max(2.4, 4.2 / Math.max(0.3, aspect));
}

export default function InteriorScene({ interior, level, selected, focus, dark, labels, navigation, entryDirection, onFirstFrame, onSelect, onFail, clipTop = 0, inset = NO_INSET }: InteriorSceneProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const colors = useMemo(() => palette(dark), [dark]);
  const reduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const fail = useRef(onFail);
  useEffect(() => {
    fail.current = onFail;
  }, [onFail]);
  const items = useMemo(() => labelItems(interior, level), [interior, level]);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const [opening] = useState(() => entryDirection ? { direction: entryDirection, focus } : undefined);
  const entry = entryDirection ? opening : undefined;
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
    <Canvas
      key={interior.place}
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: 35, near: 0.05, far: 1200, position: [0, 200, 200] }}
      style={{ background: colors.bg, cursor: navigation === "pan" ? "move" : hovered ? "pointer" : "grab", touchAction: "none" }}
      gl={(defaults) => {
        try {
          return new THREE.WebGLRenderer({ ...defaults, antialias: true });
        } catch (e) {
          fail.current?.(e instanceof Error ? e : new Error(String(e)));
          throw e;
        }
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
      }}
    >
      <hemisphereLight args={["#ffffff", dark ? "#26332b" : "#cfc6b4", dark ? 1.0 : 1.4]} />
      <directionalLight position={[30, 60, 40]} intensity={dark ? 1.1 : 1.6} />
      <directionalLight position={[-40, 30, -20]} intensity={0.4} />
      <Ghosts interior={interior} level={level} color={colors.slab} />
      <Floor
        interior={interior}
        level={level}
        selected={selected}
        hovered={hovered}
        colors={colors}
        dark={dark}
        onSelect={onSelect}
        onHover={setHovered}
      />
      <StartView interior={interior} level={level} inset={inset} entry={entry} onFirstFrame={onFirstFrame} />
      <ViewCentre inset={inset} />
      <OrbitControls
        makeDefault
        enableDamping
        enablePan
        zoomToCursor
        minDistance={0.8}
        maxDistance={startDistance(interior, 0.5) * 1.2}
        maxPolarAngle={1.52}
        screenSpacePanning
        mouseButtons={{ LEFT: navigation === "pan" ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: navigation === "pan" ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN }}
        touches={{ ONE: navigation === "pan" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
      <Rig focus={focus} reduced={reduced} interior={interior} level={level} inset={inset} startKey={entry?.focus.key} />
      <Projector items={items} els={els} selected={selected} showRooms={labels} avoidOverlap={interior.place === "CANTEEN" && (level === 0 || level === 2)} />
    </Canvas>
      {/* labels stop at clipTop so they never show between the controls laid over the top of the view */}
      <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden", clipPath: clipTop ? `inset(${clipTop}px 0 0 0)` : undefined }}>
        {items.map((it, k) => {
          const on = it.id === selected;
          return (
            <div
              key={it.id}
              ref={(el) => {
                els.current[k] = el;
              }}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                opacity: 0,
                transform: "translate(-9999px, -9999px)",
                whiteSpace: "nowrap",
                fontFamily: "system-ui, sans-serif",
                fontSize: it.room ? 11 : 10,
                fontWeight: it.room || it.front ? 700 : 600,
                letterSpacing: it.front ? 0.4 : undefined,
                textTransform: it.front ? "uppercase" : undefined,
                color: on || it.front ? "#ffffff" : it.room ? "#16211b" : "#3f4a43",
                background: on ? "#2f7d43" : it.front ? "rgba(22,33,27,0.72)" : it.room ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.72)",
                border: `1px solid ${on ? "#2f7d43" : "rgba(22,33,27,0.18)"}`,
                borderRadius: 999,
                padding: it.room ? "2px 7px" : "1px 6px",
                boxShadow: "0 1px 4px rgba(0,0,0,0.18)",
                transition: "opacity 0.2s",
                zIndex: on ? 2 : 1,
              }}
            >
              {it.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
