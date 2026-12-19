"use client";

import { Line } from "@react-three/drei";
import { bridgeProgress, type EN, type MapWalk } from "@/lib/navigation/route";
import { footbridgeDeck } from "@/components/map3d/footbridge";
import { groundY } from "@/components/map3d/terrain";
import { useFrame, useThree } from "@react-three/fiber";
import { animate, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { MapControls as MapControlsImpl } from "three-stdlib";
import CampusScene, { type CameraView, type Vec3 } from "@/components/map3d/CampusScene";
import { A_FRONT_SIDE, BLOCKS, fromReal, UNITS_PER_M } from "@/components/map3d/geo";
import type { Mode } from "@/components/map3d/atmosphere";
import { dormHeight } from "@/components/map3d/dorms3d";
import { PLACES, placeCenter, placeRadius, type Place } from "@/lib/data/campus";
import { CONSTRUCTION_ZONES, type ConstructionZone } from "@/lib/data/construction";

/** Where a place stands in the 3D world: the same real-metre coordinates as the 2D map, through the scene's own projection. */
export function placeWorld(p: Place): [number, number] {
  const [e, n] = placeCenter(p);
  return fromReal(e, n);
}
const radiusWorld = (p: Place) => Math.max(placeRadius(p), 14) * UNITS_PER_M;

/** Rough heights (metres) so the camera backs off far enough from tall buildings. */
export function heightM(p: Place): number {
  if (/^LY\d$/.test(p.id) || /^D\d$/.test(p.id)) return dormHeight(p.id);
  if (p.id === "CANTEEN") return dormHeight("Canteen D6");
  if (p.kind === "teaching") return 38;
  return 10;
}
const cameraDistance = (p: Place) => Math.max(radiusWorld(p) * 3.4, heightM(p) * UNITS_PER_M * 3.2 + 24);

/** A top-down north-up camera view over a place, matching the 2D map orientation. `az` turns it (degrees). */
export function viewFor(p: Place, scale = 1, az = 0): CameraView {
  const [x, z] = placeWorld(p);
  const d = cameraDistance(p) * scale;
  const a = Math.PI + (az * Math.PI) / 180;
  const h = heightM(p) * UNITS_PER_M * 0.4;
  return { position: [x + d * 0.28 * Math.cos(a), d * 1.05 + h, z + d * 0.28 * Math.sin(a)], target: [x, h, z] };
}

/**
 * Top-down north-up start views matching the 2D map (+X north is up, +Z east is right), shifted when a panel is open.
 */
export function defaultView(desktop: boolean, panelOpen = true): CameraView {
  if (!panelOpen) return desktop ? { position: [-44, 210, -6], target: [-8, 0, -6] } : { position: [-54, 275, -6], target: [-8, 0, -6] };
  if (desktop) {
    // shift target east (+Z, screen right) so the campus sits left of the floating details panel
    return { position: [-44, 210, 10], target: [-8, 0, 10] };
  }
  // shift target south (-X, screen down) so the campus sits above the mobile bottom bar
  return { position: [-72, 275, -6], target: [-26, 0, -6] };
}

export type Pin3D = { id: string; place: string; label: string; tone: "accent" | "green" };

/** Flies the camera to `target` whenever `nonce` changes. Interruptible: grabbing the map stops the move. */
function Flyer({ target, nonce, rightInset, walkFocus, onExplore }: {
  target: Place | null; nonce: number; rightInset: number; walkFocus?: { point: EN; radius: number }; onExplore?: () => void;
}) {
  const { camera, controls, invalidate, size } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: MapControlsImpl | null; invalidate: () => void; size: { width: number } };
  const last = useRef<{ nonce: number; walkFocus?: typeof walkFocus }>({ nonce });
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!controls || !onExplore) return;
    controls.addEventListener("start", onExplore);
    return () => controls.removeEventListener("start", onExplore);
  }, [controls, onExplore]);
  useEffect(() => {
    if (!controls || (!target && !walkFocus) || (nonce === last.current.nonce && walkFocus === last.current.walkFocus)) return;
    last.current = { nonce, walkFocus };
    const [x, z] = walkFocus ? fromReal(...walkFocus.point) : target ? placeWorld(target) : [0, 0];
    const dist = walkFocus ? THREE.MathUtils.clamp(walkFocus.radius * UNITS_PER_M * 4.4, 24, 275) : target ? cameraDistance(target) : 24;
    const lookH = !walkFocus && target ? heightM(target) * UNITS_PER_M * 0.4 : 0.75;
    const to = new THREE.Vector3(x, lookH, z);
    // keep the viewing direction steep enough to stay top-down like the 2D map
    const dir = camera.position.clone().sub(controls.target).normalize();
    dir.y = Math.max(dir.y, 0.88);
    dir.normalize();
    // slide the target sideways so the place sits in the free part of the screen, not under the side panel
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    right.y = 0; right.normalize();
    to.addScaledVector(right, (rightInset / Math.max(size.width, 1)) * dist * 0.9);
    const fromT = controls.target.clone();
    const fromP = camera.position.clone();
    const toP = to.clone().addScaledVector(dir, dist);
    if (reduceMotion) { controls.target.copy(to); camera.position.copy(toP); controls.update(); invalidate(); return; }
    const stop = () => anim.stop();
    const anim = animate(0, 1, {
      type: "spring", bounce: 0, duration: 1.1,
      onUpdate: (k) => {
        controls.target.lerpVectors(fromT, to, k);
        camera.position.lerpVectors(fromP, toP, k);
        controls.update();
        invalidate();
      },
    });
    controls.addEventListener("start", stop);
    return () => { controls.removeEventListener("start", stop); anim.stop(); };
  }, [nonce, target, walkFocus, controls, camera, invalidate, rightInset, size.width, reduceMotion]);
  return null;
}

