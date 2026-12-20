"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, BookOpen, Box, Building2, Check, ChevronDown, ChevronUp, Coffee, RotateCcw, Dumbbell, Landmark, Layers, LocateFixed, Maximize2, Minimize2, Minus, Plus, PanelRight, Search, Route, SlidersHorizontal, MapPin, Navigation, X } from "lucide-react";
import dynamic from "next/dynamic";
import { CampusCanvas, type CanvasHandle } from "./CampusCanvas";
import { NavigationPanel } from "./NavigationPanel";
import { useWalkingLocation } from "./useWalkingLocation";
import { fixIssue, mapLocationFix, resolveWalkStop, type EN, type Fix, type MapWalk, type WalkRoute } from "@/lib/navigation/route";
import { CampusTour } from "./CampusTour";
import { CampusArEntry } from "./CampusArEntry";
import { InteriorView } from "@/components/inside/InteriorView";
import { defaultView, viewFor, type Pin3D } from "./Campus3D";
import type { Vec3 } from "@/components/map3d/CampusScene";
import { canUseWebGL } from "@/components/map3d/webgl";
import type { Mode } from "@/components/map3d/atmosphere";
import { useApp } from "@/lib/state";
import { PLACE_BY_ID, PLACES, ROOMS, ROOM_BY_CODE, findRoom, placeCenter, placeRadius, searchCampus, type PlaceKind, type Room } from "@/lib/data/campus";
import { CONSTRUCTION_ZONES } from "@/lib/data/construction";
import { COURSE_BY_ID } from "@/lib/data/academics";
import { canViewInside, findSpace, hasInterior } from "@/lib/data/interiors";
import { classesOn, TODAY_IDX } from "@/lib/schedule";
import { useCampus } from "@/lib/sync/CampusProvider";
import { SPRING, useMediaQuery } from "@/lib/hooks";
import { Pill } from "@/components/ui/kit";
import { campusTrip, tripExtent } from "@/lib/campus-trip";

// three.js loads only when the 3D view is opened, so the rest of the app stays light.
const Campus3D = dynamic(() => import("./Campus3D"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 grid place-items-center text-[0.9rem] font-semibold text-label-2" role="status">Loading 3D campus…</div>,
});

const KIND_META: Record<PlaceKind, { label: string; icon: typeof Building2; color: string }> = {
  teaching: { label: "Teaching", icon: BookOpen, color: "var(--accent)" },
  residence: { label: "Residence", icon: Building2, color: "var(--purple)" },
  sports: { label: "Sports", icon: Dumbbell, color: "var(--green)" },
  food: { label: "Food", icon: Coffee, color: "var(--orange)" },
  landmark: { label: "Landmarks", icon: Landmark, color: "var(--teal)" },
};
const ALL_KINDS = Object.keys(KIND_META) as PlaceKind[];

const floorOrder = (f: string) => (f === "Lower Ground" ? -1 : f === "Ground" ? 0 : f === "Outdoor" ? 0 : Number(f.replace(/\D/g, "")) || 0);
type InteriorDestination = { place: string; room: string | null };
type InteriorVisit =
  | { phase: "flying"; destination: InteriorDestination }
  | { phase: "revealing"; destination: InteriorDestination; direction: Vec3 }
  | { phase: "inside"; destination: InteriorDestination; direction?: Vec3 }
  | { phase: "returning"; destination: InteriorDestination; direction: Vec3 };

function modeForLocalTime(date = new Date()): Mode {
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= 6 * 60 && minutes < 17 * 60 + 30) return "day";
  if (minutes >= 17 * 60 + 30 && minutes < 19 * 60 + 30) return "sunset";
  return "night";
}

