"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUp, Camera, Compass, RotateCcw, RotateCw } from "lucide-react";
import { cameraPose, cameraWalkingProgress, continuousArrowAngle, guidanceDirection, GUIDANCE_LOSS_TIMEOUT, pointAlong, routeCue, smoothHeading, turnAngle, type GuidanceDirection, type Pose } from "@/lib/navigation/camera-guidance";
import type { Fix, WalkRoute } from "@/lib/navigation/route";

type CompassAccess = "granted" | "denied" | "unavailable";
type Mode =
  | { kind: "intro"; paused?: boolean }
  | { kind: "starting"; permission: "motion" | "camera" }
  | { kind: "live" }
  | { kind: "simulation"; route: WalkRoute; heading: number; metres: number }
  | { kind: "failure"; message: string };

const HEADING_MAX_AGE = 3_500;

type CompassEvent = DeviceOrientationEvent & { webkitCompassHeading?: number; webkitCompassAccuracy?: number };

function compassPermission(): Promise<CompassAccess> {
  if (!window.DeviceOrientationEvent) return Promise.resolve("unavailable");
  const source: typeof DeviceOrientationEvent & { requestPermission?: (absolute?: boolean) => Promise<PermissionState> } = window.DeviceOrientationEvent;
  try {
    return source.requestPermission
      ? source.requestPermission(true).then((value) => value === "granted" ? "granted" : "denied", () => "unavailable")
      : Promise.resolve("granted");
  } catch {
    return Promise.resolve("unavailable");
  }
}

function cameraFailure(error: unknown): string {
  if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
    return "Camera permission is blocked. Allow it in browser settings or return to the map.";
  }
  if (error instanceof DOMException && (error.name === "NotFoundError" || error.name === "OverconstrainedError")) {
    return "No usable camera is available on this device.";
  }
  return "The camera could not start. Try again or return to the map.";
}