/** Approach the shell with the live camera, then hand off to the separate floor model. */
function EntryFlight({ place, inset, flying, returning, onApproach, onReturned }: {
  place: Place;
  inset: { right: number; bottom: number };
  flying: boolean;
  returning: boolean;
  onApproach: (direction: Vec3) => void;
  onReturned: () => void;
}) {
  const { camera, invalidate, size } = useThree();
  const controls = useThree((state) => state.controls) as MapControlsImpl | null;
  const flight = useRef<{
    from: THREE.Vector3; fromTarget: THREE.Vector3; to: THREE.Vector3; toTarget: THREE.Vector3;
    direction: Vec3; elapsed: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!controls) return;
    const from = camera.position.clone();
    const fromTarget = controls.target.clone();
    const rotation = camera.quaternion.clone();
    const block = BLOCKS.find((b) => b.name === place.id);
    const [x, z] = block?.pos ?? placeWorld(place);
    const height = heightM(place) * UNITS_PER_M;
    const center = new THREE.Vector3(x, height * 0.65, z);
    const offset = from.clone().sub(center);
    const heading = offset.lengthSq() > 0.001 ? new THREE.Spherical().setFromVector3(offset) : new THREE.Spherical(1, 1, Math.PI / 4);
    const pitch = THREE.MathUtils.clamp(heading.phi, 0.48, 1.08);
    const distance = Math.max(radiusWorld(place) * 0.8, height * 0.8, 8);
    const to = new THREE.Vector3().setFromSphericalCoords(distance, pitch, heading.theta).add(center);
    to.y = Math.max(to.y, height + 1);
    const toTarget = center.clone();
    const right = new THREE.Vector3(Math.cos(heading.theta), 0, -Math.sin(heading.theta));
    const tanHalfFov = camera instanceof THREE.PerspectiveCamera ? Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) : 0.27;
    const screenScale = distance * tanHalfFov / Math.max(size.height, 1);
    toTarget.addScaledVector(right, inset.right * screenScale);
    toTarget.y -= inset.bottom * screenScale;

    // Floor plans use their own axes, with +Z facing the front of the building.
    const front = block ? block.rotY + Math.PI / 2 - THREE.MathUtils.degToRad(A_FRONT_SIDE[place.id]) : -Math.PI / 2;
    const direction = new THREE.Vector3().setFromSphericalCoords(1, pitch, heading.theta - front).toArray();
    flight.current = { from, fromTarget, to, toTarget, direction, elapsed: 0 };
    invalidate();

    return () => {
      flight.current = null;
      // Discard momentum left over from a drag before handing the original pose back.
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = damping;
      camera.position.copy(from);
      camera.quaternion.copy(rotation);
      controls.target.copy(fromTarget);
      controls.update();
      invalidate();
    };
    // Snapshot the live view and viewport once for this entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, controls, place, invalidate]);

  useEffect(() => { if (returning) invalidate(); }, [returning, invalidate]);
  useFrame((_, dt) => {
    const move = flight.current;
    if (!move || !controls || (!flying && !returning)) return;
    const delta = Math.min(dt, 0.2) / (returning ? 0.95 : 1.12);
    move.elapsed = THREE.MathUtils.clamp(move.elapsed + (returning ? -delta : delta), 0, 1);
    const t = move.elapsed;
    const eased = t * t * (3 - 2 * t);
    camera.position.lerpVectors(move.from, move.to, eased);
    controls.target.lerpVectors(move.fromTarget, move.toTarget, eased);
    camera.lookAt(controls.target);
    invalidate();
    if (flying && t === 1) onApproach(move.direction);
    if (returning && t === 0) onReturned();
  });
  return null;
}

