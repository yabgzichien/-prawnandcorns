import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Mic, MicOff, Pause, PhoneOff, Play } from "lucide-react";
import { liveTourActions, liveTourScenes, silentRoomPreview } from "@/lib/live-tour";

type Tour = { scene: number | "silent"; rotating: boolean; label?: string };

export function useLiveTour(expand?: (minimized: boolean) => void) {
  const [tour, setTour] = useState<Tour | null>(null);
  const current = useRef<Tour | null>(null);
  const update = (value: Tour | null) => {
    current.current = value;
    setTour(value);
  };
  function control(action: unknown, roomId?: unknown) {
    if (typeof action !== "string" || !liveTourActions.includes(action)) return;
    const scene = liveTourScenes.get(action);
    if (action === "tour_silent_study") {
      const preview = silentRoomPreview(roomId ?? "N206");
      if (!preview) return { ok: false, error: "No silent study room photo for this room type." };
      const rotating = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      expand?.(false);
      const label = roomId ? preview.label : "Silent study room example in N206";
      update({ scene: "silent", rotating, label });
      return { ok: true, opening: label, photographedRoom: "N206", rotating };
    }
    if (scene) {
      const rotating = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      expand?.(false);
      update({ scene: scene[0], rotating });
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
  return { tour, control, dismiss: () => update(null) };
}

type TourWindow = Window & { rotateTour?: (degrees: number) => void };

export function LiveTour({ tour, control, muted, toggleMute, close, caption }: {
  tour: Tour; control: (action: string) => void; muted: boolean; toggleMute: () => void;
  close: () => void; caption?: string;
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

  return <section aria-label="360° voice tour" className="flex h-full flex-col bg-surface text-label">
    <header className="flex shrink-0 items-center gap-1 px-2 pb-1 pt-[max(4px,env(safe-area-inset-top))]">
      <button type="button" className="press flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-accent" onClick={() => control("tour_close")}>
        <ArrowLeft size={18} strokeWidth={1.75} aria-hidden/> Back to call
      </button>
      <button type="button" className="press btn btn-tint ml-auto min-h-11 min-w-11" aria-label={tour.rotating ? "Pause rotation" : "Resume rotation"} onClick={() => control(tour.rotating ? "tour_pause" : "tour_resume")}>
        {tour.rotating ? <Pause size={18} strokeWidth={1.75} aria-hidden/> : <Play size={18} strokeWidth={1.75} aria-hidden/>}
        <span className="hidden sm:inline">{tour.rotating ? "Pause rotation" : "Resume rotation"}</span>
      </button>
      <button type="button" className="press grid size-11 place-items-center" aria-label={muted ? "Unmute microphone" : "Mute microphone"} onClick={toggleMute}>
        {muted ? <MicOff size={20} strokeWidth={1.75} aria-hidden/> : <Mic size={20} strokeWidth={1.75} aria-hidden/>}
      </button>
      <button type="button" className="press grid size-11 shrink-0 place-items-center rounded-full bg-red text-white" aria-label="End call" onClick={close}><PhoneOff size={20} strokeWidth={1.75} aria-hidden/></button>
    </header>
    {tour.label && <p role="status" className="bg-accent-soft px-2 py-1 text-center text-sm font-semibold">{tour.label}</p>}
    <iframe ref={frame} title="XMUM panoramic tour" src={tour.scene === "silent" ? "/local-tour/silent-room.html?live" : `/local-tour/viewer.html#scene-${tour.scene}`}
      className="min-h-0 w-full flex-1 border-0" onLoad={e => {
        const doc = e.currentTarget.contentDocument;
        const pause = () => control("tour_pause");
        doc?.addEventListener("pointerdown", pause, true);
        doc?.addEventListener("wheel", pause, true);
        doc?.addEventListener("keydown", key => {
          if (key.key === "Escape" && !doc.fullscreenElement) control("tour_close");
          else if (key.key.startsWith("Arrow")) pause();
        });
        setLoaded(true);
      }} />
    {caption && <p className="line-clamp-2 px-4 py-1 text-center text-sm" aria-live="polite">{caption}</p>}
  </section>;
}
