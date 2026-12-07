"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, LocateFixed, MapPin, Maximize2, Minimize2, Volume2, VolumeX, X } from "lucide-react";
import { hasInterior } from "@/lib/data/interiors";
import { routeCue } from "@/lib/navigation/camera-guidance";
import {
  fixIssue, isOffWalkingRoute, mapLocationFix, remainingWalkingPath, resolveWalkStop, routeWalk, walkingProgress, walkingSteps, WALK_STOPS,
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
  denied: "Location is blocked. Allow it in browser settings or choose a starting point.",
  unavailable: "Location is unavailable. Try outdoors or choose a starting point.",
  timeout: "A location fix is taking longer than expected. Try outdoors or choose a starting point.",
  unsupported: "Live location needs HTTPS and a supported browser. Choose a starting point.",
};
const fixMessages = {
  stale: "Waiting for a fresh GPS fix.",
  inaccurate: "GPS accuracy is low. Try an open area.",
  outside: "You’re outside the mapped campus. Choose a starting point to preview the walk.",
};
const routeMessages = {
  missing_path: "This place has no mapped outdoor stop yet.",
  fix: "Waiting for a usable campus location.",
  off_path: "Your location is available, but this area has no connected mapped footpath. A walking route cannot start here yet.",
  disconnected: "There’s no continuous mapped path from this starting point.",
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
  const [attempt, setAttempt] = useState(startWithLocation && destination ? 1 : 0);
  const [manualStart, setManualStart] = useState(() => resolveWalkStop(from)?.stop.id ?? "");
  const [showManual, setShowManual] = useState(!!from);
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
    const pedestrian = routeWalk({ kind: "position", fix: displayFix }, destination, now);
    if (pedestrian.ok) return pedestrian;
    const preview = routeWalk({ kind: "position", fix: displayFix }, destination, now, true);
    return preview.ok ? preview : null;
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
    : gpsIssue === "inaccurate" && coarseResult?.ok ? "Approximate GPS. Showing route; move outdoors for AR."
    : gpsIssue ? fixMessages[gpsIssue]
    : route?.roadPreview ? destination?.stop.roadOnly ? "Road preview only. No mapped pedestrian approach to this destination. Use a safe walkway; arrival and AR are unavailable." : "Road preview only. Pedestrian access is not verified. Use a safe walkway; AR becomes available on a connected mapped footpath."
    : result && !result.ok ? routeMessages[result.reason]
    : !reading && locating ? locationMessages.finding
    : !manualStart && route && usableFix && isOffWalkingRoute(route, usableFix) ? "You’re off the route. Checking nearby mapped footpaths."
    : !manualStart && route && fix && fix.accuracy > 20 ? "GPS accuracy is too low for AR Guidance."
    : !manualStart && route && fix && cue.kind === "location" ? "Waiting for a more accurate fix at the outdoor stop."
    : cue.kind === "direction" ? "GPS ready"
    : manualStart && route ? "Route preview from the selected starting point."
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

  function onManualStart(value: string) {
    setCameraNotice("");
    setManualStart(value);
    setAttempt(0);
    setTracking(initialTracking);
    if (lookup) setDestination(lookup);
  }

  return (
    <section aria-label="Walking navigation" className="z-20 flex max-h-[48%] shrink-0 flex-col border-t border-sep bg-surface lg:absolute lg:right-3 lg:top-3 lg:w-[384px] lg:max-h-[calc(100%-1.5rem)] lg:rounded-[28px] lg:border lg:shadow-lg">
      <div className="flex shrink-0 items-start justify-between gap-3 px-3 pt-3 pb-2 lg:px-5 lg:pt-5">
        <div className="min-w-0">
          <h2 ref={heading} tabIndex={-1} className="text-base font-semibold">Walking navigation</h2>
            {destination && <p className="wrap-break-word text-sm text-label-2">{destination.label}</p>}
        </div>
        <button type="button" aria-label="End navigation" onClick={onClose} className="press grid size-11 shrink-0 place-items-center rounded-full bg-surface-2"><X size={19} aria-hidden /></button>
      </div>

      <div className="min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 lg:px-5 lg:pb-5">
        {!to && (!destination || !attempt && !manualStart) && <form className="mt-3 space-y-2" onSubmit={(event) => { event.preventDefault(); start(); }}>
          <label className="block text-sm font-medium" htmlFor="walk-destination">Destination</label>
          <input className={fieldClass} id="walk-destination" list="walk-stops" value={query} onChange={(event) => { setQuery(event.target.value); setDestination(resolveWalkStop(event.target.value)); }} placeholder="Building, room or outdoor stop" />
          <datalist id="walk-stops">{WALK_STOPS.map((stop) => <option key={stop.id} value={stop.label} />)}</datalist>
          {query.trim() && !lookup && <p className="text-sm text-label-2">Choose a mapped stop or enter a campus room code.</p>}
          <button type="submit" disabled={!lookup} className="press btn btn-primary min-h-11 disabled:cursor-default disabled:opacity-60"><LocateFixed size={16} aria-hidden /> Start navigation</button>
        </form>}

        {to && !destination && <p role="status" className="mt-2 text-sm text-label-2">{routeMessages.missing_path}</p>}
        {destination && <div className="space-y-2">
          {cameraNotice && <div className="rounded-xl bg-surface-2 p-3 text-sm" role="status">{cameraNotice} Walking map is still active.</div>}
          {destination.stop.building && <p className="text-xs text-label-2">{destination.stop.roadOnly ? "Road approach only. No mapped entrance." : "Ends at a nearby outdoor path, not a confirmed building entrance."}</p>}
          <div role="status" className="space-y-1 text-sm">
            {fix && Number.isFinite(fix.accuracy) && fix.accuracy > 0 && <p className="font-medium">Location received (accuracy: {Math.round(fix.accuracy)} m){gpsIssue === "inaccurate" ? ", approximate" : ""}</p>}
            {!attempt && !manualStart && to && <p className="text-label-2">Start navigation to locate yourself automatically.</p>}
            {route && !arrived && route.metres > 0 && <p className="font-medium">{Math.round(route.metres)} m {route.roadPreview ? "road preview" : "mapped route"}{route.usesBridge ? " via the lake footbridge" : ""}</p>}
            {status && <p className="text-label-2">{status}</p>}
          </div>

          {progress && <div className="rounded-2xl bg-surface-2 px-3 py-3" aria-label="Live walking progress">
            <p className="text-xs font-medium text-label-2">Next step</p>
            <p className="text-base font-semibold">{progress.instruction}</p>
            <p className="text-sm text-label-2">{progress.nextDistance} m to next step</p>
            <p className="mt-2 text-sm font-medium">{progress.remaining} m remaining, approx. {Math.max(1, Math.ceil(progress.remaining / 72))} min</p>
          </div>}

          <div className="flex flex-wrap items-center gap-2">
            {route && !arrived && <button type="button" onClick={onFullscreen} className="press btn btn-plain min-h-11" aria-pressed={fullscreen}>{fullscreen ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}{fullscreen ? "Exit navigation view" : "Full screen navigation"}</button>}
            {live && route && !route.roadPreview && !arrived && <button type="button" onClick={voice.toggle} aria-pressed={voice.enabled} className="press btn btn-plain min-h-11">{voice.enabled ? <Volume2 size={16} aria-hidden /> : <VolumeX size={16} aria-hidden />} Voice guidance</button>}
            {arrived && building && hasInterior(building) && <button type="button" onClick={() => onIndoor(building, destination.room ?? null)} className="press btn btn-primary min-h-11">Open indoor map</button>}
            {!arrived && route && !route.roadPreview && !manualStart && <button type="button" ref={cameraEntry} onClick={() => { setCameraNotice(""); setCamera(true); }} className="press btn btn-plain min-h-11"><Camera size={17} aria-hidden /> AR Guidance</button>}
            {!arrived && route && !route.roadPreview && manualStart && demo && <button type="button" ref={cameraEntry} onClick={() => setCamera(true)} className="press btn btn-plain min-h-11">Demo AR Guidance</button>}
            {!arrived && ((to && !attempt && !manualStart) || manualStart || (reading && reading.kind !== "fix" && reading.kind !== "finding" && reading.kind !== "paused" && reading.kind !== "unsupported")) &&
              <button type="button" onClick={start} className={`press btn ${!attempt && !manualStart ? "btn-primary" : "btn-plain"} min-h-11`}><LocateFixed size={16} aria-hidden />{attempt ? "Retry location" : manualStart ? "Use my location" : "Start navigation"}</button>}
            {displayFix && !arrived && <button type="button" aria-pressed={following} onClick={() => onLocate(displayFix)} className={`press btn ${following ? "btn-tint" : "btn-plain"} min-h-11`}><LocateFixed size={16} aria-hidden /> My location</button>}
            {route && !arrived && <button type="button" onClick={() => onOverview(route)} className="press btn btn-plain min-h-11">Route overview</button>}
            {!arrived && <button type="button" onClick={() => setShowManual((open) => !open)} aria-expanded={showManual} aria-controls="walk-start" className="press btn btn-plain min-h-11"><MapPin size={16} aria-hidden /> Starting point</button>}
          </div>
          {voice.message && <p role="status" className="text-sm text-label-2">{voice.message}</p>}

          <div id="walk-start" hidden={!showManual || arrived}>
            <label htmlFor="manual-walk-start" className="mb-1 block text-sm font-medium">Map preview starting point</label>
            <select id="manual-walk-start" className={fieldClass} value={manualStart} onChange={(event) => onManualStart(event.target.value)}>
              <option value="">Choose a mapped starting point</option>
              {WALK_STOPS.map((stop) => <option key={stop.id} value={stop.id}>{stop.label}</option>)}
            </select>
          </div>
          {route && !route.roadPreview && route.points.length > 1 && !arrived && <details className="text-sm">
            <summary className="press min-h-11 cursor-pointer py-3 font-medium">Walking steps</summary>
            <ol className="list-decimal space-y-1 pl-5 text-label-2">{walkingSteps(route).map((step, index) => <li key={index}>{step}</li>)}</ol>
            {building && <p className="mt-2 text-label-2">Outdoor stop: {destination.stop.label}.</p>}
          </details>}
        </div>}

      </div>
      {camera && destination && <CameraDirections route={route} destination={destination.label} demoLocation={demo}
        fix={usableFix} arrived={arrived} locationError={status === "GPS ready" ? "" : status} onFallback={(reason) => {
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
