"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { calibrateSpatialLine, isHorizontalSurface, spatialMarkers, type SpatialPoint } from "@/lib/navigation/spatial-calibration";

type Capability = "checking" | "supported" | "unsupported";
type Stage = "idle" | "starting" | "first" | "second" | "placed";
type Runtime = { stop: () => void; place: () => void; reset: () => void };

export default function SpatialLab() {
  const overlay = useRef<HTMLDivElement>(null);
  const runtime = useRef<Runtime | null>(null);
  const [capability, setCapability] = useState<Capability>("checking");
  const [stage, setStage] = useState<Stage>("idle");
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const [length, setLength] = useState(0);

  useEffect(() => {
    let active = true;
    async function probe() {
      try {
        const supported = window.isSecureContext && await navigator.xr?.isSessionSupported("immersive-ar");
        if (active) setCapability(supported ? "supported" : "unsupported");
      } catch { if (active) setCapability("unsupported"); }
    }
    void probe();
    const end = () => runtime.current?.stop();
    window.addEventListener("pagehide", end);
    return () => { active = false; window.removeEventListener("pagehide", end); end(); };
  }, []);

  async function start() {
    if (runtime.current || capability !== "supported" || !navigator.xr || !overlay.current) return;
    let cancelled = false;
    let stopping = false;
    let session: XRSession | undefined;
    let renderer: THREE.WebGLRenderer | undefined;
    let hitSource: XRHitTestSource | undefined;
    let reference: XRReferenceSpace | null = null;
    let first: SpatialPoint | null = null;
    let latest: { point: SpatialPoint; at: number } | null = null;
    let lastHit: SpatialPoint | null = null;
    let stableHits = 0;
    let placed = false;
    let lastReady = false;
    const resources: Array<{ dispose: () => void }> = [];
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const markers = new THREE.Group();
    const firstMarker = new THREE.Group();
    scene.add(markers, firstMarker);
    const color = new THREE.MeshBasicMaterial({ color: "#32a3ff", side: THREE.DoubleSide, depthTest: true });
    const ringGeo = new THREE.RingGeometry(0.075, 0.095, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const reticle = new THREE.Mesh(ringGeo, color);
    reticle.visible = false;
    scene.add(reticle);
    resources.push(color, ringGeo);
    const shape = new THREE.Shape();
    shape.moveTo(-0.16, 0.02); shape.lineTo(0, 0.20); shape.lineTo(0.16, 0.02);
    shape.lineTo(0.16, -0.08); shape.lineTo(0, 0.09); shape.lineTo(-0.16, -0.08); shape.closePath();
    const arrow = new THREE.ShapeGeometry(shape);
    // The arrow's +Y in 2D becomes -Z in the tracking frame.
    arrow.rotateX(-Math.PI / 2);
    resources.push(arrow);

    function updateReady(value: boolean) {
      if (lastReady !== value) { lastReady = value; setReady(value); }
    }

    function reset() {
      first = null; latest = null; lastHit = null; stableHits = 0; placed = false;
      firstMarker.clear(); markers.clear(); reticle.visible = false;
      updateReady(false); setLength(0); setNotice(""); setStage("first");
    }

    function cleanup() {
      if (cancelled) return;
      cancelled = true;
      hitSource?.cancel();
      reference?.removeEventListener("reset", reset);
      session?.removeEventListener("end", onSessionEnd);
      renderer?.setAnimationLoop(null);
      renderer?.domElement.remove();
      for (const item of resources) item.dispose();
      renderer?.dispose();
      runtime.current = null;
      updateReady(false); setStage("idle");
    }

    // Let Three.js complete its own XR end listener before disposing the renderer.
    function onSessionEnd() { queueMicrotask(cleanup); }

    function stop() {
      if (cancelled || stopping) return;
      stopping = true;
      if (session) void session.end().catch(() => {}).finally(cleanup);
      else cleanup();
    }

    function place() {
      if (cancelled || stopping || placed || !latest || performance.now() - latest.at > 250 || !lastReady) return;
      if (!first) {
        first = { ...latest.point };
        const pin = new THREE.Mesh(ringGeo, color);
        pin.position.set(first.x, first.y + 0.025, first.z); firstMarker.add(pin);
        latest = null; lastHit = null; stableHits = 0; updateReady(false);
        setNotice(""); setStage("second"); return;
      }
      const calibration = calibrateSpatialLine(first, latest.point);
      if (!calibration) { setNotice("Choose a second point 1 to 5 metres away, on the same level surface."); return; }
      for (const p of spatialMarkers(calibration)) {
        const mesh = new THREE.Mesh(arrow, color);
        mesh.position.set(p.x, p.y, p.z);
        mesh.rotation.y = Math.atan2(-calibration.direction.x, -calibration.direction.z);
        markers.add(mesh);
      }
      placed = true; reticle.visible = false; updateReady(false); setNotice("");
      setLength(calibration.length); setStage("placed");
    }

    runtime.current = { stop, place, reset };
    setStage("starting"); setNotice("");
    try {
      // Call directly within the start button gesture. No camera access during the probe.
      session = await navigator.xr.requestSession("immersive-ar", {
        requiredFeatures: ["hit-test", "dom-overlay"], domOverlay: { root: overlay.current },
      });
      if (cancelled) { await session.end(); return; }
      session.addEventListener("end", onSessionEnd, { once: true });
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType("local");
      renderer.setClearColor(0x000000, 0);
      await renderer.xr.setSession(session);
      if (cancelled) return;
      reference = renderer.xr.getReferenceSpace();
      if (!reference || !session.requestHitTestSource) throw new Error("Hit testing unavailable");
      reference.addEventListener("reset", reset);
      const viewer = await session.requestReferenceSpace("viewer");
      const source = await session.requestHitTestSource({ space: viewer, entityTypes: ["plane"] });
      if (cancelled) { source?.cancel(); return; }
      if (!source) throw new Error("No hit test source");
      hitSource = source;
      reset();
      renderer.setAnimationLoop((_time, frame) => {
        if (cancelled || stopping || !renderer || !reference || !frame) return;
        const visible = session?.visibilityState === "visible" && !!frame.getViewerPose(reference);
        markers.visible = firstMarker.visible = visible;
        reticle.visible = false;
        if (visible && !placed) {
          const hit = frame.getHitTestResults(source)[0]?.getPose(reference);
          if (hit && isHorizontalSurface(hit.transform.matrix)) {
            const p = hit.transform.position;
            const point = { x: p.x, y: p.y, z: p.z };
            stableHits = lastHit && Math.hypot(point.x - lastHit.x, point.y - lastHit.y, point.z - lastHit.z) < 0.12 ? stableHits + 1 : 1;
            lastHit = point;
            reticle.position.set(point.x, point.y + 0.02, point.z); reticle.visible = true;
            latest = stableHits >= 3 ? { point, at: performance.now() } : null;
          } else { latest = null; lastHit = null; stableHits = 0; }
        } else { latest = null; lastHit = null; stableHits = 0; }
        updateReady(!!latest);
        renderer.render(scene, camera);
      });
    } catch {
      if (!cancelled) { setNotice("Spatial AR could not start. This device may lack hit testing, DOM overlay or permission. Return to the walking map."); stop(); }
    }
  }

  const active = stage !== "idle";
  return <main className="mx-auto max-w-xl space-y-5 px-4 py-6 sm:px-6">
    <Link href="/hub?section=map" className="text-sm font-medium text-label-2">Back to campus map</Link>
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-label-2">Experimental</p>
      <h1 className="text-2xl font-semibold">Spatial AR lab</h1>
      <p className="text-sm text-label-2">Test whether virtual arrows remain fixed between two observed points as the camera moves. This is a local tracking experiment, not campus navigation.</p>
    </div>
    <div className="rounded-2xl border border-sep bg-surface p-4 space-y-3">
      <p role="status" className="text-sm font-medium">{capability === "checking" ? "Checking immersive AR support." : capability === "supported" ? "Immersive AR reported available. Surface tracking will be checked on start." : "Immersive AR is unavailable in this browser."}</p>
      <p className="text-sm text-label-2">Use a supported device in a safe, clear area. Remain stationary while selecting two level surface points. No location or camera data is saved or sent to Compass servers.</p>
      <button type="button" className="press btn btn-primary min-h-11 w-full" disabled={capability !== "supported" || active} onClick={() => void start()}>Start spatial experiment</button>
      {capability === "unsupported" && <Link href="/hub?section=map" className="press btn btn-plain min-h-11 w-full">Use walking map instead</Link>}
      {notice && !active && <p role="alert" className="text-sm text-label-2">{notice}</p>}
    </div>
    <div ref={overlay} className="[&:xr-overlay]:fixed [&:xr-overlay]:inset-0 [&:xr-overlay]:bg-transparent">
      {active && <div className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-lg space-y-2 rounded-t-3xl bg-[#102238]/95 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white">
        <p className="text-xs font-semibold uppercase text-white/75">Local tracking only</p>
        <p className="font-semibold">{stage === "starting" ? "Starting surface tracking" : stage === "first" ? "Aim at the first level surface point" : stage === "second" ? "Aim 1 to 5 metres away on the same surface" : `${length.toFixed(1)} m calibration line placed`}</p>
        <p className="text-sm text-white/80">{stage === "placed" ? "Move the camera gently while stationary. Check whether the arrows stay in place. This is not a walking instruction." : stage === "starting" ? "Approve immersive AR if prompted." : ready ? "Surface detected. Select this point." : "Aim at a stable, horizontal surface."}</p>
        {notice && <p role="alert" className="text-sm">{notice}</p>}
        <div className="flex flex-wrap gap-2">
          {stage !== "starting" && stage !== "placed" && <button type="button" className="press btn btn-primary min-h-11" disabled={!ready} onClick={() => runtime.current?.place()}>Select point</button>}
          {(stage === "second" || stage === "placed") && <button type="button" className="press btn btn-plain min-h-11 !bg-white/10 !text-white" onClick={() => runtime.current?.reset()}>Reset points</button>}
          <button type="button" className="press btn btn-plain min-h-11 !bg-white/10 !text-white" onClick={() => runtime.current?.stop()}>End experiment</button>
        </div>
      </div>}
    </div>
  </main>;
}
