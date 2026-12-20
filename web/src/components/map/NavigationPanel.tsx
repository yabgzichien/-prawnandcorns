"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { animate, useReducedMotion, type MotionValue } from "motion/react";
import { RotateCcw, Camera, ChevronDown, LocateFixed, Route, Volume2, VolumeX, X } from "lucide-react";
import { useMediaQuery } from "@/lib/hooks";
import { PLACE_BY_ID, placeCenter } from "@/lib/data/campus";
import { canViewInside } from "@/lib/data/interiors";
import { routeCue } from "@/lib/navigation/camera-guidance";
import {
  distance as metresBetween, approximateRouteWalk, fixIssue, isOffWalkingRoute, mapLocationFix, remainingWalkingPath, resolveWalkStop, routeWalk, walkingProgress, walkingLegs, WALK_STOPS,
  type Fix, type MapWalk, type WalkRoute,
} from "@/lib/navigation/route";
import { CameraDirections } from "./CameraDirections";
import { useWalkingLocation, type LocationReading } from "./useWalkingLocation";
import { useWalkingVoice } from "./useWalkingVoice";

import { acceptWalkingFix, initialTracking } from "@/lib/navigation/tracking";
const cameraLayout = "(max-width: 1023px) and (pointer: coarse)";
const iconButton = "press grid size-11 shrink-0 place-items-center rounded-full hover:bg-surface-3 aria-pressed:bg-accent-soft aria-pressed:text-accent";
const routeAction = "press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-semibold text-accent sm:px-2 hover:bg-surface-3";
const fieldClass = "min-h-11 w-full rounded-xl border border-sep bg-surface-2 px-3 text-base text-label";

const locationMessages: Record<Exclude<LocationReading["kind"], "fix">, string> = {
  finding: "Finding your location…",
  paused: "Location paused while Compass was in the background.",
  denied: "Allow location in browser settings.",
  unavailable: "Location unavailable. Try outdoors.",
  timeout: "Location is taking longer than expected. Try outdoors.",
  unsupported: "Live location needs HTTPS and a supported browser.",
};
const fixMessages = {
  stale: "Waiting for a fresh GPS fix.",
  inaccurate: "GPS signal weak. Try an open area.",
  outside: "Outside mapped campus.",
};
const routeMessages = {
  missing_path: "No mapped outdoor path for this place yet.",
  fix: "Waiting for a usable campus location.",
  off_path: "No connected mapped footpath nearby.",
  disconnected: "No continuous mapped path from here.",
};

