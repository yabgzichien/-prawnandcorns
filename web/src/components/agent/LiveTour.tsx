import { themeTour } from "@/lib/tour-theme";
import { CampusTools } from "./CampusTools";
import type { HubSection } from "@/components/hub/sections";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Pause, Play } from "lucide-react";
import { liveTourActions, liveTourScenes, silentRoomPreview } from "@/lib/live-tour";

// Match the viewer's manual entry points, which may show the building exterior.
const previewActions = new Map<string, string>([
  ["A3", "tour_a3_entrance"], ["CANTEEN", "tour_d6_front"], ["LY3", "tour_ly3_front"],
  ["B1", "tour_b1_cafeteria"], ["TRACK", "tour_track"], ["campus", "tour_a_buildings"],
]);
for (const [action, [index]] of liveTourScenes) previewActions.set("scene-" + index, action);

type Tour = { request: number; scene: number | "silent"; rotating: boolean; label?: string };

export function useLiveTour(onOpen: () => void) {
  const [tour, setTour] = useState<Tour | null>(null);
  // A manual move inside the viewer can change the photo without changing our last voice target.
  const request = useRef(0);
  const current = useRef<Tour | null>(null);
  const update = (value: Tour | null) => {
    current.current = value;
    setTour(value);
  };
  function control(action: unknown, roomId?: unknown) {
    if (action === "inspect" && current.current) {
      return { ok: true, screen: "panorama", rotating: current.current.rotating,
        controls: [current.current.rotating ? "tour_pause" : "tour_resume", "tour_close"] };
    }
    if (typeof action !== "string" || !liveTourActions.includes(action)) return;
    const scene = liveTourScenes.get(action);
    if (action === "tour_silent_study") {
      const preview = silentRoomPreview(roomId ?? "N206");
      if (!preview) return { ok: false, error: "No silent study room photo for this room type." };
      const rotating = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      onOpen();
      const label = roomId ? preview.label : "Silent study room example in N206";
      update({ request: ++request.current, scene: "silent", rotating, label });
      return { ok: true, opening: label, photographedRoom: "N206", rotating };
    }
    if (scene) {
      const rotating = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      onOpen();
      update({ request: ++request.current, scene: scene[0], rotating });
      return { ok: true, opening: scene[1], rotating };
    }
    if (!current.current) return { ok: false, error: "No 360 preview is open." };
    if (action === "tour_close") {
      update(null);
      return { ok: true, feedback: "Back to the voice call." };
    }
    const rotating = action === "tour_resume";
    update({ ...current.current, rotating });
    return { ok: true, rotating };
  }
  const dismiss = useCallback(() => {
    current.current = null;
    setTour(null);
  }, []);
  function previewInCall(id: string) {
    if (silentRoomPreview(id)) return Boolean(control("tour_silent_study", id)?.ok);
    return Boolean(control(previewActions.get(id))?.ok);
  }
  return { tour, control, dismiss, previewInCall };
}

type TourWindow = Window & { rotateTour?: (degrees: number) => void };

export function LiveTour({ tour, control, onOpen }: {
  onOpen: (section: HubSection) => void;
  tour: Tour; control: (action: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!loaded || !tour.rotating) return;
    const view = frame.current?.contentWindow as TourWindow | null;
    let id = 0, last = performance.now();
    function tick(now: number) {
      // Move the panorama camera, including its markers. Avoid a jump after tab suspension.
      view?.rotateTour?.(Math.min(80, now - last) * 0.009);
      last = now;
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [loaded, tour.rotating]);

  return <section aria-label="360° voice tour" data-tool-page="panorama" className="flex min-h-0 min-w-0 flex-1 flex-col border-r border-sep bg-surface text-label">
    <header className="flex shrink-0 items-center gap-2 border-b border-sep px-3 pb-2 pt-3">
      <button type="button" className="press flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-accent" onClick={() => control("tour_close")}>
        <ArrowLeft size={20} strokeWidth={1.75} aria-hidden/> Close preview
      </button>
      <button type="button" className="press btn btn-tint ml-auto min-h-11 min-w-11" aria-label={tour.rotating ? "Pause rotation" : "Resume rotation"} onClick={() => control(tour.rotating ? "tour_pause" : "tour_resume")}>
        {tour.rotating ? <Pause size={20} strokeWidth={1.75} aria-hidden/> : <Play size={20} strokeWidth={1.75} aria-hidden/>}
        <span className="hidden xl:inline">{tour.rotating ? "Pause rotation" : "Resume rotation"}</span>
      </button>
      <div className="hidden lg:block"><CampusTools bar onOpen={onOpen} /></div>
    </header>
    {tour.label && <p role="status" className="bg-accent-soft px-2 py-1 text-center text-sm font-semibold">{tour.label}</p>}
    <iframe ref={frame} title="XMUM panoramic tour" src={tour.scene === "silent" ? "/local-tour/silent-room.html?live" : `/local-tour/viewer.html#scene-${tour.scene}`}
      className="min-h-0 w-full flex-1 border-0" onLoad={e => {
        const doc = e.currentTarget.contentDocument;
        themeTour(doc);
        const pause = () => control("tour_pause");
        doc?.addEventListener("pointerdown", pause, true);
        doc?.addEventListener("wheel", pause, true);
        doc?.addEventListener("keydown", key => {
          if (key.key === "Escape" && !doc.fullscreenElement) control("tour_close");
          else if (key.key.startsWith("Arrow")) pause();
        });
        setLoaded(true);
      }} />
  </section>;
}