export function CameraDirections({ route, destination, demoLocation, fix, arrived, locationError, onBack, onFallback }: {
  route: WalkRoute | null;
  destination: string;
  demoLocation: boolean;
  fix: Fix | null;
  arrived: boolean;
  locationError: string;
  onBack: () => void;
  onFallback: (reason: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const request = useRef(0);
  const trackListeners = useRef<AbortController | null>(null);
  const [mode, setMode] = useState<Mode>({ kind: "intro" });
  const [clock, setClock] = useState(0);
  const [liveSince, setLiveSince] = useState(0);
  const [sample, setSample] = useState<{ at: number; pose: Pose } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [arrowDisplay, setArrowDisplay] = useState<{ angle: number; label: GuidanceDirection } | null>(null);

  const release = useCallback(() => {
    request.current++;
    trackListeners.current?.abort();
    trackListeners.current = null;
    const active = stream.current;
    stream.current = null;
    active?.getTracks().forEach((track) => track.stop());
    if (video.current) video.current.srcObject = null;
  }, []);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { release(); element?.close(); };
  }, [release]);

  const cameraRequested = !arrived && (mode.kind === "starting" || mode.kind === "live");
  const listen = !arrived && mode.kind === "live";
  useEffect(() => {
    if (arrived) release();
  }, [arrived, release]);

  useEffect(() => {
    if (!cameraRequested) return;
    const pause = () => {
      release();
      setPlaying(false);
      setSample(null);
      setMode({ kind: "intro", paused: true });
    };
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", pause);
    };
  }, [cameraRequested, release]);

  useEffect(() => {
    if (!cameraRequested) return;
    const timer = window.setInterval(() => setClock(Date.now()), 800);
    return () => window.clearInterval(timer);
  }, [cameraRequested]);

  useEffect(() => {
    if (!listen) return;
    let last: { at: number; pose: Pose } | null = null;
    const read = (event: DeviceOrientationEvent) => {
      const orientation: CompassEvent = event;
      if (!event.absolute && event.type !== "deviceorientationabsolute" && typeof orientation.webkitCompassHeading !== "number") return;
      const at = Date.now();
      const pose = cameraPose({
        alpha: event.alpha, beta: event.beta, gamma: event.gamma,
        absolute: event.absolute || event.type === "deviceorientationabsolute",
        webkitCompassHeading: orientation.webkitCompassHeading, webkitCompassAccuracy: orientation.webkitCompassAccuracy,
      });
      if (pose?.kind === "heading" && last?.pose.kind === "heading") {
        const elapsed = at - last.at;
        if (elapsed < 80) return;
        if (elapsed <= HEADING_MAX_AGE) pose.degrees = smoothHeading(last.pose.degrees, pose.degrees, elapsed);
      }
      last = pose ? { at, pose } : null;
      setSample(last);
    };
    window.addEventListener("deviceorientation", read);
    window.addEventListener("deviceorientationabsolute", read);
    return () => {
      window.removeEventListener("deviceorientation", read);
      window.removeEventListener("deviceorientationabsolute", read);
    };
  }, [listen]);

  async function enable() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setMode({ kind: "failure", message: "Open Compass over HTTPS in a browser with camera support." });
      return;
    }
    release();
    const id = request.current;
    setMode({ kind: "starting", permission: "motion" });
    setPlaying(false);
    setSample(null);
    setClock(Date.now());
    // iOS requires the motion request to run in the original button gesture.
    const compass = await compassPermission();
    if (id !== request.current || document.hidden) return;
    if (compass !== "granted") {
      setMode({ kind: "failure", message: compass === "denied"
        ? "Motion permission is blocked. Allow it in Safari settings or return to the map."
        : "Motion sensors are unavailable. Use the walking map." });
      return;
    }
    setMode({ kind: "starting", permission: "camera" });
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { exact: "environment" } } });
      if (id !== request.current || document.hidden || !video.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      const tracks = media.getVideoTracks();
      if (!tracks.length || tracks.some((track) => track.getSettings().facingMode === "user")) {
        media.getTracks().forEach((track) => track.stop());
        setMode({ kind: "failure", message: "A rear camera is required on this device." });
        return;
      }
      stream.current = media;
      const listeners = new AbortController();
      trackListeners.current = listeners;
      for (const track of tracks) {
        track.addEventListener("mute", () => { if (stream.current === media) setPlaying(false); }, { signal: listeners.signal });
        track.addEventListener("unmute", () => {
          if (stream.current === media && video.current && !video.current.paused) setPlaying(true);
        }, { signal: listeners.signal });
        track.addEventListener("ended", () => {
          if (stream.current !== media) return;
          release();
          setPlaying(false);
          setMode({ kind: "failure", message: "The camera stopped. Reopen it or return to the map." });
        }, { once: true, signal: listeners.signal });
      }
      video.current.srcObject = media;
      setLiveSince(Date.now());
      setMode({ kind: "live" });
      await video.current.play();
    } catch (error) {
      if (id !== request.current) return;
      release();
      setPlaying(false);
      setMode({ kind: "failure", message: cameraFailure(error) });
    }
  }

  function simulate() {
    if (!route?.points.length) return;
    release();
    setPlaying(false);
    setSample(null);
    const start = routeCue(route, { kind: "simulated", point: route.points[0], accuracy: 3, at: 0 }, 0);
    setMode({ kind: "simulation", route, metres: 0, heading: start.kind === "direction" ? start.degrees : 0 });
  }

  const demo = mode.kind === "simulation" ? mode : null;
  const demoFix: Fix | null = demo ? { kind: "simulated", point: pointAlong(demo.route, demo.metres), accuracy: 3, at: 0 } : null;
  const cue = arrived ? { kind: "arrived" } as const : demo ? routeCue(demo.route, { kind: "simulated", point: pointAlong(demo.route, demo.metres), accuracy: 3, at: 0 }, 0)
    : routeCue(route, fix, clock);
  const cameraLive = !arrived && mode.kind === "live" && playing;
  const pose = sample && clock - sample.at <= HEADING_MAX_AGE ? sample.pose : null;
  const heading = demo ? demo.heading : cameraLive && pose?.kind === "heading" ? pose.degrees : null;
  const angle = cue.kind === "direction" && heading !== null ? turnAngle(cue.degrees, heading) : null;
  const progress = cameraWalkingProgress(demo?.route ?? route, demoFix ?? fix, demo ? 0 : clock);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setArrowDisplay(previous => angle === null ? null : {
      angle: previous ? continuousArrowAngle(previous.angle, angle) : angle,
      label: guidanceDirection(angle, previous?.label),
    }));
    return () => cancelAnimationFrame(frame);
  }, [angle]);

  const lostReason = arrived || mode.kind !== "live" ? null
    : !cameraLive ? "Camera playback was interrupted."
    : cue.kind === "route" ? "No connected mapped walking route."
    : cue.kind === "location" ? "GPS accuracy is too low for camera guidance."
    : cue.kind === "off-path" ? "Your location is off the mapped route."
    : cue.kind === "direction" && !pose ? "Compass heading is unavailable."
    : null;
  const fallback = useRef(onFallback);
  useEffect(() => { fallback.current = onFallback; }, [onFallback]);
  useEffect(() => {
    if (!lostReason) return;
    const timer = window.setTimeout(() => {
      if (document.hidden) return;
      release();
      fallback.current(lostReason);
    }, GUIDANCE_LOSS_TIMEOUT);
    return () => window.clearTimeout(timer);
  }, [lostReason, release]);
  const motionStalled = mode.kind === "live" && !pose && clock - liveSince > 8_000;
  const status = arrived ? "You’ve reached the mapped outdoor stop. Return to the map to continue."
    : mode.kind === "failure" ? mode.message
    : mode.kind === "intro" ? mode.paused ? "Camera paused when you left the page." : "Use the rear camera and compass to follow the mapped route."
    : mode.kind === "starting" ? (mode.permission === "motion" ? "Waiting for motion access." : "Waiting for camera access.")
    : !demo && !cameraLive ? "Opening the camera."
    : cue.kind === "route" ? "No usable route from this position. Return to the map."
    : cue.kind === "location" ? "A recent, accurate campus location is needed."
    : cue.kind === "off-path" ? "Move to the mapped path, or check your position on the map."
    : cue.kind === "arrived" ? "You’re near the outdoor stop."
    : angle !== null ? arrowDisplay?.label ?? guidanceDirection(angle)
    : pose?.kind === "lowered" ? "Raise your device to see the arrow."
    : motionStalled ? "No reliable compass heading. Turn the phone slowly or return to the map."
    : "Waiting for a reliable compass heading.";

  return <dialog
    ref={dialog}
    aria-labelledby="camera-directions-title"
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto border-0 bg-[#071421] p-0 text-white backdrop:bg-black"
    onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}
    onCancel={(event) => { event.preventDefault(); onBack(); }}
  >
    <video ref={video} autoPlay playsInline muted aria-hidden="true" data-camera={cameraLive ? "live" : "off"}
      onPlaying={() => { if (stream.current?.getVideoTracks().every((track) => !track.muted)) setPlaying(true); }}
      onWaiting={() => setPlaying(false)} onPause={() => setPlaying(false)}
      className={`absolute inset-0 h-full w-full object-cover ${cameraLive ? "" : "invisible"}`} />
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${cameraLive ? "bg-linear-to-b from-black/75 via-transparent to-black/85" : ""}`} />

    <div className="relative mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
      <header className="flex items-start gap-3">
        <button type="button" aria-label="Back to walking map" onClick={onBack}
          className="press grid size-11 shrink-0 place-items-center rounded-xl bg-[#102238]/95 text-white">
          <ArrowLeft size={22} aria-hidden />
        </button>
        <div className="min-w-0 rounded-xl bg-[#102238]/95 px-3 py-1.5">
          <h2 id="camera-directions-title" className="text-lg font-bold">AR Guidance</h2>
          <p className="wrap-break-word text-sm text-white/85">{destination}</p>
        </div>
      </header>

      <div className="flex min-h-32 flex-1 flex-col items-center justify-center gap-4 py-6 text-center">
        {demo && <p className="rounded-full bg-[#102238] px-3 py-1 text-sm font-semibold">Simulation, camera off</p>}
        {angle !== null ? <div data-guidance-arrow="true" className="grid size-28 place-items-center rounded-full bg-[#102238]/90 ring-1 ring-white/25 sm:size-36">
          <ArrowUp aria-hidden className="size-16 text-[#90ceff] transition-transform duration-150 ease-out motion-reduce:transition-none sm:size-20" strokeWidth={2.6} style={{ transform: `rotate(${arrowDisplay?.angle ?? angle}deg)` }} />
        </div> : <Compass aria-hidden className="size-12 text-[#90ceff]" strokeWidth={1.5} />}
        <div className="max-w-xs rounded-2xl bg-[#102238]/95 px-4 py-3">
          <p role="status" className={`font-semibold ${angle !== null ? "text-2xl" : "text-base"}`}>{status}</p>
          {angle !== null && cue.kind === "direction" && <p className="mt-1 text-sm text-white/85">{cue.remaining} m to the next waypoint</p>}
          {!demo && cue.kind !== "direction" && !arrived && locationError && <p className="mt-2 text-sm text-white/85">{locationError}</p>}
        </div>
        {progress && angle !== null && <div className="w-full max-w-xs rounded-2xl bg-[#102238]/95 px-4 py-3 text-left" aria-label="Next walking maneuver">
          <p className="text-xs font-medium text-white/75">Next walking maneuver</p>
          <p className="mt-1 text-base font-semibold">{progress.instruction}</p>
          <p className="mt-1 text-sm text-white/85">{progress.nextDistance} m to next step</p>
          <p className="mt-2 border-t border-white/15 pt-2 text-sm text-white/85">{progress.remaining} m remaining</p>
        </div>}
      </div>

      <footer className="space-y-3">
        {demo ? <div className="flex flex-wrap justify-center gap-2">
          <button className="press btn btn-plain !bg-[#102238] !text-white" onClick={() => setMode({ ...demo, heading: demo.heading - 45 })}><RotateCcw size={16} /> Rotate left</button>
          <button className="press btn btn-plain !bg-[#102238] !text-white" onClick={() => setMode({ ...demo, heading: demo.heading + 45 })}><RotateCw size={16} /> Rotate right</button>
          <button className="press btn btn-primary" disabled={cue.kind === "arrived"} onClick={() => setMode({ ...demo, metres: Math.min(demo.route.metres, demo.metres + 10) })}>Move 10 m</button>
        </div> : <div className="flex flex-wrap justify-center gap-2">
          {!arrived && mode.kind !== "live" && <button className="press btn btn-primary" disabled={mode.kind === "starting"} onClick={() => void enable()}>
            <Camera size={17} /> Enable camera and compass
          </button>}
          {demoLocation && route && !arrived && <button className="press btn btn-plain !bg-[#102238] !text-white" onClick={simulate}>Try simulation</button>}
        </div>}
        <p className="text-center text-sm text-white/85">{demo ? "Turn the simulated phone or move along the mapped path." : "Approximate GPS and compass guidance. Keep watching the path around you."}</p>
      </footer>
    </div>
  </dialog>;
}