export function NavigationPanel({ guide, show2d, in3d, from, to, startWithLocation, demo, onWalk, onFit, onLocate, onOverview, onIndoor, onClose }: {
  guide: MotionValue<number>;
  show2d: () => void;
  in3d: boolean;
  from: string;
  to: string;
  startWithLocation: boolean;
  demo: boolean;
  onWalk: (walk: MapWalk) => void;
  onFit?: (route: WalkRoute, live: boolean) => void;
  onLocate: (fix: Fix) => void;
  onOverview: (route: WalkRoute) => void;
  onIndoor: (place: string, room: string | null) => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const cameraEntry = useRef<HTMLButtonElement>(null);
  const focusedAttempt = useRef(0);
  const [query, setQuery] = useState(to);
  const [destination, setDestination] = useState(() => resolveWalkStop(to));
  const [tracking, setTracking] = useState(initialTracking);
  const [attempt, setAttempt] = useState(startWithLocation && destination && !from ? 1 : 0);
  const [manualStart, setManualStart] = useState(() => resolveWalkStop(from)?.stop.id ?? "");
  const mobile = useMediaQuery(cameraLayout);
  const [stepsOpen, setStepsOpen] = useState(false);
  const reduced = useReducedMotion();
  const [preview, setPreview] = useState<{ route: WalkRoute } | null>(null);
  const [active, setActive] = useState(-1);
  const [camera, setCamera] = useState(false);
  const [cameraNotice, setCameraNotice] = useState("");
  const [clock, setClock] = useState(0);
  const lookup = useMemo(() => resolveWalkStop(query), [query]);

  function start() {
    if (!lookup) return;
    setDestination(lookup);
    setTracking(initialTracking);
    setCameraNotice("");
    setClock(Date.now());
    setManualStart("");
    setAttempt((current) => current + 1);
  }

  const acceptFix = useCallback((next: Fix, now: number) => {
    if (!destination || fixIssue(next, now)) return;
    setTracking(current => acceptWalkingFix(current, next, now, destination));
  }, [destination]);

  const locating = attempt > 0 && !!destination && !manualStart && !tracking.arrived;
  const reading = useWalkingLocation(locating, attempt, acceptFix);
  const fix = reading?.kind === "fix" ? reading.fix : null;
  const now = Math.max(clock, reading?.kind === "fix" ? reading.receivedAt : 0);
  const gpsIssue = fix ? fixIssue(fix, now) : null;
  const usableFix = gpsIssue ? null : fix;
  const displayFix = useMemo(() => fix ? mapLocationFix(fix, now) : null, [fix, now]);
  const manual = useMemo(() => {
    const start = WALK_STOPS.find((stop) => stop.id === manualStart);
    if (!start || !destination) return null;
    const source = { kind: "waypoint", stop: start } as const;
    const pedestrian = routeWalk(source, destination, 0);
    if (pedestrian.ok) {
      const { points } = pedestrian.route;
      const origin = start.building;
      const target = destination.stop.building;
      if (points.length > 1 && (origin || target)) {
        const first = origin ? placeCenter(PLACE_BY_ID[origin]) : points[0];
        const last = target ? placeCenter(PLACE_BY_ID[target]) : points.at(-1)!;
        pedestrian.route.preview = { points: [first, ...points, last], origin };
      }
      return pedestrian;
    }
    const preview = routeWalk(source, destination, 0, true);
    return preview.ok ? preview : pedestrian;
  }, [destination, manualStart]);
  const coarseResult = useMemo(() => {
    if (manualStart || tracking.result?.ok || !displayFix || !destination) return null;
    const approx = approximateRouteWalk(displayFix, destination, displayFix.at);
    return approx.ok ? approx : null;
  }, [manualStart, tracking.result, displayFix, destination]);
  const result = manualStart ? manual : (tracking.result?.ok ? tracking.result : coarseResult ?? tracking.result);
  const route = result?.ok ? result.route : null;
  const live = !manualStart && attempt > 0;
  const remainingPath = useMemo(() => live && usableFix ? remainingWalkingPath(route, usableFix, usableFix.at) : undefined, [live, route, usableFix]);
  const cue = routeCue(route, usableFix, now);
  const progress = !manualStart && !tracking.arrived ? walkingProgress(route, usableFix, now) : null;
  const building = destination?.stop.building;
  const arrived = !manualStart && tracking.arrived;
  const voice = useWalkingVoice(route, progress, arrived, live && !(mobile && camera));
  const status = arrived ? "You’ve reached the mapped outdoor stop."
    : reading && reading.kind !== "fix" ? locationMessages[reading.kind]
    : route?.approximateStart && route.metres === 0 ? "You appear to be right beside this stop."
    : gpsIssue === "inaccurate" && route?.approximateStart ? `GPS signal weak. Showing approximate route from ${route.approximateStart}.`
    : gpsIssue === "inaccurate" && coarseResult?.ok ? "GPS signal weak. Showing approximate route."
    : gpsIssue ? fixMessages[gpsIssue]
    : route?.approximateStart && route.roadPreview ? `Approximate road preview from ${route.approximateStart}. Step outside for live guidance.`
    : route?.approximateStart ? `Approximate route from ${route.approximateStart}. Step outside for live guidance.`
    : route?.roadPreview ? "Road preview only. Use a safe walkway."
    : result && !result.ok ? routeMessages[result.reason]
    : !reading && locating ? locationMessages.finding
    : !manualStart && route && usableFix && isOffWalkingRoute(route, usableFix) ? "Off route. Checking nearby footpaths."
    : !manualStart && route && fix && fix.accuracy > 20 ? "GPS signal weak. Try an open area."
    : !manualStart && route && fix && cue.kind === "location" ? "Waiting for a closer GPS fix."
    : "";

  useEffect(() => {
    if (!camera) return;
    const layout = window.matchMedia(cameraLayout);
    const closeCamera = () => { if (!layout.matches) setCamera(false); };
    layout.addEventListener("change", closeCamera);
    return () => layout.removeEventListener("change", closeCamera);
  }, [camera]);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    if (!locating) return;
    const timer = window.setInterval(() => setClock(Date.now()), 800);
    return () => window.clearInterval(timer);
  }, [locating]);
  useEffect(() => { onWalk({ route, fix: displayFix, remainingPath }); }, [route, displayFix, remainingPath, onWalk]);
  useEffect(() => {
    if (!displayFix || !attempt || focusedAttempt.current === attempt) return;
    focusedAttempt.current = attempt;
    if (!route) onLocate(displayFix);
  }, [attempt, displayFix, route, onLocate]);
  const fittedRouteKey = useRef("");
  useEffect(() => {
    if (!onFit) return;
    if (!route) { fittedRouteKey.current = ""; return; }
    const start = route.points[0];
    const end = route.points.at(-1);
    const key = `${route.points.length}:${Math.round(route.metres)}:${start?.[0] ?? 0},${start?.[1] ?? 0}:${end?.[0] ?? 0},${end?.[1] ?? 0}`;
    if (fittedRouteKey.current === key) return;
    fittedRouteKey.current = key;
    onFit(route, live);
  }, [route, live, onFit]);

  const distance = progress?.remaining ?? (route ? Math.round(route.metres) : 0);
  const walking = route && !arrived && !route.roadPreview;
  const legs = useMemo(() => route ? walkingLegs(route) : [], [route]);
  const canPreview = walking && manualStart && !reduced && legs.length > 0;
  const playing = canPreview && preview?.route === route && !in3d ? preview : null;
  function play() {
    if (!canPreview) return;
    show2d();
    onOverview(route);
    setActive(0);
    setPreview({ route });
  }
  useEffect(() => {
    if (!playing) return;
    const points = playing.route.preview?.points;
    const lead = points ? metresBetween(points[0], points[1]) : 0;
    const tail = points ? metresBetween(points.at(-2)!, points.at(-1)!) : 0;
    const total = playing.route.metres + lead + tail;
    if (!total) return;
    // Give short opening turns time to read before tracing the longer stretches.
    const pace = Math.min(0.024, 12 / total);
    let elapsed = 0, travelled = 0, index = 0;
    const ends = legs.map((leg, i) => {
      const length = leg.metres + (i === 0 ? lead : 0) + (i === legs.length - 1 ? tail : 0);
      elapsed += Math.max(1.35, length * pace);
      travelled += length;
      return { time: elapsed, fraction: travelled / total };
    });
    guide.set(0);
    // Ramp speed over the first and last 8% of the trip.
    const ramp = 0.08;
    const accelerate = (t: number) => t * t / (2 * ramp * (1 - ramp));
    const animation = animate(0, elapsed, {
      duration: elapsed, delay: 0.85, ease: t => t < ramp ? accelerate(t) : t > 1 - ramp ? 1 - accelerate(1 - t) : (t - ramp / 2) / (1 - ramp),
      onUpdate(t) {
        while (index < ends.length - 1 && t >= ends[index].time) setActive(++index);
        const start = ends[index - 1] ?? { time: 0, fraction: 0 };
        const end = ends[index];
        guide.set(start.fraction + (end.fraction - start.fraction) * (t - start.time) / (end.time - start.time));
      },
      onComplete() { guide.set(1); setActive(-1); },
    });
    return () => { animation.stop(); guide.set(-1); };
  }, [playing, guide, legs]);
  const retry = reading && ["unavailable", "timeout", "denied"].includes(reading.kind);
  const startLabel = retry ? "Retry location" : manualStart ? "Use my location" : to && !attempt ? "Start navigation" : null;

  return (
    <section data-live-destination={destination?.label} aria-label="Walking navigation" className="z-20 max-h-[54%] shrink-0 overflow-y-auto overscroll-contain border-t border-sep bg-surface px-3 pt-3 pb-1 lg:absolute lg:px-4 lg:pb-2 lg:right-3 lg:top-3 lg:w-[352px] lg:max-h-[calc(100%-1.5rem)] lg:rounded-2xl lg:border-none lg:shadow-lg">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start" aria-label={progress ? "Live walking progress" : undefined}>
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="break-words text-base font-semibold outline-none!">
            {destination?.room ? <><span className="sm:hidden">{destination.room}</span><span className="hidden sm:inline">{destination.label}</span></> : destination?.label ?? "Walking navigation"}
          </h2>
          {route && !arrived && distance > 0 && <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-label-2 tabular-nums">
            <strong className="text-xl font-semibold text-accent">{Math.max(1, Math.ceil(distance / 72))} min</strong>
            <span>{distance} m{progress && <span className="max-[359px]:sr-only"> remaining</span>}</span>
          </p>}
          {playing && legs[active] && <p data-preview-step="" aria-hidden="true" className="text-sm font-semibold text-accent lg:hidden">
            {legs[active].text}
          </p>}
        </div>
        {live && walking && <button type="button" onClick={voice.toggle} aria-label="Voice" title={voice.enabled ? "Mute directions" : "Enable voice directions"} aria-pressed={voice.enabled} className={iconButton}>
          {voice.enabled ? <Volume2 size={20} strokeWidth={1.75} aria-hidden /> : <VolumeX size={20} strokeWidth={1.75} aria-hidden />}
        </button>}
        <button type="button" aria-label="End navigation" title="End navigation" onClick={onClose} className={iconButton}><X size={20} strokeWidth={1.75} aria-hidden /></button>
        {progress && <p className="col-span-full mt-1 text-sm leading-5">
          {progress.nextDistance < distance && <span className="font-semibold">In {progress.nextDistance} m: </span>}
          <span>{progress.instruction}</span>
        </p>}
      </div>

      <div className="pb-1 text-sm">
        {!to && (!destination || (!attempt && !manualStart)) && <form className="mt-1 space-y-2" onSubmit={(event) => { event.preventDefault(); start(); }}>
          <label className="block text-sm font-medium" htmlFor="walk-destination">Destination</label>
          <input className={fieldClass} id="walk-destination" list="walk-stops" value={query} onChange={(event) => { setQuery(event.target.value); setDestination(resolveWalkStop(event.target.value)); }} placeholder="Building, room or outdoor stop" />
          <datalist id="walk-stops">{WALK_STOPS.map((stop) => <option key={stop.id} value={stop.label} />)}</datalist>
          {query.trim() && !lookup && <p className="text-sm text-label-2">Choose a mapped stop or enter a campus room code.</p>}
          <button type="submit" disabled={!lookup} className="press btn btn-primary min-h-11 disabled:cursor-default disabled:opacity-60"><LocateFixed size={16} aria-hidden /> Start navigation</button>
        </form>}

        {to && !destination && <p role="status" className="mt-2 text-sm text-label-2">{routeMessages.missing_path}</p>}
        {destination && <>
          {mobile && cameraNotice && <p role="status" className="mt-2 text-label-2">{cameraNotice} Walking map is still active.</p>}
          {status && <p role="status" className="mt-2 text-label-2">{status}</p>}
          {voice.message && <p role="status" className="mt-2 text-label-2">{voice.message}</p>}
          {arrived && building && canViewInside(building, destination.room) && <button type="button" onClick={() => onIndoor(building, destination.room ?? null)} className="press mt-3 min-h-11 w-full rounded-xl bg-accent px-3 font-semibold text-accent-fg">Open indoor map</button>}
          {!arrived && (manualStart || (!route && (gpsIssue === "outside" || (reading && reading.kind !== "fix" && reading.kind !== "finding" && reading.kind !== "paused")))) && (
            <label className="mt-2 block space-y-1 text-xs font-medium text-label-2">
              <span>Starting point</span>
              <select
                aria-label="Starting point"
                className={fieldClass}
                value={manualStart}
                onChange={(event) => {
                  setTracking(initialTracking);
                  setManualStart(event.target.value);
                  if (!event.target.value) setAttempt((current) => current + 1);
                }}
              >
                <option value="">Use live GPS location</option>
                {WALK_STOPS.map((stop) => <option key={stop.id} value={stop.id}>{stop.label.replace(/^Mapped path near (.+)$/, "$1 (nearby path)")}</option>)}
              </select>
            </label>
          )}
          {!arrived && startLabel && <button type="button" onClick={start} className="press mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-3 font-semibold text-accent-fg">
            <LocateFixed size={20} strokeWidth={1.75} aria-hidden />{startLabel}
          </button>}
          {route && !arrived && <div className="mt-3 flex flex-wrap items-center justify-between gap-x-1 border-t border-sep pt-1">
            <button type="button" data-live-control="overview" onClick={() => { setPreview(null); onOverview(route); }} className={routeAction}>
              <Route size={16} strokeWidth={1.75} aria-hidden />Overview
            </button>
            {mobile && walking && !route.approximateStart && !retry && (!manualStart || demo) &&
              <button type="button" ref={cameraEntry} onClick={() => { setCameraNotice(""); setCamera(true); }}
                aria-label={manualStart ? "Demo AR Guidance" : "AR Guidance"} className={routeAction}>
                <Camera size={16} strokeWidth={1.75} aria-hidden />{manualStart ? "Demo AR" : "AR"}
              </button>}
            {walking && route.points.length > 1 &&
              <button type="button" className={routeAction} data-live-control={stepsOpen ? "hide_steps" : "walking_steps"} aria-label="Walking steps" aria-expanded={stepsOpen} onClick={() => { if (stepsOpen) { setPreview(null); if (playing) onOverview(route); } else play(); setStepsOpen(!stepsOpen); }}>
                <span className="hidden sm:inline">Walking steps</span><span className="sm:hidden">Steps</span>
                <ChevronDown size={16} strokeWidth={1.75} className={stepsOpen ? "rotate-180" : ""} aria-hidden />
              </button>}
          </div>}
          {stepsOpen && walking && route.points.length > 1 &&
            <>
              {route.preview && <p className="pb-2 text-xs text-label-2">Dashed lines link buildings to the mapped path.</p>}
              <ol data-live-steps className="list-decimal space-y-1 pl-6 pb-2">{legs.map((step, index) =>
                <li key={index} aria-current={playing && active === index ? "step" : undefined}
                  className="rounded-lg px-2 py-1 aria-[current=step]:bg-accent-soft aria-[current=step]:font-semibold aria-[current=step]:text-accent">{step.text}</li>)}</ol>
              {canPreview && <button type="button" data-replay-walk="" className={routeAction} onClick={play}>
                <RotateCcw size={16} strokeWidth={1.75} aria-hidden />Replay route
              </button>}
            </>}
        </>}
      </div>
      {mobile && camera && destination && <CameraDirections route={route} destination={destination.label} demoLocation={demo}
        fix={usableFix} arrived={arrived} locationError={status} onFallback={(reason) => {
          setCameraNotice(reason);
          setCamera(false);
          requestAnimationFrame(() => (cameraEntry.current ?? heading.current)?.focus({ preventScroll: true }));
        }} onBack={() => {
          setCamera(false);
          requestAnimationFrame(() => (cameraEntry.current ?? heading.current)?.focus({ preventScroll: true }));
        }} />}
    </section>
  );
}