/** `?debug=1`: draw calls, triangles and fps per frame, counted across all passes (post-processing included). */
function DebugStats() {
  const { gl } = useThree();
  const el = useRef<HTMLDivElement | null>(null);
  const acc = useRef({ t: 0, n: 0 });
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("debug")) return;
    Object.assign(gl.info, { autoReset: false }); // three.js renderer setting
    const d = document.createElement("div");
    d.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99;font:600 11px ui-monospace,monospace;background:rgba(0,0,0,.75);color:#9f9;padding:4px 8px;border-radius:6px;pointer-events:none;white-space:pre";
    document.body.appendChild(d);
    el.current = d;
    return () => { d.remove(); Object.assign(gl.info, { autoReset: true }); };
  }, [gl]);
  // read last frame's totals, then clear (never use a positive priority: that stops r3f rendering the scene itself)
  const last = useRef({ calls: 0, triangles: 0 });
  useFrame(({ invalidate }, dt) => {
    if (!el.current) return;
    invalidate();
    const { calls, triangles } = gl.info.render;
    if (calls > 0) last.current = { calls, triangles };
    gl.info.reset();
    acc.current.t += dt; acc.current.n += 1;
    if (acc.current.t > 0.5) {
      el.current.textContent = `calls ${last.current.calls}  tris ${(last.current.triangles / 1000).toFixed(0)}k  fps ${(acc.current.n / acc.current.t).toFixed(0)}  geo ${gl.info.memory.geometries}  tex ${gl.info.memory.textures}`;
      acc.current = { t: 0, n: 0 };
    }
  });
  return null;
}

/** Invisible columns over each place so a tap on the building selects it. */
function HitAreas({ onSelect }: { onSelect: (id: string) => void }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), []);
  return (
    <group>
      {PLACES.map((p) => {
        const [x, z] = placeWorld(p);
        const r = radiusWorld(p) * 0.85;
        return (
          <mesh
            key={p.id}
            position={[x, 5, z]}
            material={mat}
            onClick={(e) => {
              e.stopPropagation();
              if (e.delta > 6) return;
              onSelect(p.id);
            }}
            onPointerOver={() => (document.body.style.cursor = "pointer")}
            onPointerOut={() => (document.body.style.cursor = "")}
          >
            <cylinderGeometry args={[r, r, 12, 12]} />
          </mesh>
        );
      })}
    </group>
  );
}

