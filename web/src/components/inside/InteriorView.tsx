"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Box, ChevronDown, ChevronUp, ExternalLink, Info, Map as MapIcon, Move, Orbit, PanelRight, RotateCcw, Tag, X } from "lucide-react";
import { canUseWebGL } from "@/components/map3d/webgl";
import type { Vec3 } from "@/components/map3d/CampusScene";
import { ROOM_BY_CODE } from "@/lib/data/campus";
import { CORNER_LABEL, centroid, findSpace, groundLevel, INTERIOR_BY_PLACE, INTERIORS, TOUR_URL, type Space } from "@/lib/data/interiors";
import { LIBRARY_ROOM_BY_ID } from "@/lib/library/rooms";
import { useMediaQuery } from "@/lib/hooks";
import { KIND_LABEL } from "./colors";
import { FloorPlan2D } from "./FloorPlan2D";
import type { Focus } from "./InteriorScene";
import { inspectionDistance } from "./inspection";

// three.js for the inside view loads only when it is opened.
const InteriorScene = dynamic(() => import("./InteriorScene"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center text-[0.9rem] font-semibold text-label-2" role="status">
      Loading the building
    </div>
  ),
});

const SHORT_NAME: Record<string, string> = { CANTEEN: "D6", LY3: "LY3" };

/** A space's name as the campus directory knows it, where the directory has it. */
const displayName = (s: Space) => (s.code && ROOM_BY_CODE[s.code]?.name) || s.name;

export type InteriorViewProps = {
  /** A place with an interior (A1 to A5, CANTEEN, LY3). */
  place: string;
  /** A room to open on: its code (A1-G03, N201) or id. */
  room?: string | null;
  /** Kept for caller compatibility; building interiors always stay lit up. */
  dark?: boolean;
  entryDirection?: Vec3;
  onEntered?: () => void;
  returning?: boolean;
  onClose: () => void;
};

/** Whether this browser draws WebGL, checked once. False on the server and while hydrating, so both render the same. */
let webglChecked: boolean | null = null;
const noSubscribe = () => () => {};
function useWebGL() {
  return useSyncExternalStore(noSubscribe, () => (webglChecked ??= canUseWebGL()), () => false);
}

/**
 * Inside a building: a 3D view of one floor (or a flat plan), a floor picker, and a list of the floor's rooms. Fills
 * the map's box; the map stays underneath.
 */
