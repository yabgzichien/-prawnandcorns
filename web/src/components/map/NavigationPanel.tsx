"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, LocateFixed, Maximize2, Minimize2, Volume2, VolumeX, X } from "lucide-react";
import { hasInterior } from "@/lib/data/interiors";
import { routeCue } from "@/lib/navigation/camera-guidance";
import {
  approximateRouteWalk, fixIssue, isOffWalkingRoute, mapLocationFix, remainingWalkingPath, resolveWalkStop, routeWalk, walkingProgress, walkingSteps, WALK_STOPS,
  type Fix, type MapWalk, type WalkRoute,
} from "@/lib/navigation/route";
import { CameraDirections } from "./CameraDirections";
import { useWalkingLocation, type LocationReading } from "./useWalkingLocation";
import { useWalkingVoice } from "./useWalkingVoice";

import { acceptWalkingFix, initialTracking } from "@/lib/navigation/tracking";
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

export function NavigationPanel({ from, to, startWithLocation, demo, following, fullscreen, onFullscreen, onWalk, onFit, onLocate, onOverview, onIndoor, onClose }: {
  from: string;
  to: string;
  startWithLocation: boolean;
  demo: boolean;
  following: boolean;
  fullscreen: boolean;
  onFullscreen: () => void;
  onWalk: (walk: MapWalk) => void;
  onFit: (route: WalkRoute, live: boolean) => void;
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
    if (pedestrian.ok) return pedestrian;
    const preview = routeWalk(source, destination, 0, true);
    return preview.ok ? preview : pedestrian;
  }, [destination, manualStart]);
  const coarseResult = useMemo(() => {
    if (manualStart || tracking.result?.ok || !displayFix || !destination) return null;
    const approx = approximateRouteWalk(displayFix, destination, now);
    return approx.ok ? approx : null;
  }, [manualStart, tracking.result, displayFix, destination, now]);
  const result = manualStart ? manual : (tracking.result?.ok ? tracking.result : coarseResult ?? tracking.result);
  const route = result?.ok ? result.route : null;
  const live = !manualStart && attempt > 0;
  const remainingPath = useMemo(() => live && usableFix ? remainingWalkingPath(route, usableFix, usableFix.at) : undefined, [live, route, usableFix]);
  const cue = routeCue(route, usableFix, now);
  const progress = !manualStart && !tracking.arrived ? walkingProgress(route, usableFix, now) : null;
  const building = destination?.stop.building;
  const arrived = !manualStart && tracking.arrived;
  const voice = useWalkingVoice(route, progress, arrived, live && !camera);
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
    : !manualStart && route && fix && fix.accuracy > 20 ? "GPS signal weak for AR Guidance."
    : !manualStart && route && fix && cue.kind === "location" ? "Waiting for a closer GPS fix."
    : "";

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
  useEffect(() => { if (route) onFit(route, live); }, [route, live, onFit]);

  const routeSummary = route && !arrived && route.metres > 0
    ? `${Math.round(route.metres)} m, ~${Math.max(1, Math.ceil(route.metres / 72))} min${route.roadPreview ? " (road preview)" : ""}`
    : null;

  return (
    <section aria-label="Walking navigation" className="z-20 flex max-h-[48%] shrink-0 flex-col border-t border-sep bg-surface lg:absolute lg:right-3 lg:top-3 lg:w-[384px] lg:max-h-[calc(100%-1.5rem)] lg:rounded-[28px] lg:border lg:shadow-lg">
      <div className="flex shrink-0 items-start justify-between gap-3 px-3 pt-3 pb-2 lg:px-5 lg:pt-5">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="truncate text-base font-semibold">
            {destination ? destination.label : "Walking navigation"}
          </h2>
          {routeSummary && <p className="text-sm font-medium text-label-2">{routeSummary}</p>}
        </div>
        <button type="button" aria-label="End navigation" onClick={onClose} className="press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2"><X size={19} aria-hidden /></button>
      </div>

      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-5 lg:px-5 lg:pb-5">
        {!to && (!destination || (!attempt && !manualStart)) && <form className="mt-1 space-y-2" onSubmit={(event) => { event.preventDefault(); start(); }}>
          <label className="block text-sm font-medium" htmlFor="walk-destination">Destination</label>
          <input className={fieldClass} id="walk-destination" list="walk-stops" value={query} onChange={(event) => { setQuery(event.target.value); setDestination(resolveWalkStop(event.target.value)); }} placeholder="Building, room or outdoor stop" />
          <datalist id="walk-stops">{WALK_STOPS.map((stop) => <option key={stop.id} value={stop.label} />)}</datalist>
          {query.trim() && !lookup && <p className="text-sm text-label-2">Choose a mapped stop or enter a campus room code.</p>}
          <button type="submit" disabled={!lookup} className="press btn btn-primary min-h-11 disabled:cursor-default disabled:opacity-60"><LocateFixed size={16} aria-hidden /> Start navigation</button>
        </form>}

        {to && !destination && <p role="status" className="mt-2 text-sm text-label-2">{routeMessages.missing_path}</p>}
        {destination && <div className="space-y-2.5">
          {cameraNotice && <div className="rounded-xl bg-surface-2 p-2.5 text-sm" role="status">{cameraNotice} Walking map is still active.</div>}
          {status && <p role="status" className="text-sm text-label-2">{status}</p>}

          {progress && <div className="rounded-2xl bg-surface-2 px-3 py-2.5" aria-label="Live walking progress">
            <p className="text-xs font-medium text-label-2">Next step</p>
            <p className="text-base font-semibold leading-snug">{progress.instruction}</p>
            <p className="text-sm text-label-2">{progress.nextDistance} m to next step</p>
            <p className="mt-1 text-sm font-medium">{progress.remaining} m remaining, approx. {Math.max(1, Math.ceil(progress.remaining / 72))} min</p>
          </div>}

          <div className="flex flex-wrap items-center gap-1.5">
            {route && !arrived && <button type="button" onClick={onFullscreen} className="press btn btn-plain min-h-10 px-3 py-1.5 text-xs" aria-pressed={fullscreen}>{fullscreen ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />}{fullscreen ? "Exit full screen" : "Full screen"}</button>}
            {live && route && !route.roadPreview && !route.approximateStart && !arrived && <button type="button" onClick={voice.toggle} aria-pressed={voice.enabled} className="press btn btn-plain min-h-10 px-3 py-1.5 text-xs">{voice.enabled ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />} Voice</button>}
            {arrived && building && hasInterior(building) && <button type="button" onClick={() => onIndoor(building, destination.room ?? null)} className="press btn btn-primary min-h-11">Open indoor map</button>}
            {!arrived && route && !route.roadPreview && !route.approximateStart && !manualStart && <button type="button" ref={cameraEntry} onClick={() => { setCameraNotice(""); setCamera(true); }} className="press btn btn-plain min-h-10 px-3 py-1.5 text-xs"><Camera size={15} aria-hidden /> AR Guidance</button>}
            {!arrived && route && !route.roadPreview && manualStart && demo && <button type="button" ref={cameraEntry} onClick={() => setCamera(true)} className="press btn btn-plain min-h-10 px-3 py-1.5 text-xs">Demo AR Guidance</button>}
            {!arrived && ((to && !attempt && !manualStart) || manualStart || (reading && reading.kind !== "fix" && reading.kind !== "finding" && reading.kind !== "paused" && reading.kind !== "unsupported")) &&
              <button type="button" onClick={start} className={`press btn ${!attempt && !manualStart ? "btn-primary" : "btn-plain"} min-h-10 px-3 py-1.5 text-xs`}><LocateFixed size={15} aria-hidden />{attempt ? "Retry location" : manualStart ? "Use my location" : "Start navigation"}</button>}
            {displayFix && !arrived && <button type="button" aria-pressed={following} onClick={() => onLocate(displayFix)} className={`press btn ${following ? "btn-tint" : "btn-plain"} min-h-10 px-3 py-1.5 text-xs`}><LocateFixed size={15} aria-hidden /> My location</button>}
            {route && !arrived && <button type="button" onClick={() => onOverview(route)} className="press btn btn-plain min-h-10 px-3 py-1.5 text-xs">Overview</button>}
          </div>
          {voice.message && <p role="status" className="text-sm text-label-2">{voice.message}</p>}

          {!arrived && (manualStart || (!route && (gpsIssue === "outside" || (reading && reading.kind !== "fix" && reading.kind !== "finding" && reading.kind !== "paused")))) && (
            <label className="block space-y-1 text-xs font-medium text-label-2">
              <span>Preview from a campus stop</span>
              <select
                aria-label="Preview from a campus stop"
                className={fieldClass}
                value={manualStart}
                onChange={(event) => {
                  setTracking(initialTracking);
                  setManualStart(event.target.value);
                  if (!event.target.value) setAttempt((current) => current + 1);
                }}
              >
                <option value="">Use live GPS location</option>
                {WALK_STOPS.map((stop) => <option key={stop.id} value={stop.id}>{stop.label}</option>)}
              </select>
            </label>
          )}

          {route && !route.roadPreview && route.points.length > 1 && !arrived && <details className="text-sm">
            <summary className="press min-h-11 cursor-pointer py-2 font-medium">Walking steps</summary>
            <ol className="list-decimal space-y-1 pl-5 text-label-2">{walkingSteps(route).map((step, index) => <li key={index}>{step}</li>)}</ol>
          </details>}
        </div>}

      </div>
      {camera && destination && <CameraDirections route={route} destination={destination.label} demoLocation={demo}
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