function SelectionRing({ place }: { place: Place }) {
  const [x, z] = placeWorld(place);
  const r = radiusWorld(place) * 1.05;
  return (
    <mesh position={[x, 0.5, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[r, r + 0.55, 40]} />
      <meshBasicMaterial color="#4da3ff" transparent opacity={0.95} depthWrite={false} />
    </mesh>
  );
}

/** A pin drawn as a screen-sized sprite (no DOM overlay), so it tears down cleanly with the scene. */
function pinTexture(label: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.strokeStyle = "#fff";
  g.lineWidth = 7;
  g.lineJoin = "round";
  g.beginPath(); // the tail
  g.moveTo(44, 96); g.lineTo(64, 152); g.lineTo(84, 96); g.closePath();
  g.stroke(); g.fill();
  g.beginPath();
  g.arc(64, 64, 50, 0, Math.PI * 2);
  g.stroke(); g.fill();
  g.fillStyle = "#fff";
  g.font = "800 46px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label.slice(0, 3), 64, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function PinMarker({ pin, p }: { pin: Pin3D; p: Place }) {
  const [x, z] = placeWorld(p);
  const color = pin.tone === "green" ? "#2fbf5f" : "#2f8cff";
  const h = (p.kind === "teaching" || p.kind === "residence" ? heightM(p) : 8) * UNITS_PER_M + 0.6;
  const map = useMemo(() => pinTexture(pin.label, color), [pin.label, color]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <sprite position={[x, h, z]} scale={[0.034, 0.0425, 1]} center={new THREE.Vector2(0.5, 0)} renderOrder={20}>
      <spriteMaterial map={map} sizeAttenuation={false} depthTest={false} transparent toneMapped={false} />
    </sprite>
  );
}

/** Signal only after a real scene frame, not when the JavaScript module loads. */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const sent = useRef(false);
  const raf = useRef<number>(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useFrame(() => {
    if (sent.current) return;
    sent.current = true;
    raf.current = requestAnimationFrame(onReady);
  });
  return null;
}

function userLocationTexture(coarse: boolean) {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const g = c.getContext("2d")!;
  // Soft outer halo so the blue dot stays legible over dark roofs and night ground
  g.fillStyle = coarse ? "rgba(20, 106, 218, 0.24)" : "rgba(20, 106, 218, 0.34)";
  g.beginPath();
  g.arc(48, 48, 42, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(48, 48, 28, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = coarse ? "rgba(20, 106, 218, 0.65)" : "#146ada";
  g.beginPath();
  g.arc(48, 48, 20, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function toLine3D(points: readonly EN[]): Vec3[] {
  const result: Vec3[] = [];
  for (const [i, point] of points.entries()) {
    const previous = points[i - 1];
    const start = previous ? bridgeProgress(previous) : null;
    const end = bridgeProgress(point);
    if (previous && start !== null && end !== null) {
      const [a, b] = [fromReal(...previous), fromReal(...point)];
      for (let n = 1; n < 12; n++) {
        const t = n / 12;
        result.push([THREE.MathUtils.lerp(a[0], b[0], t), footbridgeDeck(THREE.MathUtils.lerp(start, end, t)) + 0.45, THREE.MathUtils.lerp(a[1], b[1], t)]);
      }
    }
    const [x, z] = fromReal(...point);
    result.push([x, end !== null ? footbridgeDeck(end) + 0.45 : Math.max(0.35, groundY(x, z) + 0.45), z]);
  }
  return result;
}

function WalkOverlay3D({ walk }: { walk: MapWalk }) {
  const line = useMemo<Vec3[]>(() => toLine3D(walk.route?.points ?? []), [walk.route]);
  const remaining = useMemo<Vec3[]>(() => toLine3D(walk.remainingPath ?? []), [walk.remainingPath]);
  const coarse = (walk.fix?.accuracy ?? 0) > 35;
  const dotMap = useMemo(() => userLocationTexture(coarse), [coarse]);
  useEffect(() => () => dotMap.dispose(), [dotMap]);
  const at = walk.fix ? fromReal(...walk.fix.point) : null;
  const bridge = walk.fix ? bridgeProgress(walk.fix.point, 5) : null;
  const height = bridge === null ? (at ? Math.max(0.35, groundY(...at) + 0.4) : 0) : footbridgeDeck(bridge) + 0.4;
  const accuracyRadius = walk.fix ? Math.max(1.5, Math.min(150, walk.fix.accuracy)) * UNITS_PER_M : 0;
  const dashed = Boolean(walk.route?.roadPreview || walk.route?.approximateStart);
  const routeColor = walk.route?.roadPreview ? "#f59e0b" : remaining.length > 1 ? "#94a3b8" : "#146ada";
  const startPoint = line.length > 1 ? line[0] : null;
  const endPoint = line.length > 1 ? line[line.length - 1] : null;
  return <>
    {line.length > 1 && <Line points={line} color="#ffffff" lineWidth={9} transparent opacity={0.95} depthTest={false} renderOrder={15} />}
    {line.length > 1 && <Line points={line} color={routeColor} lineWidth={5.5} dashed={dashed} dashSize={0.9} gapSize={0.55} depthTest={false} renderOrder={16} />}
    {remaining.length > 1 && <Line points={remaining} color="#146ada" lineWidth={5.5} depthTest={false} renderOrder={17} />}
    {startPoint && !at && (
      <sprite position={[startPoint[0], startPoint[1] + 0.5, startPoint[2]]} scale={[0.02, 0.02, 1]} renderOrder={21}>
        <spriteMaterial map={dotMap} sizeAttenuation={false} depthTest={false} transparent toneMapped={false} />
      </sprite>
    )}
    {endPoint && (
      <mesh position={[endPoint[0], endPoint[1] + 0.25, endPoint[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={20}>
        <ringGeometry args={[0.45, 0.9, 24]} />
        <meshBasicMaterial color="#146ada" depthTest={false} depthWrite={false} />
      </mesh>
    )}
    {at && walk.fix && <group position={[at[0], height, at[1]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={18}>
        <circleGeometry args={[accuracyRadius, 36]} />
        <meshBasicMaterial color="#449cff" transparent opacity={0.22} depthWrite={false} depthTest={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={19}>
        <ringGeometry args={[Math.max(0.1, accuracyRadius - 0.18), accuracyRadius, 36]} />
        <meshBasicMaterial color="#146ada" transparent opacity={0.55} depthWrite={false} depthTest={false} />
      </mesh>
      <sprite position={[0, 0.8, 0]} scale={[0.026, 0.026, 1]} renderOrder={25}>
        <spriteMaterial map={dotMap} sizeAttenuation={false} depthTest={false} transparent toneMapped={false} />
      </sprite>
    </group>}
  </>;
}

function constructionBadgeTexture(label: string) {
  const c = document.createElement("canvas");
  c.width = 440;
  c.height = 76;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(153, 27, 27, 0.96)";
  g.strokeStyle = "#fef2f2";
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(6, 8, 428, 60, 30);
  g.fill();
  g.stroke();
  // warning triangle
  g.fillStyle = "#fbbf24";
  g.beginPath();
  g.moveTo(40, 22);
  g.lineTo(54, 50);
  g.lineTo(26, 50);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffffff";
  g.font = "700 24px system-ui, sans-serif";
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText(label, 68, 39);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function ConstructionZone3D({ zone, onSelect }: { zone: ConstructionZone; onSelect?: (id: string) => void }) {
  const outline = useMemo<Vec3[]>(() => {
    const pts = zone.ring.map(([e, n]): Vec3 => {
      const [x, z] = fromReal(e, n);
      return [x, 0.25, z];
    });
    return pts.length ? [...pts, pts[0]] : pts;
  }, [zone.ring]);
  const center = useMemo(() => fromReal(...zone.center), [zone.center]);
  const map = useMemo(() => constructionBadgeTexture(zone.label), [zone.label]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <group>
      {outline.length > 2 && (
        <Line points={outline} color="#dc2626" lineWidth={3} dashed dashSize={0.9} gapSize={0.55} />
      )}
      {zone.barricades.map(([e, n, heading], i) => {
        const [x, z] = fromReal(e, n);
        return (
          <group key={i} position={[x, 0.35, z]} rotation={[0, heading, 0]}>
            <mesh>
              <boxGeometry args={[1.6, 0.48, 0.28]} />
              <meshStandardMaterial color="#dc2626" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <boxGeometry args={[0.7, 0.5, 0.3]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.6} />
            </mesh>
          </group>
        );
      })}
      <sprite
        position={[center[0], 3.2, center[1]]}
        scale={[0.16, 0.028, 1]}
        renderOrder={19}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return;
          onSelect?.(zone.id);
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <spriteMaterial map={map} sizeAttenuation={false} depthTest={false} transparent toneMapped={false} />
      </sprite>
    </group>
  );
}

export default function Campus3D({ mode, labels, selected, pins, flyNonce, rightInset, onSelect, onSelectConstruction, onExplore, onFail, onReady, initialView, intro, paused, flightPlace, flying, returning, entryInset, onApproach, onReturned, walk, walkFocus }: {
  walk?: MapWalk; walkFocus?: { point: EN; radius: number };
  mode: Mode; labels: boolean; selected: string | null; pins: Pin3D[]; flyNonce: number; rightInset: number;
  onSelect: (id: string) => void; onSelectConstruction?: (id: string) => void; onExplore?: () => void; onFail: (e: Error) => void; onReady: () => void; initialView?: CameraView; intro: boolean; paused: boolean;
  flightPlace: string | null; flying: boolean; returning: boolean; onReturned: () => void; entryInset: { right: number; bottom: number }; onApproach: (direction: Vec3) => void;
}) {
  const place = selected ? PLACES.find((p) => p.id === selected) ?? null : null;
  const placeById = useMemo(() => Object.fromEntries(PLACES.map((p) => [p.id, p])), []);
  const entryPlace = flightPlace ? placeById[flightPlace] : null;
  return (
    <CampusScene className="absolute inset-0" mode={mode} labels={labels} camera={initialView} intro={intro} paused={paused} interactive={!entryPlace} onFail={onFail}>
      <FirstFrame onReady={onReady} />
      <HitAreas onSelect={onSelect} />
      {CONSTRUCTION_ZONES.map((zone) => <ConstructionZone3D key={zone.id} zone={zone} onSelect={onSelectConstruction} />)}
      {place && <SelectionRing place={place} />}
      {pins.map((pin) => <PinMarker key={pin.id} pin={pin} p={placeById[pin.place]} />)}
      <DebugStats />
      {walk && <WalkOverlay3D walk={walk} />}
      <Flyer target={entryPlace ? null : place} nonce={flyNonce} rightInset={rightInset} walkFocus={entryPlace ? undefined : walkFocus} onExplore={onExplore} />
      {entryPlace && <EntryFlight place={entryPlace} inset={entryInset} flying={flying} returning={returning} onApproach={onApproach} onReturned={onReturned} />}
    </CampusScene>
  );
}