export function MapView({ embedded = false, initialFocus, initialWalk, onDestinationChange }: { embedded?: boolean; initialFocus?: string | null; initialWalk?: { to: string; from?: string } | null; onDestinationChange?: (destination: string | null) => void }) {
  const params = useSearchParams();
  const [openingFocus] = useState(initialFocus);
  const manualSelection = useRef(false);
  const reduceMotion = useReducedMotion();
  const disclosureTransition = {duration:reduceMotion ? 0 : 0.24,ease:[0.2,0.8,0.25,1] as const};
  const trip = useMemo(() => campusTrip(params.get("from"), params.get("via"), params.get("to"), params.get("outbound"), params.get("onward")), [params]);
  const [dismissedTrip, setDismissedTrip] = useState<string | null>(null);
  const [walking, setWalking] = useState(() => {
    const to = initialWalk?.to || params.get("walkTo") || "";
    const from = initialWalk?.from || params.get("walkFrom") || "";
    return to ? { to, from, startWithLocation: !from } : null;
  });
  const guide = useMotionValue(-1);
  const [walk, setWalk] = useState<MapWalk>({ route: null, fix: null });
  const [locateAttempt, setLocateAttempt] = useState(0);
  const [passiveFix, setPassiveFix] = useState<Fix | null>(null);
  const [passiveClock, setPassiveClock] = useState(0);
  const focusedLocateAttempt = useRef(0);
  const manualLocateRef = useRef(false);
  const [followLocation, setFollowLocation] = useState(true);
  const [courseUp, setCourseUp] = useState(false);
  const changeFollow = useCallback((following: boolean) => {
    setFollowLocation(following);
  }, []);
  const exploreMap = useCallback(() => changeFollow(false), [changeFollow]);
  const [walkFocus, setWalkFocus] = useState<{ point: EN; radius: number }>();
  const walkEntry = useRef<HTMLElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const tripKey = params.toString();

  useEffect(() => {
    if (!fullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);
  const activeTrip = walking || dismissedTrip === tripKey ? null : trip;
  const desktop = useMediaQuery("(min-width: 1024px)");
  const canvas = useRef<CanvasHandle>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [constructionId, setConstructionId] = useState<string | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [query, setQuery] = useState("");
  const [focusSearch, setFocusSearch] = useState(false);
  const [kinds, setKinds] = useState<Set<PlaceKind>>(new Set(ALL_KINDS));
  const [showRoute, setShowRoute] = useState(true);
  const { showToast } = useApp();
  const { data: campus } = useCampus();
  const [optionsOpen, setOptionsOpen] = useState(false);
  const optionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!optionsOpen) return;
    const close = (event: PointerEvent) => { if (!optionsRef.current?.contains(event.target as Node)) setOptionsOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOptionsOpen(false); };
    document.addEventListener("pointerdown", close); document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, [optionsOpen]);
  const [placeDetailsExpanded, setPlaceDetailsExpanded] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false); // the route / details card starts folded away so the map is clear
  const [view, setView] = useState<"2d" | "3d">(params.get("view") === "3d" ? "3d" : "2d");
  const [visited3d, setVisited3d] = useState(params.get("view") === "3d");
  const [ready3d,setReady3d] = useState(false);
  const mark3dReady = useCallback(()=>setReady3d(true),[]);
  const shownView = view === "3d" && ready3d ? "3d" : "2d";
  const pending3d = view === "3d" && !ready3d;
  const [mode3d, setMode3d] = useState<Mode | null>(["day", "sunset", "night"].includes(params.get("mode") ?? "") ? (params.get("mode") as Mode) : null);
  const [autoMode, setAutoMode] = useState<Mode>("day");
  useEffect(() => {
    const sync = () => setAutoMode(modeForLocalTime());
    sync();
    const id = window.setInterval(sync, 60_000);
    return () => window.clearInterval(id);
  }, []);
  const [names3d, setNames3d] = useState(false);
  const [flyNonce, setFlyNonce] = useState(0);
  const mode: Mode = mode3d ?? autoMode;
  // "View inside": a building's floors in their own viewer over the map (?inside=A1&room=A1-G03 opens it)
  const [visit, setVisit] = useState<InteriorVisit | null>(() => {
    const place = params.get("inside");
    return place && hasInterior(place) ? { phase: "inside", destination: { place, room: params.get("room") } } : null;
  });
  const entering = visit?.phase === "flying" || visit?.phase === "revealing";
  const inside = visit && visit.phase !== "flying" ? visit : null;
  const finishEntry = useCallback(() => {
    setVisit((current) => current?.phase === "revealing" ? { ...current, phase: "inside" } : current);
  }, []);
  const openInterior = useCallback((direction: Vec3) => {
    setVisit((current) => current?.phase === "flying" ? { ...current, phase: "revealing", direction } : current);
  }, []);
  const closeInterior = () => {
    setVisit((current) => {
      if (current?.phase === "returning") return current;
      if (!reduceMotion && current && current.phase !== "flying" && current.direction) {
        return { ...current, phase: "returning", direction: current.direction };
      }
      return null;
    });
  };
  const finishReturn = useCallback(() => {
    setVisit((current) => current?.phase === "returning" ? null : current);
  }, []);
  const flightPlace = visit && (visit.phase !== "inside" || visit.direction) ? visit.destination.place : null;
  const returning = visit?.phase === "returning";

  const viewRef = useRef<"2d" | "3d">("2d");
  useEffect(() => { viewRef.current = shownView; }, [shownView]);

  // ?cam=LY3 or ?cam=LY3:1.8:30 (place : distance scale : turn in degrees) opens the 3D map looking at a place
  const camParam = useMemo(() => {
    const raw = params.get("cam");
    if (!raw) return undefined;
    const [id, sc, az] = raw.split(":");
    const p = PLACE_BY_ID[id];
    return p ? viewFor(p, Number(sc) || 1, Number(az) || 0) : undefined;
  }, [params]);

  // a deep link (?focus= / ?q=) opened straight into 3D starts already looking at its place
  const deepView = useMemo(() => {
    const code = openingFocus ?? params.get("focus") ?? params.get("q");
    if (!code) return undefined;
    const r = findRoom(code);
    const id = r?.place ?? searchCampus(code, 1)[0]?.place.id;
    return id ? viewFor(PLACE_BY_ID[id]) : undefined;
  }, [params, openingFocus]);

  const inset = useCallback(() => (desktop ? { right: 400, bottom: 0 } : { top: 12, bottom: 24 }), [desktop]);

  const fitWalk = useCallback((route: WalkRoute, live = false) => {
    const points = route.preview?.points ?? route.points;
    const east = points.map(([e]) => e);
    const north = points.map(([, n]) => n);
    const point: EN = [(Math.min(...east) + Math.max(...east)) / 2, (Math.min(...north) + Math.max(...north)) / 2];
    const radius = Math.max(22, ...points.map(([e, n]) => Math.hypot(e - point[0], n - point[1])));
    setWalkFocus({ point, radius });
    if (!live) canvas.current?.focus(point, radius, desktop ? { right: 400, top: 12, bottom: 12 } : { top: 12, bottom: 24 }, {
      width: Math.max(...east) - Math.min(...east), height: Math.max(...north) - Math.min(...north),
    });
  }, [desktop]);

  const overviewWalk = useCallback((route: WalkRoute) => {
    changeFollow(false);
    fitWalk(route);
  }, [changeFollow, fitWalk]);

  const focusLocation = useCallback((fix: Fix) => {
    changeFollow(true);
    const radius = Math.max(45, fix.accuracy * 1.5);
    setWalkFocus({ point: fix.point, radius });
    canvas.current?.focus(fix.point, radius, inset());
  }, [inset, changeFollow]);

  const onPassiveFix = useCallback((next: Fix, now: number) => {
    setPassiveFix(next);
    setPassiveClock(now);
  }, []);
  const passiveReading = useWalkingLocation(locateAttempt > 0 && !walking, locateAttempt, onPassiveFix);
  const passiveNow = Math.max(passiveClock, passiveFix?.at ?? 0);
  const passiveIssue = passiveFix ? fixIssue(passiveFix, passiveNow) : null;
  const passiveDisplayFix = useMemo(() => passiveFix ? mapLocationFix(passiveFix, passiveNow) : null, [passiveFix, passiveNow]);
  const activeWalk = useMemo<MapWalk | undefined>(
    () => (walking ? walk : passiveDisplayFix ? { route: null, fix: passiveDisplayFix } : undefined),
    [walking, walk, passiveDisplayFix],
  );

  useEffect(() => {
    let cancelled = false;
    navigator.permissions?.query?.({ name: "geolocation" }).then((status) => {
      if (!cancelled && status.state === "granted") setLocateAttempt((n) => (n === 0 ? 1 : n));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (walking || !passiveDisplayFix || !locateAttempt || focusedLocateAttempt.current === locateAttempt) return;
    focusedLocateAttempt.current = locateAttempt;
    manualLocateRef.current = false;
    focusLocation(passiveDisplayFix);
  }, [walking, passiveDisplayFix, locateAttempt, focusLocation]);

  useEffect(() => {
    if (walking || !manualLocateRef.current) return;
    if (passiveReading?.kind === "denied") {
      manualLocateRef.current = false;
      showToast("Location is blocked. Allow it in browser settings.");
    } else if (passiveReading?.kind === "unsupported") {
      manualLocateRef.current = false;
      showToast("Live location needs HTTPS and a supported browser.");
    } else if (passiveReading?.kind === "timeout" || passiveReading?.kind === "unavailable") {
      manualLocateRef.current = false;
      showToast("Waiting for GPS signal. Try an open area.");
    } else if (passiveFix && !passiveDisplayFix) {
      manualLocateRef.current = false;
      if (passiveIssue === "outside") showToast("You appear to be outside the mapped XMUM campus.");
      else showToast(`GPS accuracy is low (±${Math.round(passiveFix.accuracy)} m). Try an open area.`);
    }
  }, [walking, passiveReading, passiveFix, passiveDisplayFix, passiveIssue, showToast]);

  const handleLocateMe = useCallback(() => {
    if (walking) {
      if (walk.fix) focusLocation(walk.fix);
      return;
    }
    changeFollow(true);
    if (passiveDisplayFix) {
      focusLocation(passiveDisplayFix);
      return;
    }
    manualLocateRef.current = true;
    focusedLocateAttempt.current = 0;
    setLocateAttempt((n) => n + 1);
  }, [walking, walk.fix, passiveDisplayFix, changeFollow, focusLocation]);

  const choose = useCallback((placeId: string | null, r: Room | null = null, fly = true, initial = false) => {
    if (!initial) { manualSelection.current = true; onDestinationChange?.(r?.code ?? placeId); }
    setDismissedTrip(tripKey);
    if (placeId) setConstructionId(null);
    setSelected(placeId);
    setRoom(r);
    setPlaceDetailsExpanded(false);
    if (placeId) setPanelOpen(true);
    if (placeId && fly) {
      const p = PLACE_BY_ID[placeId];
      if (viewRef.current === "2d") canvas.current?.focus(placeCenter(p), Math.max(placeRadius(p), 22), inset());
      else setFlyNonce((n) => n + 1);
    }
  }, [inset, tripKey, onDestinationChange]);

  // deep links: /hub?section=map&focus=A3-601 or &q=library
  const focusParam = openingFocus ?? params.get("focus");
  const qParam = params.get("q");
  useEffect(() => {
    const code = focusParam ?? qParam;
    if (!code || walking || trip || (onDestinationChange && manualSelection.current)) return;
    const timer = setTimeout(() => {
      if (onDestinationChange && manualSelection.current) return;
      const r = findRoom(code);
      if (r) { choose(r.place, r, true, true); return; }
      if (Object.hasOwn(PLACE_BY_ID, code)) { choose(code, null, true, true); return; }
      const hit = searchCampus(code, 1)[0];
      if (hit) choose(hit.place.id, hit.type === "room" ? hit.room : null, true, true);
    }, 450); // let the map finish its first fit so the fly-to reads as a deliberate move
    return () => clearTimeout(timer);
  }, [focusParam, qParam, choose, walking, trip, onDestinationChange]);

  useEffect(() => {
    if (!activeTrip || view !== "2d") return;
    const timer = setTimeout(() => {
      setPanelOpen(false);
      const extent = tripExtent(activeTrip);
      canvas.current?.focus(extent.center, extent.radius, { top: 12, bottom: 145 });
    }, 250);
    return () => clearTimeout(timer);
  }, [activeTrip, view]);

  const results = useMemo(() => (query.trim() ? searchCampus(query, 7) : []), [query]);

  const route = useMemo(() => classesOn(TODAY_IDX, campus.classes).filter((c) => c.status !== "cancelled"), [campus.classes]);
  const pins = useMemo(() => {
    const list: { id: string; place: string; at: [number, number]; label: string; tone?: "accent" | "green" | "orange" }[] = [];
    if (activeTrip) {
      activeTrip.stops.forEach((s,i) => {
        const existing = list.find(p => p.place === s.place.id);
        if (existing) existing.label += "/" + (i+1);
        else list.push({ id: "trip-"+i, place: s.place.id, at: s.at, label: String(i+1), tone: "accent" });
      });
      return list;
    }
    if (showRoute && !walking) {
      const seen = new Map<string, string[]>();
      route.forEach((c, i) => {
        const r = ROOM_BY_CODE[c.room];
        if (!r) return;
        seen.set(r.place, [...(seen.get(r.place) ?? []), String(i + 1)]);
      });
      seen.forEach((labels, place) => list.push({ id: "route-" + place, place, at: placeCenter(PLACE_BY_ID[place]), label: labels.join("") === labels[0] ? labels[0] : labels[0], tone: "green" }));
    }
    const walkBuilding = walking ? resolveWalkStop(walking.to)?.stop.building : undefined;
    const pinPlace = selected ?? (walkBuilding && Object.hasOwn(PLACE_BY_ID, walkBuilding) ? walkBuilding : null);
    if (pinPlace) list.push({ id: "sel", place: pinPlace, at: placeCenter(PLACE_BY_ID[pinPlace]), label: room ? room.code.split("-")[1] ?? "S" : pinPlace, tone: "accent" });
    return list;
  }, [route, showRoute, selected, room, activeTrip, walking]);

  const pins3d = useMemo<Pin3D[]>(() => pins.map((p) => ({ id: p.id, place: p.place, label: p.label, tone: p.tone === "green" ? "green" : "accent" })), [pins]);
  const focusConstruction = useCallback((zoneId: string) => {
    const zone = CONSTRUCTION_ZONES.find((z) => z.id === zoneId);
    if (!zone) return;
    setConstructionId(zone.id);
    if (viewRef.current === "2d") canvas.current?.focus(zone.center, 72, inset());
    else setWalkFocus({ point: zone.center, radius: 75 });
  }, [inset]);
  const activeConstruction = constructionId ? CONSTRUCTION_ZONES.find((z) => z.id === constructionId) ?? null : null;

  const place = selected ? PLACE_BY_ID[selected] : null;
  const rooms = place ? ROOMS.filter((r) => r.place === place.id).sort((a, b) => floorOrder(a.floor) - floorOrder(b.floor)) : [];

  const toggleKind = (k: PlaceKind) => setKinds((s) => { const n = new Set(s); if (n.has(k)) { if (n.size > 1) n.delete(k); } else n.add(k); return n; });

  const panelVisible = panelOpen && !activeTrip && !walking;
  const compactPlace = panelVisible && !!place;
  const expandedPanel = panelVisible && (!place || placeDetailsExpanded);
  const showInside = (event: MouseEvent<HTMLButtonElement>) => {
    if (!place || entering || returning) return;
    // Safari does not focus a clicked button automatically.
    event.currentTarget.focus({ preventScroll: true });
    const destination = { place: place.id, room: room && findSpace(room.code, place.id) ? room.code : null };
    if (shownView === "3d" && !reduceMotion) {
      setVisit({ phase: "flying", destination });
      void import("@/components/inside/InteriorScene").catch(() => {});
    } else {
      setVisit({ phase: "inside", destination });
    }
  };
  function startWalk(to: string, entry: HTMLElement, startWithLocation: boolean) {
    changeFollow(true);
    walkEntry.current = entry;
    setOptionsOpen(false);
    setWalking({ to, from: "", startWithLocation });
  }

  function closeWalk(restoreFocus = true) {
    changeFollow(true);
    setCourseUp(false);
    setFullscreen(false);
    setWalking(null);
    setWalk({ route: null, fix: null });
    setWalkFocus(undefined);
    if (restoreFocus) requestAnimationFrame(() => {
      const entry = walkEntry.current;
      if (entry?.isConnected) entry.focus({ preventScroll: true });
      if (document.activeElement !== entry) document.getElementById("campus-map-search")?.focus({ preventScroll: true });
    });
  }

  function openWalkInterior(place: string, code: string | null) {
    const space = code && findSpace(code, place);
    closeWalk(false);
    setVisit({ phase: "inside", destination: { place, room: space ? code : null } });
  }

  const closePlace = () => { choose(null); setPanelOpen(false); };
  const toggleRoutePanel = () => {
    if (activeTrip) { setDismissedTrip(tripKey); setPanelOpen(true); }
    else if (panelOpen) setPanelOpen(false);
    else { choose(null); setPanelOpen(true); }
  };

  return (
    <div
      data-map-walking={walking ? "true" : undefined}
      data-map-fullscreen={fullscreen || undefined}
      className={`flex flex-col overflow-hidden ${embedded && !fullscreen ? "map-height-transition" : ""} ${fullscreen ? "fixed inset-0 z-[70] h-dvh w-screen rounded-none" : `relative ${embedded ? `${walking ? "h-[clamp(480px,76svh,680px)]" : expandedPanel ? "h-[calc(clamp(430px,67svh,630px)+160px)]" : "h-[clamp(430px,67svh,630px)]"} rounded-[24px] lg:h-[720px] lg:max-h-[78dvh] lg:min-h-[620px]` : "h-[calc(100dvh)]"}`}`}
      style={{ background: "var(--bg)" }}
      onKeyDown={(event) => { if (event.key === "Escape" && entering) { event.stopPropagation(); closeInterior(); } }}
    >
      {/* Controls live outside the interactive canvas. Only map navigation overlays the scene. */}
      <div className="relative z-30 @container shrink-0 border-b border-sep bg-surface p-2 sm:p-3" data-map-toolbar="true" style={fullscreen ? { paddingTop: "max(0.5rem, env(safe-area-inset-top))" } : undefined}>
        <div className="flex flex-col gap-2 @min-[560px]:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
        {fullscreen && walking && <div className="min-w-0 flex-1 px-2"><p className="text-sm font-semibold">Walking navigation</p><p className="text-xs text-label-2">Campus map</p></div>}
        <div className={`relative min-w-0 flex-1 ${fullscreen && walking ? "hidden" : ""}`}>
          <label className="glass flex h-11 items-center gap-2 rounded-full pl-3 pr-1.5 focus-within:ring-2 focus-within:ring-accent">
            <Search size={18} className="text-label-2" />
            <input id="campus-map-search" value={query} onFocus={() => setFocusSearch(true)} onBlur={() => setTimeout(() => setFocusSearch(false), 150)} onChange={(e) => setQuery(e.target.value)} placeholder="Search campus" aria-label="Search campus" className="min-w-0 flex-1 bg-transparent py-2 text-[0.9rem] outline-none placeholder:text-label-2" />
            {query && <button aria-label="Clear" onClick={() => setQuery("")} className="press grid h-9 w-9 place-items-center rounded-full bg-surface-3"><X size={16} /></button>}
          </label>
          <AnimatePresence>
            {focusSearch && results.length > 0 && (
              <motion.ul initial={{ opacity: 0, y: reduceMotion?0:-6, scale: reduceMotion?1:0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: reduceMotion?0:-6 }} transition={disclosureTransition} className="glass-thick absolute inset-x-0 top-[48px] z-20 overflow-hidden rounded-3xl p-1.5" style={{ transformOrigin: "top left" }}>
                {results.map((h, i) => (
                  <li key={i}>
                    <button onMouseDown={(e) => e.preventDefault()} onClick={() => { if (h.type === "room") choose(h.place.id, h.room); else choose(h.place.id); setQuery(""); }} className="press-row flex w-full min-h-[52px] items-center gap-3 rounded-2xl px-3 text-left">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `color-mix(in srgb, ${KIND_META[h.place.kind].color} 18%, transparent)`, color: KIND_META[h.place.kind].color }}>{(() => { const I = KIND_META[h.place.kind].icon; return <I size={16} />; })()}</span>
                      <span className="min-w-0"><span className="block truncate text-[0.95rem] font-semibold tracking-[-0.01em]">{h.type === "room" ? `${h.room.code}, ${h.room.name}` : h.place.name}</span><span className="t-caption block truncate">{h.type === "room" ? `${h.place.name}, ${h.room.floor}` : h.place.blurb}</span></span>
                    </button>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFullscreen((v) => !v)}
          aria-pressed={fullscreen}
          aria-label={fullscreen ? "Exit full screen" : "Full screen map"}
          title={fullscreen ? "Exit full screen" : "Full screen map"}
          className="press glass grid h-[44px] w-[44px] place-items-center rounded-full"
          style={{ color: fullscreen ? "var(--accent)" : "var(--label)" }}
        >
          {fullscreen ? <Minimize2 size={20} strokeWidth={1.75} /> : <Maximize2 size={20} strokeWidth={1.75} />}
        </button>
        {!walking && <button onClick={toggleRoutePanel} aria-pressed={panelVisible} aria-label={panelOpen ? "Hide route and places" : "Show route and places"} title={panelOpen ? "Hide route and places" : "Show route and places"} className={`press glass ${activeTrip ? "grid" : "hidden lg:grid"} h-[44px] w-[44px] place-items-center rounded-full`} style={{ color: panelOpen ? "var(--accent)" : "var(--label)" }}>
          <PanelRight size={20} strokeWidth={1.75} />
        </button>}
      </div>

        </div>
        <div className={`flex items-center justify-between gap-2 ${fullscreen && walking ? "hidden" : ""}`}>
          <div className="flex min-w-0 items-center gap-1.5">
          <div role="tablist" aria-label="Map view" className="flex shrink-0 items-center rounded-full bg-surface-3">
            {(["2d", "3d"] as const).map((v) => (
              <button key={v} data-live-control={v === "2d" ? "map_2d" : "map_3d"} role="tab" aria-selected={view === v} onClick={() => { if (v === view) return; if (v === "3d" && !canUseWebGL()) { showToast("3D needs WebGL2, which this browser doesn't offer"); return; } setVisit(null); setView(v); if (v === "3d") { setVisited3d(true); if (walking && walk.route) fitWalk(walk.route); else if (selected) setFlyNonce((n) => n + 1); } }} className="press relative isolate grid h-11 w-12 max-[370px]:w-11 shrink-0 place-items-center rounded-full text-[0.8rem] font-semibold uppercase" style={{ color: view === v ? "var(--accent-fg)" : "var(--label-2)" }}>{view===v && <motion.span layoutId="map-view-active" transition={disclosureTransition} className="absolute inset-0 -z-10 rounded-full bg-accent"/>}{v}</button>
            ))}
          </div>
          <CampusTour place={place?.id} room={room?.code} />
          <CampusArEntry mode={mode} />
          </div>
          <div ref={optionsRef} className="relative shrink-0">
            <button type="button" aria-label="Map options" aria-expanded={optionsOpen} aria-controls="map-options" title="Map options" onClick={() => setOptionsOpen(v => !v)} className="press glass grid h-11 w-11 place-items-center rounded-full" style={{ color: optionsOpen ? "var(--accent)" : "var(--label)" }}><SlidersHorizontal size={20} strokeWidth={1.75}/></button>
            <AnimatePresence initial={false}>{optionsOpen && <motion.div initial={{opacity:0,y:reduceMotion?0:-6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:reduceMotion?0:-6,pointerEvents:"none"}} transition={disclosureTransition} id="map-options" className="absolute right-0 top-[50px] z-50 w-[min(270px,75vw)] max-h-[45dvh] overflow-auto rounded-2xl border border-sep bg-surface p-3 shadow-lg" aria-label="Map options">
              <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Map options</h3><button aria-label="Close map options" onClick={()=>setOptionsOpen(false)} className="press grid h-8 w-8 place-items-center rounded-full bg-surface-2"><X size={16}/></button></div>
              {view === "2d" && <><p className="mb-1 text-xs text-label-2">Show places</p>{ALL_KINDS.map(k => { const m=KIND_META[k];const Icon=m.icon;return <button key={k} type="button" aria-pressed={kinds.has(k)} onClick={()=>toggleKind(k)} className="press-row flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm"><Icon size={17} style={{color:m.color}}/><span className="flex-1">{m.label}</span>{kinds.has(k)&&<Check size={16} className="text-accent"/>}</button>;})}</>}
              <button type="button" onClick={(event) => startWalk("", event.currentTarget, true)} className="press-row flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm"><Navigation size={17} aria-hidden /> Walking directions</button>
              {!walking && <button onClick={()=>setShowRoute(v=>!v)} aria-pressed={showRoute} className="press-row flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm"><Layers size={17}/><span className="flex-1">My classes today</span>{showRoute&&<Check size={16} className="text-accent"/>}</button>}
              {view === "3d" && <button onClick={()=>setNames3d(v=>!v)} aria-pressed={names3d} className="press-row flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm"><MapPin size={17}/><span className="flex-1">Building names</span>{names3d&&<Check size={16} className="text-accent"/>}</button>}
              <div className="mt-2 border-t border-sep pt-2"><p className="mb-1 text-xs text-label-2">AR / 3D scene</p><div className="grid grid-cols-2 gap-1">{([null,"day","sunset","night"] as const).map(value=><button key={value??"auto"} onClick={()=>setMode3d(value)} aria-pressed={mode3d===value} className="press min-h-10 rounded-xl bg-surface-2 px-2 text-xs font-medium capitalize" style={{background:mode3d===value?"var(--accent-soft)":undefined,color:mode3d===value?"var(--accent)":undefined}}>{value??"Auto"}</button>)}</div></div>
              <button onClick={()=>{exploreMap();choose(null);canvas.current?.reset();setOptionsOpen(false);}} className="press-row mt-2 flex min-h-10 w-full items-center gap-2 rounded-xl px-2 text-left text-sm"><RotateCcw size={20} strokeWidth={1.75} aria-hidden/>Reset map</button>
            </motion.div>}</AnimatePresence>
          </div>
        </div>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
      <div data-campus-map-viewport="true" className="relative @container min-h-0 flex-1 overflow-hidden">
      {/* The 3D scene is parked (paused, hidden) when you switch back to 2D, not unmounted: it re-opens instantly and its HTML labels never tear down mid-render. */}
      {visited3d && (
        <div data-map-layer="3d" className={`map-layer absolute inset-0 ${shownView === "3d" ? "z-[2] opacity-100" : "z-[2] opacity-0 pointer-events-none"}`} inert={shownView !== "3d"} aria-hidden={shownView !== "3d"}>
        <Campus3D
          paused={view !== "3d" || Boolean(flightPlace && (visit?.phase === "revealing" || visit?.phase === "inside"))}
          mode={mode} labels={names3d} selected={selected} pins={pins3d} flyNonce={flyNonce} rightInset={desktop && (panelVisible || walking) ? 400 : 0}
          walk={activeWalk}
          walkFocus={walking || followLocation || constructionId ? walkFocus : undefined}
          initialView={camParam ?? (selected ? viewFor(PLACE_BY_ID[selected]) : deepView) ?? defaultView(desktop, panelOpen)}
          intro={!(camParam || selected || deepView || walking)}
          onExplore={exploreMap}
          onSelect={(id) => choose(id, null)}
          onSelectConstruction={focusConstruction}
          onReady={mark3dReady}
          flightPlace={flightPlace}
          flying={visit?.phase === "flying"}
          returning={returning}
          onReturned={finishReturn}
          entryInset={{ right: desktop && panelVisible ? 400 : 0, bottom: 0 }}
          onApproach={openInterior}
          onFail={() => {
            setVisit((current) => current && current.phase !== "returning" ? { phase: "inside", destination: current.destination } : null);
            setView("2d");
            setVisited3d(false);
            setReady3d(false);
            showToast("3D map isn't available on this device. Showing the 2D map.");
          }}
        />
        </div>
      )}
      <div data-map-layer="2d" className={`map-layer absolute inset-0 ${shownView === "2d" ? "z-[1] opacity-100" : "invisible z-[1] opacity-0 pointer-events-none"}`} inert={shownView !== "2d"} aria-hidden={shownView !== "2d"}><CampusCanvas ref={canvas} onReady={setCanvasReady} furniture inset={(panelVisible || walking) && desktop ? { right: 400, top: 12 } : { top: 12, bottom: 34 }} selected={selected} kinds={kinds} pins={pins} guide={guide} walk={activeWalk} follow={(!!walking || (locateAttempt > 0 && !!passiveDisplayFix)) && shownView === "2d" && followLocation} courseUp={courseUp} onExplore={exploreMap} onSelect={(id) => { if (id && walking) exploreMap(); choose(id, null); }} onSelectConstruction={focusConstruction} /></div>
      {!walking && !activeTrip && CONSTRUCTION_ZONES.length > 0 && (
        <button
          type="button"
          onClick={() => focusConstruction(CONSTRUCTION_ZONES[0].id)}
          className="press glass-thick absolute left-3 top-3 z-10 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-red/25 px-3 py-1.5 text-xs font-semibold text-red"
          data-construction-toggle="true"
          aria-expanded={Boolean(activeConstruction)}
        >
          <AlertTriangle size={14} aria-hidden="true" />
          <span>Road block near D2 and D6</span>
        </button>
      )}
      <AnimatePresence>
        {activeConstruction && !walking && (
          <motion.section
            key={activeConstruction.id}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            transition={disclosureTransition}
            aria-label="Campus construction notice"
            className="glass-thick absolute left-3 top-14 z-20 w-[min(340px,calc(100%-1.5rem))] rounded-2xl border border-red/25 p-3.5 shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="t-eyebrow text-red">Construction notice</p>
                <h3 className="mt-0.5 text-sm font-semibold text-label">{activeConstruction.title}</h3>
              </div>
              <button type="button" onClick={() => setConstructionId(null)} aria-label="Close construction notice" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3"><X size={15} /></button>
            </div>
            <p className="t-caption mt-1.5">{activeConstruction.summary}</p>
            <p className="mt-1.5 text-xs font-medium text-label">{activeConstruction.detour}</p>
            <p className="mt-2 text-[0.7rem] text-label-2">Source: {activeConstruction.source}</p>
          </motion.section>
        )}
      </AnimatePresence>
      <AnimatePresence>{pending3d && <motion.div role="status" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={disclosureTransition} className="glass-thick pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full px-3 py-2 text-xs font-medium">Preparing 3D map</motion.div>}</AnimatePresence>
      {!walking && locateAttempt > 0 && (passiveReading?.kind === "finding" || passiveIssue === "outside" || (passiveFix && !passiveDisplayFix)) && (
        <div role="status" className="glass-thick pointer-events-none absolute left-3 top-3 z-10 rounded-full px-3 py-1.5 text-xs font-medium text-label">
          {passiveIssue === "outside"
            ? "Outside mapped campus"
            : passiveFix && !passiveDisplayFix
              ? `GPS accuracy ±${Math.round(passiveFix.accuracy)} m`
              : "Finding your location…"}
        </div>
      )}

      {activeTrip && view === "2d" && <section aria-label="Campus trip preview" className="glass-thick absolute bottom-3 left-3 right-3 z-20 rounded-2xl p-3 sm:left-auto sm:w-[340px]">
        <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Your campus trip</h2><button type="button" aria-label="Close trip preview" onClick={() => { setDismissedTrip(tripKey); canvas.current?.reset(); }} className="press grid h-8 w-8 place-items-center rounded-full bg-surface-2"><X size={15}/></button></div>
        <div className="mt-1 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-start gap-1 text-center">
          {activeTrip.stops.map((s,i) => <div key={i} className="contents">{i>0 && <span className="pt-2 text-[0.68rem] text-label-2">{i===1?activeTrip.outbound:activeTrip.onward}m</span>}<div className="min-w-0"><span className="mx-auto grid h-6 w-6 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-fg">{i+1}</span><p className="mt-1 break-words text-xs font-medium">{s.code==="CANTEEN"?"D6":s.code}</p></div></div>)}
        </div>
        <p className="mt-2 text-xs text-label-2">Estimated walk times. The lake footbridge is marked on the map. Pins are locations, not verified walking directions.</p>
      </section>}

      {/* Zoom + attribution */}
      {shownView === "2d" && walking && walk.fix && <button type="button" aria-pressed={courseUp} aria-label="Travel direction up" title={courseUp && walk.fix.course === undefined ? "Waiting for reliable travel direction; north up" : "Toggle travel direction up"} onClick={() => { setCourseUp(v => !v); changeFollow(true); }} className="press glass absolute right-3 top-3 z-10 flex min-h-11 items-center gap-2 rounded-full px-3 text-xs font-semibold lg:right-[416px]"><Navigation size={16} strokeWidth={1.75} style={{ transform: `rotate(${courseUp && followLocation && walk.fix.course !== undefined ? -walk.fix.course : 0}deg)` }} aria-hidden />{courseUp ? walk.fix.course !== undefined && followLocation ? "Travel up" : "Waiting for direction" : "North up"}</button>}
      {shownView === "2d" && <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-2 lg:bottom-5">
        <div className="glass flex flex-col overflow-hidden rounded-2xl">
          <button data-live-control="zoom_in" aria-label="Zoom in" onClick={() => { exploreMap(); canvas.current?.zoomBy(1.6); }} className="press-row grid h-11 w-11 place-items-center"><Plus size={20} strokeWidth={1.75} /></button>
          <span className="mx-2 h-px bg-sep" />
          <button data-live-control="zoom_out" aria-label="Zoom out" onClick={() => { exploreMap(); canvas.current?.zoomBy(1 / 1.6); }} className="press-row grid h-11 w-11 place-items-center"><Minus size={20} strokeWidth={1.75} /></button>
          {!walking && <>
          <span className="mx-2 h-px bg-sep" />
          <button title="Reset view" aria-label="Reset view" onClick={() => { exploreMap(); choose(null); canvas.current?.reset(); }} className="press-row grid h-11 w-11 place-items-center"><RotateCcw size={20} strokeWidth={1.75} aria-hidden /></button>
          </>}
        </div>
      </div>}
      {!activeTrip && (!walking || walk.fix) && (
        <button
          type="button"
          onClick={handleLocateMe}
          aria-label="My location"
          aria-pressed={followLocation && !!(walking ? walk.fix : passiveDisplayFix)}
          title="My location"
          className={`press glass absolute bottom-3 right-3 z-10 grid h-11 w-11 place-items-center rounded-full shadow-md lg:bottom-5 ${panelVisible || walking ? "lg:right-[412px]" : ""}`}
          style={{ color: followLocation && (walking ? walk.fix : passiveDisplayFix) ? "var(--accent)" : "var(--label)" }}
        >
          <LocateFixed size={20} strokeWidth={1.75} aria-hidden />
        </button>
      )}
      {shownView === "2d" && <p className={`glass pointer-events-none absolute bottom-3 left-[64px] z-10 rounded-xl px-2 py-1 text-[0.65rem] leading-tight text-label-2 lg:bottom-5 ${walking && !walk.fix ? "right-3 w-fit" : "max-w-[calc(100%-8.5rem)]"}`}>Map © OpenStreetMap contributors.<span className="hidden sm:inline"> Demo building and room details.</span></p>}
      </div>
      {!activeTrip && !walking && <div className="relative h-[65px] shrink-0 overflow-hidden border-t border-sep bg-surface lg:hidden"><AnimatePresence initial={false}>
      {!compactPlace && <motion.button key="route-summary" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}} transition={disclosureTransition} type="button" onClick={toggleRoutePanel} aria-expanded={panelVisible} aria-controls="campus-details-panel" className="press-row absolute inset-0 flex items-center gap-3 bg-surface px-3 text-left" data-route-summary="true">
        <Route size={19} className="shrink-0 text-accent"/>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">Today’s route</span>
        <span className="shrink-0 text-xs text-label-2">{route.length === 0 ? "No classes" : `${route.length} ${route.length === 1 ? "class" : "classes"}`}</span>
        {panelVisible ? <ChevronDown size={17}/> : <ChevronUp size={17}/>}
      </motion.button>}

      {compactPlace && place && <motion.section key="place-summary" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,pointerEvents:"none"}} transition={disclosureTransition} aria-label="Selected place" data-compact-place="true" className="absolute inset-0 bg-surface p-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={()=>setPlaceDetailsExpanded(v=>!v)} aria-expanded={placeDetailsExpanded} aria-controls="campus-details-panel" aria-label={placeDetailsExpanded ? "Hide building details" : "Show building details"} className="press-row flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl text-left">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">{(()=>{const Icon=KIND_META[place.kind].icon;return <Icon size={18}/>;})()}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{room ? room.code : place.name}</span><span className="block truncate text-xs text-label-2">{room ? `${place.name}, ${room.floor}` : place.approximate ? "Approximate location" : `${rooms.length} ${rooms.length===1?"room":"rooms"}`}</span></span>
            {placeDetailsExpanded ? <ChevronDown size={15} className="shrink-0 text-label-2"/> : <ChevronUp size={15} className="shrink-0 text-label-2"/>}
          </button>
          <button type="button" onClick={(event) => startWalk(room?.code ?? place.id, event.currentTarget, true)}
            aria-label="Start navigation" title="Start navigation" className="press grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><Navigation size={18} aria-hidden /></button>
          {canViewInside(place.id, room?.code) && <button type="button" onClick={showInside} aria-disabled={entering || returning} aria-label={room && findSpace(room.code,place.id) ? `View ${room.code} inside` : "View inside"} className="press btn btn-primary min-h-11 shrink-0 gap-1.5 px-3 text-xs"><Box size={16}/>Inside</button>}
          <button type="button" aria-label="Close selected place" title="Close selected place" onClick={closePlace} className="press grid h-11 w-9 shrink-0 place-items-center rounded-full text-label-2"><X size={18}/></button>
        </div>
      </motion.section>}
      </AnimatePresence></div>}

      {/* Desktop side card; on phones an in-flow bounded disclosure, never an overlay. */}
      <AnimatePresence>
      {panelVisible && (desktop || expandedPanel) && <motion.aside
        key="panel"
        initial={desktop ? {opacity:0} : {opacity:0,height:0}} animate={desktop ? {opacity:1} : {opacity:1,height:"auto"}} exit={desktop ? {opacity:0} : {opacity:0,height:0}} transition={disclosureTransition}
        id="campus-details-panel"
        className="relative z-20 max-h-[min(200px,36%)] shrink-0 overflow-y-auto overscroll-contain border-t border-sep bg-surface lg:absolute lg:bottom-3 lg:right-3 lg:top-3 lg:flex lg:w-[384px] lg:max-h-none lg:flex-col lg:overflow-hidden lg:rounded-[28px] lg:border lg:shadow-lg"
        aria-label="Place details"
      >
        <AnimatePresence mode="wait" initial={false}>
          {place ? (
            <motion.div key={place.id} initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduceMotion ? 0 : -4 }} transition={disclosureTransition} className="flex min-h-0 flex-1 flex-col">
              <div className="hidden items-start gap-3 lg:flex lg:p-5 lg:pb-3">
                <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `color-mix(in srgb, ${KIND_META[place.kind].color} 20%, transparent)`, color: KIND_META[place.kind].color }}>{(() => { const I = KIND_META[place.kind].icon; return <I size={21} />; })()}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="t-headline">{place.name}</h2>
                  <p className="t-sub">{place.blurb}</p>
                  {place.approximate && <p className="t-caption mt-1 text-orange">Approximate. Confirm on arrival.</p>}
                </div>
                <button aria-label="Close details" onClick={() => { choose(null); setPanelOpen(false); }} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3"><X size={16} /></button>
              </div>

              <div className="mx-5 mb-3 hidden lg:block">
                <button type="button" onClick={(event) => startWalk(room?.code ?? place.id, event.currentTarget, true)} className="press btn btn-plain w-full">
                  <Navigation size={17} aria-hidden /> Start navigation
                </button>
              </div>
              {canViewInside(place.id, room?.code) && (
                <div className="mx-5 mb-3 hidden lg:block">
                  <button onClick={showInside} aria-disabled={entering || returning} className="press btn btn-primary w-full">
                    <Box size={17} /> {room && findSpace(room.code, place.id) ? `View ${room.code} inside` : "View inside"}
                  </button>
                </div>
              )}

              {room && (
                <div className="mx-5 mb-3 hidden rounded-2xl bg-accent-soft p-3.5 lg:block">
                  <p className="t-eyebrow text-accent">Selected room</p>
                  <p className="mt-0.5 font-semibold tracking-[-0.01em]">{room.code}, {room.name}</p>
                  <p className="t-caption">{room.floor}{room.seats ? `, ${room.seats} seats` : ""}, {room.type}</p>
                </div>
              )}

              <div className="min-h-0 flex-1 px-3 pb-3 lg:overflow-y-auto lg:px-5 lg:pb-5">
                <p className="py-2 text-xs text-label-2 lg:hidden">{place.blurb}{place.approximate ? " Approximate. Confirm on arrival." : ""}</p>
                {room && <p className="pb-2 text-xs text-label-2 lg:hidden">{room.name}, {room.type}{room.seats ? `, ${room.seats} seats` : ""}</p>}
                {place.floors && place.floors > 1 && <FloorStack floors={place.floors} basement={place.basement} active={room ? floorOrder(room.floor) : null} />}
                {rooms.length > 0 ? (
                  <>
                    <p className="t-eyebrow mb-2 mt-4">Rooms</p>
                    <ul className="overflow-hidden rounded-2xl bg-surface">
                      {rooms.map((r) => (
                        <li key={r.code} className="border-b border-sep last:border-0">
                          <button onClick={() => { setRoom(r); manualSelection.current = true; onDestinationChange?.(r.code); }} aria-pressed={room?.code === r.code} className="press-row flex w-full min-h-[52px] items-center gap-3 px-4 text-left">
                            <span className="min-w-0 flex-1"><span className="block text-[0.95rem] font-semibold tracking-[-0.01em]">{r.code}</span><span className="t-caption">{r.name}, {r.floor}</span></span>
                            {room?.code === r.code ? <Check size={17} className="text-accent" strokeWidth={3} /> : <Pill tone={r.type === "Lab" ? "purple" : r.type === "Lecture hall" ? "blue" : "teal"}>{r.type}</Pill>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : <p className="t-caption mt-3">No room directory for this place yet.</p>}
              </div>
            </motion.div>
          ) : (
            <motion.div key="home" initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduceMotion ? 0 : -4 }} transition={disclosureTransition} className="flex min-h-0 flex-1 flex-col">
              <div className="hidden items-start justify-between gap-3 p-5 pb-2 lg:flex"><div><h2 className="t-headline">Today&rsquo;s route</h2><p className="t-caption">Tap a class to find its location.</p></div><button aria-label="Hide panel" onClick={() => setPanelOpen(false)} className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3"><X size={16} /></button></div>
              <div className="min-h-0 flex-1 px-3 pb-3 lg:overflow-y-auto lg:px-5 lg:pb-5">
                <ol className="overflow-hidden rounded-2xl bg-surface">
                  {route.map((c, i) => {
                    const r = ROOM_BY_CODE[c.room];
                    return (
                      <li key={c.id} className="border-b border-sep last:border-0">
                        <button onClick={() => r && choose(r.place, r)} className="press-row flex w-full min-h-[48px] items-center gap-3 px-2 text-left lg:px-4">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-green text-[0.8rem] font-bold" style={{ color: "var(--bg)" }}>{i + 1}</span>
                          <span className="min-w-0 flex-1"><span className="block text-[0.95rem] font-semibold tracking-[-0.01em]">{COURSE_BY_ID[c.courseId].code}, {c.start}</span><span className="t-caption">{c.room}{r ? `, ${PLACE_BY_ID[r.place].name}` : ""}</span></span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
                <details className="mt-2 lg:mt-5"><summary className="press min-h-10 cursor-pointer py-2 text-sm font-semibold">Browse places</summary>
                <div className="grid grid-cols-2 gap-2">
                  {PLACES.filter((p) => ["A1", "A2", "A3", "A4", "A5", "B1", "CANTEEN", "CAFE", "TRACK", "COURTS"].includes(p.id)).map((p) => (
                    <button key={p.id} onClick={() => choose(p.id)} className="press flex min-h-[48px] items-center gap-2 rounded-xl bg-surface px-3 text-left text-[0.88rem] font-semibold">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND_META[p.kind].color }} /> <span className="truncate">{p.name}</span>
                    </button>
                  ))}
                </div>
                </details>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>}
      </AnimatePresence>

      {walking && <NavigationPanel key={walking.to} {...walking}
        demo={process.env.NODE_ENV !== "production" && params.get("demoLocation") === "1"}
        guide={guide} show2d={() => setView("2d")} in3d={view === "3d"} onWalk={setWalk} onFit={canvasReady ? fitWalk : undefined} onLocate={focusLocation} onOverview={overviewWalk} onIndoor={openWalkInterior} onClose={() => closeWalk()} />}
      </div>
      <AnimatePresence initial={false}>
        {inside && <InteriorView key={`${inside.destination.place}-${inside.destination.room ?? ""}`} place={inside.destination.place} room={inside.destination.room} dark={false} entryDirection={inside.direction} onEntered={finishEntry} returning={returning} onClose={closeInterior} />}
      </AnimatePresence>
    </div>
  );
}

function FloorStack({ floors, basement, active }: { floors: number; basement?: boolean; active: number | null }) {
  const levels = Array.from({ length: floors }, (_, i) => floors - 1 - i);
  if (basement) levels.push(-1);
  const total = levels.length;
  return (
    <div className="mt-1 flex items-end gap-4 rounded-2xl bg-surface p-4">
      <div className="flex flex-col gap-[3px]" aria-hidden>
        {levels.map((l) => (
          <motion.span key={l} animate={{ background: active === l ? "var(--accent)" : "var(--surface-3)", scaleX: active === l ? 1.12 : 1 }} transition={SPRING} className="block h-[9px] w-24 origin-left rounded-[3px]" />
        ))}
      </div>
      <div className="min-w-0 pb-0.5">
        <p className="t-eyebrow">Floors</p>
        <p className="font-semibold tracking-[-0.01em]">{active === null ? `${total} levels` : active === -1 ? "Lower Ground" : active === 0 ? "Ground floor" : `Level ${active}`}</p>
        <p className="t-caption">{active === null ? "Pick a room to light up its floor" : `of ${total} levels`}</p>
      </div>
    </div>
  );
}