export function InteriorView({ place: initialPlace, room, entryDirection, onEntered, returning = false, onClose }: InteriorViewProps) {
  const reduceMotion = useReducedMotion();
  const transition = { duration: reduceMotion ? 0 : 0.24, ease: [0.2,0.8,0.25,1] as const };
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 1024px)");
  const opening = useMemo(() => (room ? findSpace(room, initialPlace) : null), [room, initialPlace]);
  const [place, setPlace] = useState(initialPlace);
  const interior = INTERIOR_BY_PLACE[place] ?? INTERIORS[0];
  const destination = room ? ROOM_BY_CODE[room] : undefined;
  const [level, setLevel] = useState(() => {
    if (opening) return opening.level;
    if (destination?.place === initialPlace) {
      const index = interior.levels.findIndex(l => l.label === destination.floor.replace(/^Floor /, "Level "));
      if (index >= 0) return index;
    }
    return groundLevel(interior);
  });
  const [selected, setSelected] = useState<string | null>(opening?.space.id ?? null);
  const [labels, setLabels] = useState(true);
  const [navigation, setNavigation] = useState<"rotate" | "pan">("rotate");
  const webgl = useWebGL();
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState<"3d" | "plan">("3d");
  const [drewScene, setDrewScene] = useState(false);
  const [entryBuilding, setEntryBuilding] = useState(entryDirection ? initialPlace : null);
  const onFirstFrame = useCallback(() => setDrewScene(true), []);
  const show3d = webgl && !failed && mode === "3d";
  const ready = !entryDirection || drewScene || !show3d;
  const visible = ready && !returning;
  // keyboard focus moves into the viewer when it opens (so Escape and Tab work here) and goes back where it was on close
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ready) return;
    const before = document.activeElement as HTMLElement | null;
    back.current?.focus({ preventScroll: true });
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [ready]);
  const lv = interior.levels[level];
  const tourHref = lv.tourUrl ?? interior.tourUrl ?? TOUR_URL;
  const y = level * interior.storey;
  const [focus, setFocus] = useState<Focus>(() => {
    if (opening) {
      const [x, z] = centroid(opening.space.shape);
      return { x, y: opening.level * opening.interior.storey, z, dist: inspectionDistance(opening.space.shape), key: `open-${opening.space.id}` };
    }
    return { x: 0, y: level * interior.storey, z: 0, keep: true, key: `start-${initialPlace}` };
  });

  const goLevel = useCallback(
    (i: number) => {
      if (i===level) return;
      setLevel(i);
      setSelected((sel) => (sel && interior.levels[i].spaces.some((s) => s.id === sel) ? sel : null));
      setFocus((f) => ({ x: f.x, y: i * interior.storey, z: f.z, keep: true, key: `level-${place}-${i}-${Date.now()}` }));
    },
    [interior, place, level],
  );

  const pick = useCallback(
    (id: string, fly: boolean) => {
      setSelected(id);
      if (!fly) return;
      const s = lv.spaces.find((x) => x.id === id);
      if (!s) return;
      const [x, z] = centroid(s.shape);
      setFocus({ x, y: y + 0.5, z, dist: inspectionDistance(s.shape), key: `room-${id}-${Date.now()}` });
    },
    [lv, y],
  );

  const switchTo = (p: string) => {
    if (p === place) return;
    setEntryBuilding(null);
    setDirectoryOpen(false);
    setPlace(p);
    const next = INTERIOR_BY_PLACE[p] ?? INTERIORS[0];
    setLevel(groundLevel(next));
    setSelected(null);
    setFocus({ x: 0, y: groundLevel(next) * next.storey, z: 0, keep: true, key: `start-${p}` });
  };

  const sel = selected ? lv.spaces.find((s) => s.id === selected) ?? null : null;
  const rooms = lv.spaces.filter((s) => s.walled && !s.minor);
  const places = lv.spaces.filter((s) => !s.walled && !s.minor && s.kind !== "corridor");
  const libRoom = sel?.code ? LIBRARY_ROOM_BY_ID[sel.code] : undefined;
  const levelsTopDown = interior.levels.map((l, i) => ({ l, i })).reverse();

  const floorPicker = (
    <div role="group" aria-label="Floors" className={desktop ? "glass flex flex-col gap-1 rounded-2xl p-1" : "glass rail flex gap-1 overflow-x-auto rounded-full p-1"}>
      {(desktop ? levelsTopDown : interior.levels.map((l, i) => ({ l, i }))).map(({ l, i }) => (
        <button
          key={l.id}
          onClick={() => goLevel(i)}
          aria-pressed={i === level}
          aria-label={`${l.label}${l.title ? `: ${l.title}` : ""}`}
          title={`${l.label}${l.title ? `: ${l.title}` : ""}`}
          className="press relative isolate grid h-10 min-w-10 shrink-0 place-items-center rounded-full px-2 text-[0.85rem] font-bold"
          style={{ color: i === level ? "var(--accent-fg)" : "var(--label)" }}
        >
          {i===level && <motion.span layoutId="interior-active-floor" transition={transition} className="absolute inset-0 -z-10 rounded-full bg-accent"/>}{l.short}
        </button>
      ))}
    </div>
  );

  return (
    <motion.section
      className={`absolute inset-0 z-40 flex flex-col overflow-hidden ${visible ? "" : "pointer-events-none"}`}
      style={{ background: "var(--bg)" }}
      inert={!visible}
      initial={entryDirection || !reduceMotion ? { opacity: 0 } : false}
      animate={{ opacity: visible ? 1 : 0 }}
      exit={entryDirection ? undefined : { opacity: 0, pointerEvents: "none" }}
      transition={entryDirection ? { duration: 0.36, ease: "easeInOut" } : transition}
      onAnimationComplete={() => { if (visible) onEntered?.(); }}
      aria-label={`Inside ${interior.name}`}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      }}
    >
      {/* the building, in the part of the box the panel leaves free */}
      <div className={desktop ? `absolute left-0 top-0 bottom-0 ${directoryOpen ? "right-[420px]" : "right-0"} overflow-hidden rounded-[24px]` : "relative order-2 min-h-0 flex-1 overflow-hidden"}>
        {show3d ? (
          <InteriorScene
            interior={interior}
            level={level}
            selected={selected}
            focus={focus}
            dark={false}
            labels={labels}
            navigation={navigation}
            entryDirection={place === entryBuilding ? entryDirection : undefined}
            onFirstFrame={entryDirection ? onFirstFrame : undefined}
            onSelect={(id) => pick(id, false)}
            onFail={() => setFailed(true)}
            clipTop={desktop ? 112 : 0}
            inset={desktop ? { left: 72, top: 112 } : { left: 0, top: 0 }}
          />
        ) : (
          <div className={`absolute inset-0 ${desktop ? "pb-4 pl-20 pr-4 pt-[132px]" : "px-2 py-2"}`}>
            <FloorPlan2D interior={interior} level={level} selected={selected} onSelect={(id) => pick(id, false)} dark={false} />
          </div>
        )}
      </div>

      {/* header: back, name, other buildings */}
      <div className={desktop ? `pointer-events-none absolute left-6 top-6 ${directoryOpen ? "right-[432px]" : "right-6"} z-10 flex flex-col gap-2` : "relative order-1 z-10 flex shrink-0 flex-col gap-1.5 border-b border-sep bg-surface p-2"}>
        <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex min-w-0 max-w-[560px] flex-1 items-center gap-2 rounded-[22px] py-1 pl-1 pr-2 lg:glass-thick">
          <button ref={back} onClick={onClose} aria-label="Back to the campus map" className="press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface-3">
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-label-2">Inside</p>
            <h2 className="truncate text-[1.02rem] font-semibold tracking-[-0.01em]">{interior.name}</h2>
          </div>
          {place === "CANTEEN" && (
            <a
              href="/d6/model.html"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open detailed D6 3D model in a new tab"
              className="press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-surface-3 px-2.5 text-xs font-semibold sm:px-3"
            >
              <Box size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Detailed</span> 3D
            </a>
          )}
          {!desktop && <div className="glass relative flex h-10 w-[84px] shrink-0 items-center rounded-full">
            <select aria-label="Choose building" value={place} onChange={e=>switchTo(e.target.value)} className="press h-full w-full appearance-none rounded-full bg-transparent pl-3 pr-7 text-[0.85rem] font-semibold text-label outline-offset-2">{INTERIORS.map(i=><option key={i.place} value={i.place}>{SHORT_NAME[i.place]??i.place}</option>)}</select>
            <ChevronDown size={15} aria-hidden="true" className="pointer-events-none absolute right-2.5 text-label-2" />
          </div>}
        </div>
        {desktop && (
          <button
            type="button"
            onClick={() => setDirectoryOpen((v) => !v)}
            aria-expanded={directoryOpen}
            aria-controls="interior-directory"
            aria-label={directoryOpen ? "Hide floor details" : "Show floor details"}
            className="press glass-thick pointer-events-auto flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-xs font-semibold"
            style={{ background: directoryOpen ? "var(--accent)" : undefined, color: directoryOpen ? "var(--accent-fg)" : "var(--label)" }}
          >
            <PanelRight size={16} aria-hidden="true" />
            <span>{directoryOpen ? "Hide details" : `Floor details (${rooms.length})`}</span>
          </button>
        )}
        </div>
        {!opening && destination?.place === place && lv.label === destination.floor.replace(/^Floor /, "Level ") && (
          <p className="glass-thick w-fit rounded-xl px-3 py-2 text-xs font-medium">
            {destination.code} is on {destination.floor}. Its exact location is not mapped.
          </p>
        )}
        {desktop && <div className="rail pointer-events-auto flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Buildings">
          {INTERIORS.map((i) => (
            <button
              key={i.place}
              onClick={() => switchTo(i.place)}
              aria-pressed={i.place === place}
              aria-label={i.name}
              className="press glass flex min-h-[34px] shrink-0 items-center rounded-full px-3 text-[0.8rem] font-bold"
              style={{ background: i.place === place ? "var(--accent)" : undefined, color: i.place === place ? "var(--accent-fg)" : undefined }}
            >
              {SHORT_NAME[i.place] ?? i.place}
            </button>
          ))}
        </div>}
        {!desktop && <div className="pointer-events-auto min-w-0">{floorPicker}</div>}
      </div>

      {desktop && <div className="absolute left-3 top-[132px] z-10">{floorPicker}</div>}

      {/* view switch and labels */}
      <div className={desktop ? "absolute bottom-3 left-3 z-10 flex gap-1.5" : "relative order-3 flex shrink-0 flex-wrap items-center gap-1.5 border-t border-sep bg-surface px-2 py-1.5"}>
        {webgl && !failed && (
          <div role="group" aria-label="View" className="glass flex rounded-full p-0.5">
            {(["3d", "plan"] as const).map((m) => (
              <button key={m} onClick={() => { if (m === "plan") setEntryBuilding(null); setMode(m); }} aria-pressed={mode === m} className="press flex min-h-[34px] items-center gap-1 rounded-full px-3 text-[0.78rem] font-bold" style={{ background: mode === m ? "var(--accent)" : "transparent", color: mode === m ? "var(--accent-fg)" : "var(--label-2)" }}>
                {m === "3d" ? <Box size={14} /> : <MapIcon size={14} />} {m === "3d" ? "3D" : "Plan"}
              </button>
            ))}
          </div>
        )}
        {show3d && (
          <button
            onClick={() => setLabels((v) => !v)}
            aria-pressed={labels}
            className="press glass flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[0.78rem] font-semibold"
            style={{ background: labels ? "var(--accent)" : undefined, color: labels ? "var(--accent-fg)" : "var(--label-2)" }}
          >
            <Tag size={14} /> <span className="hidden sm:inline">Room numbers</span><span className="sm:hidden">Labels</span>
          </button>
        )}
      </div>

      {show3d && (
        <div className={desktop ? `absolute bottom-3 ${directoryOpen ? "right-[420px]" : "right-3"} z-10 flex items-center gap-1` : "relative order-4 flex shrink-0 items-center justify-between gap-1 bg-surface px-2 pb-1.5"}>
          <div role="group" aria-label="3D navigation" className="glass flex rounded-full p-0.5">
            {([{ mode: "rotate", label: "Rotate", Icon: Orbit }, { mode: "pan", label: "Pan", Icon: Move }] as const).map(({mode: m, label, Icon}) => (
              <button key={m} type="button" aria-pressed={navigation === m} onClick={() => setNavigation(m)} className="press flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold" style={{ background: navigation === m ? "var(--accent)" : undefined, color: navigation === m ? "var(--accent-fg)" : "var(--label)" }}><Icon size={15}/>{label}</button>
            ))}
          </div>
          <button type="button" aria-label="Reset 3D view" title="Reset 3D view" onClick={() => {
            const outline = lv.footprint;
            const mid = (v: number[]) => (Math.min(...v)+Math.max(...v))/2;
            setFocus({ x: outline ? mid(outline.map(p=>p[0])) : 0, y, z: outline ? mid(outline.map(p=>p[1])) : 0, overview: true, key: `overview-${Date.now()}` });
          }} className="press glass grid h-9 w-9 place-items-center rounded-full"><RotateCcw size={17}/></button>
        </div>
      )}

      {/* Compact room chip when Floor details is hidden on desktop so selection stays clear without clutter. */}
      {desktop && !directoryOpen && sel && (
        <div className="glass-thick absolute bottom-14 left-1/2 z-10 flex max-w-[min(460px,calc(100%-2rem))] -translate-x-1/2 items-center gap-2.5 rounded-full py-1.5 pl-4 pr-1.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-label">{sel.code ? `${sel.code}, ${displayName(sel)}` : displayName(sel)}</p>
            <p className="truncate text-[0.7rem] text-label-2">{[KIND_LABEL[sel.kind], lv.label].filter(Boolean).join(", ")}</p>
          </div>
          {libRoom && <Link href={`/hub?section=library&room=${libRoom.id}`} className="press btn btn-sm btn-primary shrink-0">Book {libRoom.id}</Link>}
          <button type="button" onClick={() => setDirectoryOpen(true)} className="press rounded-full bg-surface-3 px-2.5 py-1.5 text-xs font-semibold text-label">Details</button>
          <button type="button" onClick={() => setSelected(null)} aria-label="Clear selection" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3"><X size={14} /></button>
        </div>
      )}

      {/* Keep directory optional on phones; the selected room is readable without opening it. */}
      {!desktop && <button type="button" data-interior-summary="true" aria-expanded={directoryOpen} aria-controls="interior-directory" onClick={()=>setDirectoryOpen(v=>!v)} className="press-row order-5 flex min-h-12 shrink-0 items-center gap-2 border-t border-sep bg-surface px-3 text-left"><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{sel ? sel.code??displayName(sel) : lv.label}</span><span className="block truncate text-xs text-label-2">{sel ? `${lv.label}, ${displayName(sel)}` : `${rooms.length} rooms, ${places.length} areas`}</span></span>{directoryOpen?<ChevronDown size={18}/>:<ChevronUp size={18}/>}</button>}
      <AnimatePresence initial={false}>
      {directoryOpen && <motion.aside id="interior-directory" initial={desktop?{opacity:0,x:reduceMotion?0:24}:{height:0,opacity:0}} animate={desktop?{opacity:1,x:0}:{height:"auto",opacity:1}} exit={desktop?{opacity:0,x:reduceMotion?0:24}:{height:0,opacity:0}} transition={transition}
        className={`z-20 flex flex-col overflow-hidden ${desktop ? "glass-thick absolute bottom-0 right-0 top-0 w-[408px] rounded-[24px]" : "relative order-6 max-h-[34%] shrink-0 border-t border-sep bg-surface"}`}
        aria-label={`${lv.label} of ${interior.name}`}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 lg:p-5">
          <div className="hidden items-start justify-between gap-2 lg:flex">
            <div className="min-w-0 flex-1"><p className="t-eyebrow">{lv.label}</p><h3 className="t-headline mt-0.5">{lv.title ?? interior.name}</h3></div>
            <button type="button" onClick={() => setDirectoryOpen(false)} aria-label="Close floor details" className="press grid h-9 w-9 shrink-0 place-items-center rounded-full bg-surface-3"><X size={16} /></button>
          </div>
          {lv.note && <p className="t-caption mt-1">{lv.note}</p>}

          <AnimatePresence mode="wait" initial={false}>
            {sel && (
              <motion.div key={sel.id} initial={{ opacity: 0, y: reduceMotion?0:6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduceMotion?0:-4 }} transition={transition} className="mb-2 rounded-2xl bg-accent-soft p-2.5 lg:mt-4 lg:p-3.5">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="t-eyebrow text-accent">Selected</p>
                    <p className="mt-0.5 font-semibold tracking-[-0.01em]">{sel.code ? `${sel.code}, ${displayName(sel)}` : displayName(sel)}</p>
                    <p className="t-caption">
                      {[KIND_LABEL[sel.kind], lv.label, sel.corner ? `${CORNER_LABEL[sel.corner]} corner` : null, sel.wing ? `${sel.wing} wing` : null, sel.seats ? `${sel.seats} ${sel.seats === 1 ? "seat" : "seats"}` : null].filter(Boolean).join(", ")}
                    </p>
                  </div>
                  <button onClick={() => setSelected(null)} aria-label="Clear selection" className="press grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-3"><X size={14} /></button>
                </div>
                {sel.detail && <p className="t-caption mt-2">{sel.detail}</p>}
                {sel.assumed && <p className="t-caption mt-1 text-orange">Not confirmed yet: placed by pattern, check on site.</p>}
                {libRoom && (
                  <Link href={`/hub?section=library&room=${libRoom.id}`} className="press btn btn-sm btn-primary mt-3">Book {libRoom.id}</Link>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {rooms.length > 0 && (
            <>
              <p className="t-eyebrow mb-2 mt-5">Rooms on this floor ({rooms.length})</p>
              <ul aria-label="Rooms on this floor" className="overflow-hidden rounded-2xl bg-transparent">
                {rooms.map((s) => (
                  <li key={s.id} className="border-b border-sep last:border-0">
                    <button onClick={() => pick(s.id, show3d)} aria-pressed={selected === s.id} className="press-row flex min-h-[48px] w-full items-center gap-3 px-4 text-left">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.92rem] font-semibold tracking-[-0.01em]">{s.code ?? displayName(s)}</span>
                        <span className="t-caption block truncate">{s.code ? displayName(s) : KIND_LABEL[s.kind]}{s.corner ? `, ${CORNER_LABEL[s.corner]}` : ""}{s.wing ? `, ${s.wing} wing` : ""}</span>
                      </span>
                      {selected === s.id && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-hidden />}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {places.length > 0 && (
            <>
              <p className="t-eyebrow mb-2 mt-5">Areas</p>
              <div className="flex flex-wrap gap-1.5">
                {places.map((s) => (
                  <button key={s.id} onClick={() => pick(s.id, show3d)} aria-pressed={selected === s.id} className="press min-h-[34px] rounded-full px-3 text-[0.8rem] font-semibold" style={{ background: selected === s.id ? "var(--accent)" : "var(--surface)", color: selected === s.id ? "var(--accent-fg)" : "var(--label)" }}>
                    {s.name}
                  </button>
                ))}
              </div>
            </>
          )}
          {rooms.length === 0 && places.length === 0 && <p className="t-caption mt-4">No rooms are mapped on this level yet.</p>}

          <div className="mt-5 rounded-2xl bg-surface p-3.5">
            <p className="flex items-start gap-1.5 text-[0.82rem] font-semibold text-orange"><Info size={15} className="mt-0.5 shrink-0" /> Approximate layout, confirm on arrival</p>
            <p className="t-caption mt-1">{interior.summary} Drawn from: {interior.sources.join("; ")}. Not a surveyed floor plan.</p>
            <a href={tourHref} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[0.85rem] font-semibold text-accent underline-offset-2 hover:underline">
              {lv.tourUrl ? `Open ${lv.label} in the official virtual tour` : "Open the official virtual tour"} <ExternalLink size={13} />
            </a>
          </div>
          {!webgl || failed ? <p className="t-caption mt-3">3D isn&rsquo;t available in this browser, so this is the flat plan.</p> : null}
          {show3d && <p className="t-caption mt-3">Choose Rotate or Pan, then drag. Scroll over a detail to zoom in. On touchscreens, use two fingers to pinch or move. Select an area from the list to focus it. Reset restores the floor overview.</p>}
        </div>
      </motion.aside>}
      </AnimatePresence>

      <p className="sr-only" aria-live="polite">{`${interior.name}, ${lv.label}${lv.title ? `, ${lv.title}` : ""}.${sel ? ` Selected ${sel.code ?? sel.name}.` : ""}`}</p>
    </motion.section>
  );
}
